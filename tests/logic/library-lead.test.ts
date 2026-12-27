/* Which article stands first in the health library: by the time of the year, on India's date, the whole year round, and
   never one that is switched off. */
import { beforeAll, describe, expect, test } from 'vitest';
import { articlesOf, leadArticle } from '../../src/lib/articles.ts';
import { articleSchema } from '../../src/lib/source/articles.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { inLang, LANGS, off, read, siteAt, siteWith } from './helpers.ts';

const sites: Record<string, SiteState> = {};
beforeAll(async () => { for (const l of LANGS) sites[l] = await siteAt(inLang('/', l)); });
const at = (site: SiteState, now: string) => leadArticle({ ...site, now: new Date(`${now}+05:30`) });
const on = (now: string, lang = 'en') => {
  const l = at(sites[lang]!, now.includes('T') ? now : `${now}T10:00:00`)!;
  return [l.article.slug, l.why && read(l.why), l.page.month, l.page.day];
};
/** every day from the first of January 2027 on, at noon in India */
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));

describe('every month has its article', () => {
  test.each([
    ['2027-01-15', 'fasting-with-diabetes', /^For Ramzan, from around 8 February$/, 'February', '8'],
    ['2027-02-20', 'fasting-with-diabetes', /^Ramzan is on now$/, 'February', null],
    ['2027-03-12', 'iron-and-tiredness', /^Tired for weeks\?/, 'March', null],
    ['2027-03-20', 'fasting-with-diabetes', /^For Navratri, from 7 April$/, 'April', '7'],
    ['2027-04-20', 'eating-in-pregnancy', /^A baby on the way\?/, 'April', null],
    ['2027-05-20', 'first-period-guide', /holidays/, 'May', null],
    ['2027-06-10', 'first-period-guide', /holidays/, 'June', null],
    ['2027-06-25', 'vaccines-for-grown-ups', /^The rains bring flu\./, 'June', null],
    ['2027-07-10', 'platelets-in-dengue', /^It is dengue season$/, 'July', null],
    ['2027-08-10', 'platelets-in-dengue', /^It is dengue season$/, 'August', null],
    ['2027-09-15', 'fasting-with-diabetes', /^For Navratri, from 30 September$/, 'September', '30'],
    ['2027-10-20', 'platelets-in-dengue', /^It is dengue season$/, 'October', null],
    ['2027-11-20', 'vaccines-for-grown-ups', /^Winter brings flu\./, 'November', null],
    ['2027-12-05', 'vaccines-for-grown-ups', /^Winter brings flu\./, 'December', null],
    ['2027-12-20', 'fasting-with-diabetes', /^For Ramzan, from around 28 January$/, 'January', '28'],
    // once the fasts in the data are used up, the seasons still carry every month
    ['2040-01-15', 'vaccines-for-grown-ups', /^It is flu season\./, 'January', null],
    ['2040-02-20', 'iron-and-tiredness', /^Tired for weeks\?/, 'February', null],
    ['2040-04-05', 'eating-in-pregnancy', /^11 April is National Safe Motherhood Day$/, 'April', '11'],
    ['2040-04-11', 'eating-in-pregnancy', /^11 April is National Safe Motherhood Day$/, 'April', '11'],
    ['2040-04-12', 'eating-in-pregnancy', /^A baby on the way\?/, 'April', null],
  ])('%s: %s', (day, slug, why, month, date) => {
    const lead = on(day);
    expect([lead[0], lead[2], lead[3]]).toEqual([slug, month, date]);
    expect(lead[1]).toMatch(why);
  });

  test.each(LANGS)('%s: no day of four years is without a reason, no date is in the past, and all six take their turn each year', (lang) => {
    const led = new Map<string, Set<string>>();
    for (const day of days(4 * 365 + 1)) {
      const { article, why, page } = at(sites[lang]!, `${day}T12:00:00`)!;
      expect(why, day).toBeTruthy();
      expect(why, day).not.toMatch(/[{}]|undefined/);
      // it stands over the title like a label: one sentence, without a full stop
      if (!/[.।].+/.test(why!)) expect(why, day).not.toMatch(/[.।]$/);
      if (page.day) {
        const shown = new Date(`${day}T12:00:00Z`);
        // the calendar shows a day within the next seven weeks
        const to = Array.from({ length: 50 }, (_, i) => new Date(shown.getTime() + i * 86_400_000)).some((d) => String(d.getUTCDate()) === page.day && new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', timeZone: 'UTC' }).format(d) === page.month);
        expect(to, `${day}: ${page.day} ${page.month}`).toBe(true);
      }
      const year = day.slice(0, 4);
      led.set(year, (led.get(year) ?? new Set()).add(article.slug));
    }
    // the fasts in the data reach to April 2029; add the next ones and this may reach further
    for (const [year, slugs] of led) if (year < '2030') expect(slugs.size, year).toBe(6);
  });

  test('a new day begins at midnight in India', () => {
    expect(on('2027-03-09T23:59:00')[0]).toBe('fasting-with-diabetes');
    expect(on('2027-03-10T00:00:00')[0]).toBe('iron-and-tiredness');
  });
  test('Hindi and Hinglish say it in their own words, with their own month', () => {
    expect(on('2027-01-15', 'hi')).toEqual(['fasting-with-diabetes', expect.stringMatching(/^रमज़ान के लिए, क़रीब 8 (फ़रवरी|फरवरी) से$/), expect.stringMatching(/फ़रवरी|फरवरी/), '8']);
    expect(on('2027-08-10', 'hinglish')[1]).toMatch(/^Dengue ka mausam hai$/);
  });
});

describe('what is switched off never leads', () => {
  test.each([['physician', 'gynaecologist'], ['gynaecologist', 'physician']] as const)('%s hidden: the other doctor’s article, every day of the year', async (hidden, other) => {
    const site = await siteWith(off(`show.${hidden}`));
    for (const day of days(365)) {
      const lead = at(site, `${day}T12:00:00`)!;
      expect(lead.article.author, day).toBe(other);
      expect(articlesOf(site), day).toContain(lead.article);
    }
  });
  test('out of season it is simply the first article that stands, without a reason, on this month’s page', async () => {
    expect(at(await siteWith(off('show.physician')), '2027-08-10T12:00:00')).toMatchObject({ article: { slug: 'iron-and-tiredness' }, why: null, page: { month: 'August', day: null } });
  });
  test('no library, no lead', async () => expect(at(await siteWith(off('library')), '2027-08-10T12:00:00')).toBeUndefined());
});

describe('the data', () => {
  const article = { slug: 'a', author: 'physician', written: '2026-12-22', picture: 'p', figure: 'sayings', problems: [] };
  test.each([
    ['a stretch that ends before it begins', { why: 'x', from: '12-01', to: '01-31' }, 'split it at the New Year'],
    ['a day that is over before its stretch', { why: 'x', from: '04-01', to: '04-30', day: '04-11' }, 'its day is over'],
    ['a day that is none', { why: 'x', from: '13-01', to: '13-02' }, 'day as MM-DD'],
  ])('%s stops the build', (_, lead, message) => expect(() => articleSchema.parse({ ...article, leads: [lead] })).toThrow(message));
});
