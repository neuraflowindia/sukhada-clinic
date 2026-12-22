/* The three policy pages: their contents in reading order, what the switches leave out, their links and numbers, in three languages. */
import { describe, expect, test } from 'vitest';
import { line, policyParts, POLICY_PAGES, postAddress, type Block, type Line } from '../../../src/components/policy/policy.ts';
import { siteAt, type SiteState } from './site-words.ts';

const off = (...keys: string[]) => ({ switches: Object.fromEntries(keys.map((k) => [k, false])) });
const linesOf = (b: Block): Line[] => (b.kind === 'text' ? [b.line] : b.kind === 'list' ? b.lines : []);
const all = (site: SiteState, page: (typeof POLICY_PAGES)[number]): Line[] => policyParts(site, page).flatMap((p) => p.blocks.flatMap(linesOf));
const said = (l: Line): string => l.pieces.map((p) => p.text).join('');
const PATH = { privacy: '/privacy', terms: '/terms', cancellations: '/cancellations' };

describe.each(POLICY_PAGES)('%s', (page) => {
  test.each(['', '/hinglish', '/hi'])('"%s": every part has a name, a place of its own and something to say', async (lang) => {
    const site = await siteAt(lang + PATH[page]), parts = policyParts(site, page), ids = parts.map((p) => p.id);
    expect(ids[0]).toBe('short');
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of parts) { expect(p.title, p.id).toBeTruthy(); expect(p.blocks.length, p.id).toBeGreaterThan(0); }
    for (const l of all(site, page)) expect(said(l)).not.toMatch(/[{}*]|undefined/);
  });

  test('the contents are the same in all three languages', async () => {
    const of = async (lang: string) => policyParts(await siteAt(lang + PATH[page]), page).map((p) => [p.id, p.blocks.map((b) => b.kind)]);
    expect(await of('/hi')).toEqual(await of(''));
    expect(await of('/hinglish')).toEqual(await of(''));
  });

  test('a line that leads somewhere leads to a part of this page or to another policy page', async () => {
    const site = await siteAt(PATH[page]), ids = policyParts(site, page).map((p) => `#${p.id}`), pages = POLICY_PAGES.map((p) => site.routes.path(p, 'en'));
    for (const l of all(site, page)) if (l.to) { expect([...ids, ...pages]).toContain(l.to.href); if (pages.includes(l.to.href)) expect(l.to.label).toBeTruthy(); }
  });
});

test('booking switched off: nothing about bookings, calendars or tax is said, and no part stands empty', async () => {
  const on = policyParts(await siteAt('/privacy'), 'privacy'), without = policyParts(await siteAt('/privacy', off('booking')), 'privacy');
  const groups = (parts: typeof on): string[] => parts.flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'table' ? b.groups.map((g) => g.id) : [])));
  expect(groups(on)).toEqual(expect.arrayContaining(['year', 'calendar', 'tax']));
  expect(groups(without)).not.toContain('calendar');
  expect(groups(without)).not.toContain('tax');
  expect(without.every((p) => p.blocks.length > 0)).toBe(true);
  expect(JSON.stringify(without)).not.toBe(JSON.stringify(on));
});

test('a row of the table follows its own switch', async () => {
  const rows = async (...keys: string[]) => policyParts(await siteAt('/privacy', off(...keys)), 'privacy').flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'table' ? b.groups.flatMap((g) => g.rows.map((r) => r.id)) : [])));
  expect(await rows()).toContain('note');
  expect(await rows('booking.note')).not.toContain('note');
});

test('emergency numbers are calls, links to other sites carry their address, and the words stay whole', async () => {
  const lines = (await Promise.all(POLICY_PAGES.map(async (p) => all(await siteAt(PATH[p]), p)))).flat(), pieces = lines.flatMap((l) => l.pieces);
  const sos = pieces.filter((p) => p.kind === 'sos'), out = pieces.filter((p) => p.kind === 'out');
  expect(sos.length).toBeGreaterThan(0);
  for (const p of sos) expect(p.href).toBe(`tel:${p.text}`);
  for (const p of out) expect(p.href).toMatch(/^https:\/\//);
  expect(pieces.some((p) => p.kind === 'strong')).toBe(true);
});

describe('a mistake in the words stops the build', () => {
  const broken = async (layout: unknown): Promise<SiteState> => { const site = await siteAt('/privacy'); return { ...site, bundles: { ...site.bundles, privacy: { ...site.bundles.privacy, en: { ...(site.bundles.privacy!.en as object), layout } } } } as SiteState; };
  test('no layout', async () => { const site = await broken(undefined); expect(() => policyParts(site, 'privacy')).toThrow(/no layout/); });
  test('a link on words the sentence does not hold', async () => { const site = await siteAt('/privacy'); expect(() => line(site, 'privacy', 'short', { b: 's2', link: 'words that are not there', href: 'https://example.org' })).toThrow(/does not hold the linked words/); });
  test('a list or a table whose lines are all hidden is left out, and so is its part', async () => {
    const site = await broken([{ id: 'short', blocks: ['s2'] }, { id: 'keep', blocks: [[{ b: 's1', when: '!booking' }], { table: 'keep', groups: [{ id: 'year', rows: [{ id: 'visit', when: '!booking' }] }] }] }]);
    expect(policyParts(site, 'privacy').map((p) => p.id)).toEqual(['short']);
  });
});

test('the address for the post, in the page’s language', async () => {
  expect(postAddress(await siteAt('/privacy'))).toBe('Sukhada Clinic, B-1/27 Vipul Khand, Gomti Nagar, Lucknow 226010');
  expect(postAddress(await siteAt('/hi/privacy'))).toMatch(/लखनऊ 226010$/);
});
