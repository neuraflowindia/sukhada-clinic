/* Whose page it is, and what the line at the top then says about when that doctor is next here (three languages). */
import { describe, expect, test } from 'vitest';
import { pageDoctor } from '../../../src/components/parts/page-doctor.ts';
import { siteAt } from './site-words.ts';

const plain = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

test.each([
  ['/', null], ['/visit-us', null], ['/questions', null], ['/our-doctors', null], ['/no-such-page', null],
  ['/internal-medicine', 'physician'], ['/womens-health', 'gynaecologist'], ['/hi/womens-health', 'gynaecologist'], ['/hinglish/internal-medicine', 'physician'],
])('%s: %s', async (path, role) => {
  expect(pageDoctor(await siteAt(path))).toBe(role);
});

test('each doctor’s own page, and each article’s writer', async () => {
  const site = await siteAt('/');
  for (const role of ['physician', 'gynaecologist'] as const) expect(pageDoctor(await siteAt(site.routes.path(`doctor:${role}`, 'en')))).toBe(role);
  expect(site.articles.length).toBeGreaterThan(3);
  for (const a of site.articles) expect(pageDoctor(await siteAt(site.routes.path(`article:${a.slug}`, 'en'))), a.slug).toBe(a.author);
});

test('a doctor who is switched off is named on no page', async () => {
  const site = await siteAt('/'), hers = site.routes.path('doctor:gynaecologist', 'en');
  const off = await siteAt(hers, { switches: { 'show.gynaecologist': false } });
  expect(pageDoctor(off)).toBeNull();
  for (const a of site.articles.filter((x) => x.author === 'gynaecologist')) expect(pageDoctor(await siteAt(site.routes.path(`article:${a.slug}`, 'en'), { switches: { 'show.gynaecologist': false } }))).toBeNull();
});

describe('when that doctor is next here', () => {
  /* Dr. Parul: every day 10:30 to 1, and Monday to Saturday 6:30 to 8:30. 22 December 2026 is a Tuesday. */
  test.each([
    ['2026-12-22T09:00', /^Dr\. Parul: today from 10:30 am/, 'before she comes'],
    ['2026-12-22T15:00', /today from 6:30 pm/, 'between her two sittings'],
    ['2026-12-22T21:00', /tomorrow from 10:30 am/, 'after her last sitting'],
    ['2026-12-27T15:00', /tomorrow from 10:30 am/, 'on Sunday afternoon: there is no evening on a Sunday'],
  ])('%s', async (now, says) => {
    const site = await siteAt('/womens-health', { now });
    expect(plain(site.clock.lines[pageDoctor(site)!])).toMatch(says);
  });

  test('on leave: the first day back', async () => {
    const site = await siteAt('/womens-health', { now: '2026-12-22T21:00', leave: [{ doctor: 'gynaecologist', from: '2026-12-23', to: '2026-12-26' }] });
    expect(plain(site.clock.lines[pageDoctor(site)!])).toMatch(/Sunday from 10:30 am/);
  });

  test('a holiday is stepped over', async () => {
    const site = await siteAt('/internal-medicine', { now: '2026-12-24T22:00', holidays: [{ date: '2026-12-25', kind: 'closed' }] });
    expect(plain(site.clock.lines[pageDoctor(site)!])).toMatch(/Saturday/);
  });

  test.each([['/hinglish/womens-health', /Dr\. Parul.*kal.*10/i], ['/hi/womens-health', /डॉ\. पारुल.*कल.*10/]])('%s', async (path, says) => {
    const site = await siteAt(path, { now: '2026-12-22T21:00' });
    expect(plain(site.clock.lines[pageDoctor(site)!])).toMatch(says);
  });
});
