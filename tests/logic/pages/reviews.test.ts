/* What patients say: their own words, on Home and on the page of the doctor they speak of, and nothing the clinic cannot show
   for certain beside them: no stars, no number of reviews, no whole surname of a patient. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { SiteState } from '../../../src/lib/site-state.ts';
import type { Review } from '../../../src/lib/types.ts';
import { siteAt } from '../helpers.ts';
import { decode, start, state, words, type Page } from './site.ts';

const LANGS = ['en', 'hinglish', 'hi'] as const, PREFIX = { en: '', hinglish: '/hinglish', hi: '/hi' };
const now = state();
const row = (page: Page): string => /<section class="[^"]*\bhr\b[^"]*" id="reviews"[\s\S]*?<\/section>/.exec(page.html)![0];
let site: SiteState, reviews: Review[], stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); site = await siteAt('/'); reviews = site.practice.reviews; }, 120_000);
afterAll(() => stop());
const shown = (html: string): string[] => [...html.matchAll(/<figure class="[^"]*\bhr-card\b[\s\S]*?<\/figure>/g)].map((m) => words(m[0]));

describe.each(LANGS)('in %s', (lang) => {
  test.each([
    ['Home', '/', () => true],
    ['Dr. Sanjay’s page', '/doctors/physician', (r: Review) => r.about === 'physician'],
    ['Dr. Parul’s page', '/doctors/gynaecologist', (r: Review) => r.about === 'gynaecologist'],
  ] as Array<[string, string, (r: Review) => boolean]>)('%s has each of its reviews, whole, with the name', async (_, path, own) => {
    const cards = shown(row(await now((PREFIX[lang] + path).replace(/(.)\/$/, '$1')))), mine = reviews.filter(own);
    expect(mine.length).toBeGreaterThan(5);
    for (const r of reviews) expect(cards.some((c) => c.includes(decode(r.quote[lang])) && c.includes(decode(r.name[lang]))), r.id).toBe(own(r));
  });
  test('a translation says that it is one', async () => {
    const said = words(row(await now(PREFIX[lang] || '/')));
    expect(said.includes(decode((await siteAt(PREFIX[lang] || '/')).t('home:reviews.translated')))).toBe(lang !== 'en');
  });
  test('beside them stands no star, no count and no link to Google', async () => {
    for (const path of ['/', '/doctors/physician', '/doctors/gynaecologist']) expect(row(await now((PREFIX[lang] + path).replace(/(.)\/$/, '$1'))), path).not.toMatch(/hr-score|google|★/i);
  });
});

test('none praises what the clinic does not have: scans, a room for the night, a fee for two visits, a home or a video visit', () => {
  for (const r of reviews) expect(`${r.quote.en} ${r.quote.hinglish} ${r.quote.hi}`, r.id).not.toMatch(/ultrasound|sonograph|\bscans?\b|\bECG\b|24|round.the.clock|observation|video|home visit|₹|अल्ट्रासाउंड|सोनोग्राफ/i);
});
test('a patient is a first name and one letter', () => {
  for (const r of reviews) expect(r.name.en, r.id).toMatch(/^(?:(?:Dr|Mr|Mrs|Ms)\. )?[A-Z][a-z]+ [A-Z]\.$/);
  expect(new Set(reviews.map((r) => r.id)).size).toBe(reviews.length);
});
