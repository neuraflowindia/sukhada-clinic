/* Home as it is drawn: what the first look of 27 December 2026 asked for, in each language. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { formatRupees } from '../../../src/lib/i18n.ts';
import { inLang, off } from '../helpers.ts';
import { decode, markup, start, state } from './site.ts';
import { siteAt } from './site-words.ts';

let stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); }, 120_000);
afterAll(() => stop());

const home = async (lang: 'en' | 'hinglish' | 'hi' = 'en', switches: Record<string, boolean> = {}): Promise<string> => markup((await state({ switches })(inLang('/', lang))).html);
const VIDEO = { video: true, 'video.physician': true, 'video.gynaecologist': true };
const text = (html: string): string => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** What the elements of one class say, in the page's order (elements without another of their kind inside). */
const say = (html: string, cls: string): string[] => [...html.matchAll(new RegExp(`<(\\w+)[^>]*class="(?:[^"]* )?${cls}(?: [^"]*)?"[^>]*>([\\s\\S]*?)</\\1>`, 'g'))].map((m) => text(m[2]!));

describe.each(['en', 'hinglish', 'hi'] as const)('in %s', (lang) => {
  test('the first question, open, is what a visit costs', async () => {
    const site = await siteAt(inLang('/', lang)), page = await home(lang), first = /<details([^>]*)>\s*<summary[^>]*>([\s\S]*?)<\/summary>/.exec(page.slice(page.indexOf('class="hq-wrap')))!;
    expect(text(first[2]!)).toBe(site.t('questions:cost.q'));
    expect(first[1]).toMatch(/\sopen\b/);
  });
  test('each doctor’s card says what that doctor sees most, and the fee', async () => {
    const site = await siteAt(inLang('/', lang)), page = await home(lang);
    expect(say(page, 'dc-sees')).toEqual(site.practice.doctors.map((d) => text(site.t(`home:doctors.sees.${d.role}`))));
    expect(say(page, 'dc-fee')).toEqual(site.practice.doctors.map((d) => text(site.t('home:doctors.feeLine', { fee: formatRupees(d.fee) }))));
  });
  test('each doctor’s registration names its council in words, and the whole of it is there to be read out', async () => {
    const site = await siteAt(inLang('/', lang)), seals = say(await home(lang), 'dc-seal');
    expect(seals).toHaveLength(2);
    site.practice.doctors.forEach((d, i) => expect(seals[i]).toContain(site.t('home:doctors.seal', { registration: d.registration })));
    expect(seals.join(' ')).not.toMatch(/यूपीएमसी|UPMC/);
  });
  test('switched on, a video visit is a way to book one with that doctor; its price stands beside it only once there is one', async () => {
    expect(await home(lang)).not.toMatch(/dc-video|visit=video/);
    const page = await home(lang, VIDEO), site = await siteAt(inLang('/', lang));
    const videos = [...page.matchAll(/<a class="dc-video" href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g)];
    expect(videos.map((v) => decode(v[1]!))).toEqual(site.practice.doctors.map((d) => `${site.routes.path('book', site.lang)}?doctor=${d.role}&visit=video`));
    videos.forEach((v, i) => {
      expect(v[2]).toContain('data-book-visit="video"');
      const fee = site.practice.doctors[i]!.videoFee;
      if (fee) expect(text(v[3]!)).toContain(formatRupees(fee)); else expect(text(v[3]!)).not.toMatch(/₹|NaN/);
      expect(text(v[3]!)).toContain(text(site.practice.doctors[i]!.name.full[site.lang]));
    });
  });
  test('sugar is the first problem under the question', async () => {
    const chips = [...(await home(lang)).matchAll(/<a class="hb-chip[^>]*data-problem="([^"]*)"/g)].map((m) => m[1]);
    expect(chips[0]).toBe('physician.sugar');
    expect(chips).toHaveLength(16);
  });
  test('the calendar says once what a time is for', async () => {
    const site = await siteAt(inLang('/', lang));
    expect(say(await home(lang), 'tm-choose')).toEqual([site.t('home:timings.choose')]);
  });
});

test('where nothing can be booked here, nobody is told to choose a time', async () => {
  expect(say(await home('en', off('booking')), 'tm-choose')).toEqual([]);
  expect(say(await home('en', off('booking.physician')), 'tm-choose')).toHaveLength(1);
});
test('where a doctor cannot be booked here, the video visit is named and is no link', async () => {
  const page = await home('en', { ...VIDEO, ...off('booking') });
  expect(page).not.toMatch(/<a class="dc-video"/);
  expect(page.match(/<span class="dc-video"/g)).toHaveLength(2);
});
test('every organ that opens a card has its name ready, nothing is named where nothing opens, and no label carries a dot of its own', async () => {
  const hero = await home(), figure = hero.slice(hero.indexOf('hb-case-fig'), hero.indexOf('hb-case-glass'));
  const names = [...figure.matchAll(/data-at="([^"]*)"/g)].map((m) => m[1]), hits = new Set([...figure.matchAll(/class="bf-hit"[^>]*data-problem="([^"]*)"/g)].map((m) => m[1]));
  expect(new Set(names)).toEqual(hits);
  expect(names).toHaveLength(hits.size);
  expect(hits.size).toBeGreaterThan(5);
  for (const [, inside] of hero.matchAll(/<a class="hb-chip"[^>]*>([\s\S]*?)<\/a>/g)) expect(inside!.trim()).toMatch(/^<span class="hb-chip-t"[^>]*>[^<]+<\/span>$/);
  const alone = await home('en', { 'show.gynaecologist': false });
  expect(alone).not.toMatch(/data-at="gynaecologist/);
});
test('the danger stands straight after the first paragraph of every card that has one', async () => {
  const cards = (await home()).split(/class="pc-about"/).slice(1);
  expect(cards.length).toBeGreaterThan(12);
  const urgent = cards.filter((c) => c.includes('pc-danger'));
  expect(urgent.length).toBeGreaterThan(5);
  for (const c of urgent) expect(text(c.slice(c.indexOf('</p>'), c.indexOf('class="pc-danger"')).replace(/<[^>]*$/, '')), c.slice(0, 80)).toBe('');
});
test('both cards open with the doctor’s photograph and two things from the desk, and no picture is asked for that is not there', async () => {
  const scenes = (await home()).split(/data-dc-scene/).slice(1).map((s) => s.slice(0, s.indexOf('dc-who')));
  expect(scenes).toHaveLength(2);
  scenes.forEach((s, i) => expect(s).toMatch(new RegExp(`class="dc-photo"[\\s\\S]*?<img src="/img/portraits/${['physician', 'gynaecologist'][i]}\\.`)));
  for (const s of scenes) expect([s.match(/<img/g)!.length, s.match(/class="dc-thing"/g)!.length]).toEqual([3, 2]);
  for (const s of scenes) expect(s).not.toMatch(/body-|torso|figure/);
});
