/* The two doctors' own pages as they are drawn: what a switch leaves on her card and in her list, the sheet he sends people
   home with, and what may stand on neither page. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { off } from '../helpers.ts';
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
  test('they are hers alone, and so is the flower by her name; her last card carries the listener', async () => {
    const his = await now(HIS), hers = await now(HERS);
    expect([cards(his), /href="#ask"/.test(his.html), /tuberose/.test(his.html)]).toEqual([[], false, false]);
    expect(part(hers, /<div class="dq-note"/, '</section>')).toContain('tuberose');
    const last = part(hers, /<section class="[^"]*\bdn\b/, '</section>');
    expect([last.includes('heartbeat-listener'), last.includes('tuberose')]).toEqual([true, false]);
  });
});

test('what each doctor has of their own comes straight after what they treat', async () => {
  expect(order(await now(HIS)).slice(0, 4)).toEqual(['dh', 'dcare', 'dw', 'dr']);
  expect(order(await now(HERS)).slice(0, 4)).toEqual(['dh', 'dcare', 'dq', 'dr']);
});

describe('the sheet he sends people home with', () => {
  test.each(PREFIX)('%s: three days of readings, two tablets without a name or a dose, and the day to come back', async (lang) => {
    const sheet = part(await now(lang + HIS), /<div class="ps"/, '<svg class="ps-sign"');
    expect(sheet.match(/\d{3}\/\d{2}/g) ?? []).toHaveLength(7);
    expect(words(sheet)).not.toMatch(/\d ?(?:mg|ml|मि\.?ग्रा)|undefined|\{/i);
    expect(sheet.match(/class="ps-when"/g) ?? []).toHaveLength(2);
    expect(sheet.match(/<h3 class="ps-tab"[^>]*>[^<]{4,}/g) ?? []).toHaveLength(3);
    expect(words(sheet.slice(sheet.indexOf('class="ps-back')))).toMatch(/\S+ \d{1,2} \S{2,}/);
  });
});

test('no child under the age he sees is in what people say about him', async () => {
  const said = words((await now(HIS)).html);
  expect(said).not.toMatch(/my (?:son|daughter|baby|child)\b/i);
});
test.each([HIS, HERS])('%s: the two degrees hang on the wall; the courses are written under them, each with its year', async (path) => {
  const record = markup(part(await now(path), /<section class="[^"]*\bdr\b/, '</section>')), courses = /<ul class="dr-courses"[\s\S]*?<\/ul>/.exec(record)![0];
  expect([record.match(/dr-f--degree/g), record.match(/dr-f--(?:course|council)/g)]).toEqual([Array(2).fill('dr-f--degree'), null]);
  expect(courses.match(/class="dr-year"[^>]*>\d{4}</g)).toHaveLength(2);
  expect(courses).not.toMatch(/MBBS|MD Medicine|MS Obs/);
});
test('a course is called a course; a degree is not', async () => {
  const his = markup((await now(HIS)).html);
  expect(his).toContain('Certificate course:');
  expect(his).not.toMatch(/Certificate course:[^<]*(?:MBBS|MD Medicine)/);
});
test('the last card says no fee on the doctor’s own page, where it stands at the top, and says it at the foot of an article', async () => {
  const fees = async (path: string) => /class="dn-fees"/.test((await now(path)).html);
  expect([await fees(HIS), await fees(HERS), await fees('/health-library/first-period-guide')]).toEqual([false, false, true]);
});
test.each([['', /very high sugar with vomiting or fast breathing: call 112/], ['/hinglish', /bahut zyada sugar ke saath ulti ya tez saans: turant 112/], ['/hi', /बहुत ज़्यादा शुगर के साथ उल्टी या तेज़ साँस: तुरंत 112/]] as const)(
  '%s: very high sugar with vomiting or fast breathing is a reason to call', async (lang, line) => expect(line.test(words((await now(lang + HIS)).html))).toBe(true));
