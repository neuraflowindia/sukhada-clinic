/* The two doctors' own pages as they are drawn: what a switch leaves on her card and in her list, the sheet he sends people
   home with, and what may stand on neither page. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { off, siteAt } from '../helpers.ts';
import { asSaidBy } from '../../../src/components/doctor/doctor-words.ts';
import { problemsOf } from '../../../src/lib/problems.ts';
import { LANGS, ROLES } from '../../../src/lib/types.ts';
import { markup, start, state, words, type Page } from './site.ts';

const HIS = '/doctors/physician', HERS = '/doctors/gynaecologist', PREFIX = ['', '/hinglish', '/hi'];
let stop: () => Promise<void>, now: ReturnType<typeof state>;
beforeAll(async () => { stop = await start(); now = state(); }, 120_000);
afterAll(() => stop());

/** one part of a drawn page, from its opening tag to its closing one */
const part = (page: Page, from: RegExp, to: string): string => {
  const m = from.exec(page.html);
  return m ? page.html.slice(m.index, page.html.indexOf(to, m.index)) : '';
};
/** the cards on her desk, each as it is drawn */
const cards = (page: Page): string[] => part(page, /<ul class="dq-cards"/, '</ul>').split('<li ').slice(1);
/** the order of a page's own parts, by the class each section starts with */
const order = (page: Page): string[] => [...page.html.matchAll(/<section class="[^"]*?\b(dh|dcare|dw|dq|dr|dd|dn)\b[^"]*"/g)].map((m) => m[1]!);

describe('the cards on her desk', () => {
  test.each(PREFIX)('%s: six questions, each one button named by its question, with the answer beside it before any script runs', async (lang) => {
    const page = await now(lang + HERS), six = cards(page).map((c) => ({
      q: /class="dq-q"[^>]*>([^<]{5,})/.exec(c)?.[1], a: /class="dq-a"[^>]*>([^<]{5,})/.exec(c)?.[1],
      button: /<button[^>]*aria-label="([^"]*)"[^>]*aria-expanded="false"[^>]*aria-controls="([^"]*)"/.exec(c)?.slice(1), id: /id="(dq-a\d)"/.exec(c)?.[1],
    }));
    expect(six).toHaveLength(6);
    for (const c of six) expect([c.a, c.button]).toEqual([expect.any(String), [c.q, c.id]]);
    expect(new Set(six.map((c) => c.id)).size).toBe(6);
  });
  test.each(PREFIX)('%s: every question has its short answer under it, at most eight words, and says that there is more', async (lang) => {
    for (const card of cards(await now(lang + HERS))) {
      const short = words(/<p class="dq-s"[\s\S]*?<\/p>/.exec(card)![0]).replace(/[\s·]+$/, '').trim();
      expect(short.split(/\s+/).length, short).toBeLessThanOrEqual(8);
      expect(short.length, short).toBeGreaterThan(4);
      expect(card).toMatch(/class="dq-more"[^>]*>[^<]{4,}/);
    }
  });
  test.each(PREFIX)('%s: the card in her first screen leads there, on the page itself; nothing opens over it', async (lang) => {
    const { html } = await now(lang + HERS);
    expect(html).toMatch(/<a class="dh-ask"[^>]*href="#ask"/);
    expect(html).toMatch(/<section class="[^"]*\bdq\b[^"]*" id="ask"/);
    expect(html).not.toMatch(/<dialog[^>]*id="ask"/);
  });
  test('beside them stands the nearest way to ask that is on; with none there is no such line', async () => {
    const way = async (...keys: string[]) => /href="([^"]*)"/.exec(part(await state({ switches: off(...keys) })(HERS), /<p class="dq-else"/, '</p>'))?.[1] ?? null;
    expect(await way()).toMatch(/^https:\/\/wa\.me\/91/);
    expect(await way('whatsapp')).toMatch(/^tel:/);
    expect(await way('whatsapp', 'call')).toContain('/book?doctor=gynaecologist');
    expect(await way('whatsapp', 'call', 'booking')).toBeNull();
  });
  test('they are hers alone, and so is the flower by her name; and it lies on her last card, with her face and her name said once', async () => {
    const his = await now(HIS), hers = await now(HERS);
    expect([cards(his), /href="#ask"/.test(his.html), /tuberose/.test(his.html)]).toEqual([[], false, false]);
    expect(part(hers, /<div class="dq-note"/, '</section>')).toContain('tuberose');
    const last = part(hers, /<section class="[^"]*\bdn\b/, '</section>');
    expect([last.includes('pregnancy-wheel'), last.includes('tuberose')]).toEqual([false, true]);
    expect(last).toMatch(/va-portrait--disc/);
    expect(words(last).match(/Dr\. Parul/g)).toHaveLength(1);
  });
});

test('what each doctor has of their own comes straight after what they treat', async () => {
  expect(order(await now(HIS)).slice(0, 4)).toEqual(['dh', 'dcare', 'dw', 'dr']);
  expect(order(await now(HERS)).slice(0, 4)).toEqual(['dh', 'dcare', 'dq', 'dr']);
});

describe('the sheet he sends people home with', () => {
  test.each(PREFIX)('%s: three days of readings, two tablets without a name or a dose, and the day to come back', async (lang) => {
    const page = await now(lang + HIS), sheet = part(page, /<div class="ps"/, '<svg class="ps-ring"');
    /* a real doctor's signature is never imitated */
    expect(page.html).not.toContain('ps-sign');
    expect(sheet.match(/\d{3}\/\d{2}/g) ?? []).toHaveLength(7);
    expect(words(sheet)).not.toMatch(/\d ?(?:mg|ml|मि\.?ग्रा)|undefined|\{/i);
    expect(sheet.match(/class="ps-when"/g) ?? []).toHaveLength(2);
    expect(sheet.match(/<h3 class="ps-tab"[^>]*>[^<]{4,}/g) ?? []).toHaveLength(3);
    expect(words(sheet.slice(sheet.indexOf('class="ps-back')))).toMatch(/\S+ \d{1,2} \S{2,}/);
  });
});

test('nothing on his page speaks of a child as his patient', async () => {
  const said = words((await now(HIS)).html);
  expect(said).not.toMatch(/my (?:son|daughter|baby|child)\b/i);
});
describe.each([['physician', HIS], ['gynaecologist', HERS]] as const)('%s: the wall and the record', (role, path) => {
  const record = async () => part(await now(path), /<section class="[^"]*\bdr\b/, '</section>');
  const doctor = async () => (await siteAt('/')).practice.doctors.find((d) => d.role === role)!;
  test('only real photographs hang on the wall: a degree without one is written in the record, never drawn', async () => {
    const wall = await record(), d = await doctor(), photographed = (list: { id: string }[]) => list.filter((x) => d.certificates.some((c) => c.id === x.id)).length;
    const frames = (kind: string) => wall.match(new RegExp(`class="dr-f dr-f--${kind}\\b`, 'g')) ?? [];
    expect([frames('degree').length, frames('course').length, frames('council').length]).toEqual([photographed(d.degrees), photographed(d.training), 0]);
    expect(wall.match(/class="dr-f /g)).toHaveLength(d.certificates.length);
    /* a frame with a photograph is a button, and the photograph it opens is there under its name */
    const opens = [...wall.matchAll(/data-dr-open="([^"]*)"/g)].map((m) => m[1]);
    expect(opens.sort()).toEqual(d.certificates.map((c) => `dr-cert-${c.id}`).sort());
    for (const id of opens) expect(wall).toMatch(new RegExp(`<dialog[^>]*id="${id}"[^>]*aria-label="[^"]{3,}"`));
  });
  test('everything learned stands in the record in the order it was earned; what is no degree has its year', async () => {
    const d = await doctor(), rows = markup(/<ol class="dr-years"[\s\S]*?<\/ol>/.exec(await record())![0]).split('<li ').slice(1);
    const years = rows.map((r) => /class="dr-year"[^>]*>(\d{4})</.exec(r)?.[1]).filter(Boolean);
    expect(rows).toHaveLength(d.degrees.length + d.honours.length + d.training.length);
    expect(years).toEqual([...d.degrees.flatMap((g) => g.year ?? []), ...[...d.honours, ...d.training].map((c) => c.year)].sort().map(String));
  });
});
test('a course is called a course; a degree is not', async () => {
  for (const [path, course] of [[HIS, 'Course: Clinical Diabetology'], [HERS, 'Course: high-risk pregnancy']] as const) {
    const page = markup((await now(path)).html);
    expect(page).toContain(course);
    expect(page).not.toMatch(/Course:[^<]*(?:MBBS|MD \(Medicine\)|DGO)/);
  }
});
test('her gold medal is never shown without its subject, its year and who gave it, but for what patients call it in their own words', async () => {
  const page = words((await now(HERS)).html.replace(/<blockquote[\s\S]*?<\/blockquote>/g, ' ')), record = words(part(await now(HERS), /<ol class="dr-years"/, '</ol>'));
  expect(record).toMatch(/1985 Gold medal in physiology Physiological Society, King George’s Medical College/);
  expect(page.match(/gold medal(?! in physiology)/gi)).toBeNull();
});
test('the last card says no fee on the doctor’s own page, where it stands at the top, and says it at the foot of an article', async () => {
  const fees = async (path: string) => /class="dn-fees"/.test((await now(path)).html);
  expect([await fees(HIS), await fees(HERS), await fees('/health-library/first-period-guide')]).toEqual([false, false, true]);
});
test('the medal hangs beside her gold medal; the registration stands on the clinic’s plate, with four screws and no medal', async () => {
  for (const [path, medals] of [[HIS, 0], [HERS, 1]] as const) {
    const record = part(await now(path), /<section class="[^"]*\bdr\b/, '</section>'), plate = part(await now(path), /<div class="dr-reg"/, '</div>');
    expect(record.match(/class="dr-medal"/g) ?? []).toHaveLength(medals);
    expect(plate.match(/class="dr-screw"/g)).toHaveLength(4);
    expect(plate).not.toContain('<svg class="fs');
  }
});
test('her fellowships are said in plain words, the letters after; his memberships take one short line each', async () => {
  const hers = words(part(await now(HERS), /<ol class="dr-years"/, '</ol>')), his = words(part(await now(HIS), /<div class="dr-member"/, '</ul>')).replace(/[\s·]+$/, '');
  expect(hers).toContain('2018 Fellow, Indian College of Maternal and Child Health (FICMCH) 2021');
  expect(hers).toContain('2022 Fellow, Indian College of Obstetricians and Gynaecologists (FICOG)');
  expect(his.trim()).toBe('Life member of 2007 Uttar Pradesh Diabetes Association 2015 Association of Physicians of India, Lucknow');
});

describe('the danger lines', () => {
  test.each([['', /very high sugar with vomiting or fast breathing\./], ['/hinglish', /bahut zyada sugar ke saath ulti ya tez saans\./], ['/hi', /बहुत ज़्यादा शुगर के साथ उल्टी या तेज़ साँस।/]] as const)(
    '%s: very high sugar with vomiting or fast breathing is a reason to call', async (lang, line) => expect(line.test(words((await now(lang + HIS)).html))).toBe(true));
  test.each(LANGS)('%s: every line keeps all its signs and leaves the number to the button beside it', async (lang) => {
    const site = await siteAt(lang === 'en' ? '/' : `/${lang}`);
    let seen = 0;
    for (const role of ROLES) for (const p of problemsOf(site, role)) {
      const key = `problems:${role}.${p.key}.danger`;
      if (!site.has(key)) continue;
      seen += 1;
      const whole = site.t(key), said = asSaidBy(site, role).t(key), plain = (x: string) => x.replace(/belly/g, 'tummy');
      expect(said, key).not.toMatch(/\d{3}|call|कॉल|\{/);
      expect(said, key).toMatch(/[.।]$/);
      expect(plain(whole).startsWith(said.slice(0, -1)), key).toBe(true);
      expect(/hospital|अस्पताल/.test(said), key).toBe(/hospital|अस्पताल/.test(whole));
      expect(whole.length - said.length, key).toBeLessThan(34);
    }
    expect(seen).toBeGreaterThan(8);
  });
});
test.each([['/hi', HIS, '60 की उम्र के बाद के चेक-अप के बारे में और पढ़ें'], ['/hi', HERS, 'एचपीवी के टीके के बारे में और पढ़ें'], ['/hinglish', HIS, '60 ki umar ke baad ke check-up ke baare mein Aur padhein']] as const)(
  '%s%s: "%s" is read aloud as it is spoken', async (lang, path, line) => expect(words((await now(lang + path)).html).replace(/\u2060/g, '').replace(/\s+/g, ' ')).toContain(line));
