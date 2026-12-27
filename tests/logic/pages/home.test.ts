/* Home as it is drawn: what the first look of 27 December 2026 asked for, in each language. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { inLang, off } from '../helpers.ts';
import { decode, markup, start, state } from './site.ts';
import { siteAt } from './site-words.ts';

let stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); }, 120_000);
afterAll(() => stop());

const home = async (lang: 'en' | 'hinglish' | 'hi' = 'en', switches: Record<string, boolean> = {}): Promise<string> => markup((await state({ switches })(inLang('/', lang))).html);
const text = (html: string): string => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/** What the elements of one class say, in the page's order (elements without another of their kind inside). */
const say = (html: string, cls: string): string[] => [...html.matchAll(new RegExp(`<(\\w+)[^>]*class="(?:[^"]* )?${cls}(?: [^"]*)?"[^>]*>([\\s\\S]*?)</\\1>`, 'g'))].map((m) => text(m[2]!));

describe.each(['en', 'hinglish', 'hi'] as const)('in %s', (lang) => {
  test('the first question, open, is what a visit costs; where the deliveries are done is still among them', async () => {
    const site = await siteAt(inLang('/', lang)), page = await home(lang), first = /<details([^>]*)>\s*<summary[^>]*>([\s\S]*?)<\/summary>/.exec(page.slice(page.indexOf('class="hq-wrap')))!;
    expect(text(first[2]!)).toBe(site.t('questions:cost.q'));
    expect(first[1]).toMatch(/\sopen\b/);
    expect(text(page.slice(page.indexOf('class="hq-wrap')))).toContain(site.t('questions:deliveries.q'));
  });
  test('each doctor’s card says what is done here, or where', async () => {
    const site = await siteAt(inLang('/', lang));
    expect(say(await home(lang), 'dc-here')).toEqual([site.t('home:doctors.here.physician'), site.t('home:doctors.here.gynaecologist')]);
  });
  test('each doctor’s registration names its council in words, and the whole of it is there to be read out', async () => {
    const site = await siteAt(inLang('/', lang)), seals = say(await home(lang), 'dc-seal');
    expect(seals).toHaveLength(2);
    site.practice.doctors.forEach((d, i) => expect(seals[i]).toContain(site.t('home:doctors.seal', { registration: d.registration })));
    expect(seals.join(' ')).not.toMatch(/यूपीएमसी|UPMC/);
  });
  test('a video visit is a way to book one with that doctor, its price beside it', async () => {
    const page = await home(lang), site = await siteAt(inLang('/', lang));
    const videos = [...page.matchAll(/<a class="dc-video" href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g)];
    expect(videos.map((v) => decode(v[1]!))).toEqual(site.practice.doctors.map((d) => `${site.routes.path('book', site.lang)}?doctor=${d.role}&visit=video`));
    videos.forEach((v, i) => {
      expect(v[2]).toContain('data-book-visit="video"');
      expect(text(v[3]!)).toMatch(new RegExp(`₹\\s?${site.practice.doctors[i]!.videoFee}`));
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
  const page = await home('en', off('booking'));
  expect(page).not.toMatch(/<a class="dc-video"/);
  expect(page.match(/<span class="dc-video"/g)).toHaveLength(2);
});
test('every organ that opens a card carries one dot, and no dot is left where nothing opens', async () => {
  const hero = await home(), figure = hero.slice(hero.indexOf('hb-case-fig'), hero.indexOf('hb-case-glass'));
  const dots = [...figure.matchAll(/data-dot="([^"]*)"/g)].map((m) => m[1]), hits = new Set([...figure.matchAll(/class="bf-hit"[^>]*data-problem="([^"]*)"/g)].map((m) => m[1]));
  expect(new Set(dots)).toEqual(hits);
  expect(dots).toHaveLength(hits.size);
  const alone = await home('en', { 'show.gynaecologist': false });
  expect(alone).not.toMatch(/data-dot="gynaecologist/);
});
test('without deliveries, her card says nothing about them', async () => {
  const site = await siteAt('/');
  expect(say(await home('en', off('deliveries')), 'dc-here')).toEqual([site.t('home:doctors.here.physician')]);
});
test('the danger stands straight after the first paragraph of every card that has one', async () => {
  const cards = (await home()).split(/class="pc-about"/).slice(1);
  expect(cards.length).toBeGreaterThan(12);
  const urgent = cards.filter((c) => c.includes('pc-danger'));
  expect(urgent.length).toBeGreaterThan(5);
  for (const c of urgent) expect(text(c.slice(c.indexOf('</p>'), c.indexOf('class="pc-danger"')).replace(/<[^>]*$/, '')), c.slice(0, 80)).toBe('');
});
test('until there are photographs, both cards open with a still life of three things, and no picture is asked for that is not there', async () => {
  const scenes = (await home()).split(/data-dc-scene/).slice(1).map((s) => s.slice(0, s.indexOf('dc-who')));
  expect(scenes).toHaveLength(2);
  for (const s of scenes) expect(s.match(/<img/g)).toHaveLength(3);
  for (const s of scenes) expect(s).not.toMatch(/body-|torso|figure/);
});
