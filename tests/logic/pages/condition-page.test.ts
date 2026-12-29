/* The two condition pages as they are drawn: the instruments in the first screen lead to their own tools, a parent can be
   booked from there, the pregnancy visits are named under Pregnancy, and in a sentence of danger 112 stands once. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { TOOL_ID } from '../../../src/lib/condition.ts';
import { links, markup, start, state, words, type Page } from './site.ts';

let stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); }, 120_000);
afterAll(() => stop());

const LANGS = ['', '/hinglish', '/hi'];
const his = (l: string): string => `${l}/internal-medicine`, hers = (l: string): string => `${l}/womens-health`;
const plain = (html: string): string => words(html).split(' · ')[0]!.trim();
/** the first screen, up to the first chapter */
const head = (p: Page): string => { const m = markup(p.html), a = m.indexOf('<section class="va-section band--porcelain cnh'); return m.slice(a, m.indexOf('<section', a + 10)); };
/** what stands from the element with this id to the end of its problem */
const inside = (p: Page, id: string): string => { const m = markup(p.html), a = m.indexOf(` id="${id}"`); return a < 0 ? '' : m.slice(a, m.indexOf('</article>', a)); };
/** the links that lie over the things on the tray */
const things = (p: Page): Array<{ href: string; says: string; key: boolean }> =>
  [...head(p).matchAll(/<a class="cnh-hit"([^>]*)>([\s\S]*?)<\/a>/g)].map(([, at, in_]) => ({ href: /href="([^"]*)"/.exec(at!)![1]!, says: plain(in_!) || (/aria-label="([^"]*)"/.exec(at!)?.[1] ?? ''), key: in_!.includes('cnh-ask') }));

describe('the instruments on the tray', () => {
  test.each(LANGS)('%s: each leads to the tool that answers its question, inside that problem', async (l) => {
    const open = state();
    for (const [path, to] of [[his(l), { heart: true, sugar: true, fever: false }], [hers(l), { pregnancy: true, periods: true, pregnancyNumbers: true }]] as const) {
      const page = await open(path), found = things(page);
      expect(found.map((x) => x.href).sort(), path).toEqual(Object.entries(to).map(([k, tool]) => `#${tool ? TOOL_ID[k]! : 'fever-and-infections'}`).sort());
      for (const x of found) {
        expect(x.says, x.href).toMatch(/\p{L}{2}/u);
        expect(x.key, `${x.href}: a raised key only where there is a tool to ask`).toBe(x.href !== '#fever-and-infections');
        expect(inside(page, x.href.slice(1)).length, `${path}${x.href}`).toBeGreaterThan(200);
      }
      expect(new Set(found.map((x) => x.says)).size).toBe(found.length);
    }
  });
  test('without the tools the charts stay, and so do the ways to them; a problem that is off leaves a picture', async () => {
    const page = await state({ switches: { numberCheck: false } })(his(''));
    expect(things(page)).toHaveLength(3);
    for (const id of ['sugar-number', 'bp-number']) { expect(inside(page, id)).toContain('nc-row'); expect(inside(page, id)).not.toContain('data-nc-form'); }
    const less = await state({ switches: { 'care.diabetes': false } })(his(''));
    expect(things(less).map((x) => x.href)).not.toContain('#sugar-number');
    expect(things(less)).toHaveLength(2);
  });
  test('every tool has an address of its own, once on the page', async () => {
    const open = state(), all = await Promise.all([his(''), hers('')].map(open));
    for (const id of Object.values(TOOL_ID)) expect(all.reduce((n, p) => n + markup(p.html).split(` id="${id}"`).length - 1, 0), id).toBe(1);
  });
});

describe('booking for a parent from the first screen', () => {
  const button = (p: Page): RegExpMatchArray[] => [...head(p).matchAll(/<a\b[^>]*data-book-for="other"[^>]*>/g)];
  test.each(LANGS)('%s: his page has it beside his own Book, hers has not', async (l) => {
    const open = state();
    const [found, ...more] = button(await open(his(l)));
    expect(more).toEqual([]);
    expect(found![0]).toMatch(/data-book="physician"/);
    expect(button(await open(hers(l)))).toEqual([]);
  });
  test.each(['booking.forOther', 'booking', 'booking.physician'])('gone with %s', async (key) => {
    expect(button(await state({ switches: { [key]: false } })(his('')))).toEqual([]);
  });
});

test.each(LANGS)('%s: under Pregnancy the chapter’s closing card names the visits by week and leads to them (in the open row of a phone they stand right above)', async (l) => {
  const page = await state()(hers(l)), m = markup(page.html), ways = [...m.matchAll(/<a\b[^>]*href="#my-weeks"[^>]*>([\s\S]*?)<\/a>/g)].filter((x) => !x[0].includes('cnh-hit'));
  expect(ways).toHaveLength(1);
  expect(plain(ways[0]![1]!).split(' ').length).toBeGreaterThan(3);
  expect(links(page.html)).toContain('#pregnancy-loss');
});

describe('112', () => {
  test.each(LANGS)('%s: a sentence of danger has the number once, as a link with its whole name', async (l) => {
    const open = state();
    for (const path of [his(l), hers(l)]) {
      const m = markup((await open(path)).html), all = [...m.matchAll(/<a\b[^>]*class="c112[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
      expect(all.length, path).toBeGreaterThan(4);
      for (const [a, says] of all) {
        expect(a).toContain('href="tel:112"');
        expect(/aria-label="([^"]*)"/.exec(a!)![1]).toMatch(/.112|112./);
        expect(plain(says!)).toBe('112');
      }
      /* the paragraph round each one says it once */
      for (const [p] of m.matchAll(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?class="c112(?:(?!<\/p>)[\s\S])*?<\/p>/g)) expect(plain(p!).match(/112/g), plain(p!)).toHaveLength(1);
    }
  });
});

describe('the usual fevers side by side', () => {
  test.each(LANGS)('%s: five fevers, each with how it starts, what else is felt and the test; the free TB line can be pressed', async (l) => {
    const m = inside(await state()(his(l)), 'fever-and-infections'), rows = [...m.matchAll(/<tr role="row"><th role="rowheader"[^>]*>([\s\S]*?)<\/tr>/g)].map(([r]) => r);
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      const cells = [...r.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, x]) => plain(x!));
      expect(cells).toHaveLength(4);
      for (const c of cells) expect(c).toMatch(/[\p{L}\p{M}]{2}/u);
    }
    expect(rows.filter((r) => r.includes('href="tel:1800116666"'))).toEqual([rows[4]]);
  });
});

describe('a worry in pregnancy', () => {
  const HER = 'href="tel:+919838655095"';
  test.each(LANGS)('%s: the line under Pregnancy rings her own number; the free ambulance stands in the table; the red box names the danger in pregnancy and after a birth, each with 112', async (l) => {
    const m = inside(await state()(hers(l)), 'pregnancy');
    expect(m.split(HER).length - 1).toBeGreaterThan(0);
    const table = /<table class="cr-paper"[\s\S]*?<\/table>/.exec(m)![0];
    expect(table).toContain('href="tel:102"');
    expect(table).not.toContain('href="tel:112"');
    const box = /<div class="dg dg--parts dg--strong[\s\S]*?<\/div><\/div>/.exec(m)![0], parts = [...box.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4><p[^>]*>([\s\S]*?)<\/p>/g)];
    expect(parts).toHaveLength(2);
    expect(new Set(parts.map(([, title]) => plain(title!))).size).toBe(2);
    for (const [, , says] of parts) expect(says!.split('href="tel:112"')).toHaveLength(2);
  });
  test('gone when the clinic takes no calls', async () => {
    expect(inside(await state({ switches: { call: false } })(hers('')), 'pregnancy')).not.toContain(HER);
  });
});

test.each(LANGS)('%s: no problem says a test is done here, names a price for one or leads to a list of them', async (l) => {
  const open = state();
  for (const path of [his(l), hers(l)]) {
    const m = markup((await open(path)).html), body = m.slice(m.indexOf('<section class="va-section band--porcelain cnh'), m.indexOf(' id="questions"'));
    expect(body.length, path).toBeGreaterThan(10_000);
    expect(words(body), path).not.toMatch(/attendant|sample at home|ECG here|test here|₹(?!1,000)\d|अटेंडेंट|सहायिका/i);
    expect(links(body).filter((h) => h.includes('check-ups')), path).toEqual([]);
  }
});

describe('one doctor, by face and by name', () => {
  test.each(LANGS)('%s: the face stands at the top and at the end, and every way to ask reaches that doctor', async (l) => {
    const open = state();
    for (const [path, name, other] of [[his(l), /Sanjay|संजय/, '919838655095'], [hers(l), /Parul|पारुल/, '919415049410']] as const) {
      const m = markup((await open(path)).html), face = (from: string): string => { const a = m.indexOf(from); return m.slice(a, m.indexOf('</figure>', a)); };
      expect(face('class="cnh-who"'), path).toContain('<img');
      expect(face('class="wn-card"'), path).toContain('<img');
      const q = m.slice(m.indexOf(' id="questions"'), m.indexOf('</aside>', m.indexOf(' id="questions"'))), ways = [...q.matchAll(/<a\b[^>]*class="hq-way [^>]*>([\s\S]*?)<\/a>/g)];
      expect(ways).toHaveLength(2);
      for (const [a, says] of ways) { expect(plain(says!)).toMatch(name); expect(a).not.toContain(other); expect(a).toMatch(/href="(tel:|https:\/\/wa\.me\/)/); }
    }
  });
  test('Home asks which doctor, as before', async () => {
    const m = markup((await state()('/')).html), q = m.slice(m.indexOf(' id="questions"'), m.indexOf('</aside>', m.indexOf(' id="questions"')));
    expect(q).toContain('/visit#call');
    expect(q).not.toContain('hq-way-two');
  });
});

describe('the table of ranges', () => {
  test.each(LANGS)('%s: folded under one line where there is a tool, with the low-sugar steps printed beside it; open without the tool', async (l) => {
    const page = await state()(his(l)), off = await state({ switches: { numberCheck: false } })(his(l));
    for (const id of ['sugar-number', 'bp-number']) {
      expect(inside(page, id), id).toMatch(/<details class="nc-all"[^>]*><summary[^>]*>/);
      expect(inside(page, id)).not.toMatch(/<details[^>]*\sopen/);
      expect(inside(off, id), id).not.toContain('nc-all');
    }
    expect(inside(page, 'sugar-number')).toMatch(/class="cnp-measure nc-low"[\s\S]*?href="tel:112"/);
    expect(inside(off, 'sugar-number')).not.toContain('nc-low');
    expect(inside(page, 'thyroid')).not.toContain('nc-all');
    expect(inside(await state()(hers(l)), 'bp-in-pregnancy')).toContain('nc-all');
  });
});
