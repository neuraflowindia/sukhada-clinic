/* The limits of the condition pages' tools, over every reading a person can have. scripts/check-bands.mjs and check-weeks.mjs
   prove each edge; here: no reading is left without its row or between two, and a worse reading is
   never told something milder. */
import { beforeAll, describe, expect, test } from 'vitest';
import { BP, BP_BANDS, BP_HOME, BP_PLACES, BP_SHOWN, SUGAR, SUGAR_BANDS, SUGAR_KINDS, SUGAR_SHOWN, TSH, type BpBand, type BpLimits, type Range, type SugarBand, type SugarKind } from '../../src/data/number-bands.ts';
import { BP_PREGNANCY, FAILED, PERIOD_ANSWERS, PERIOD_ASKS, periodAnswer, PREGNANCY, STOPS, SUGAR_PREGNANCY, TIMINGS } from '../../src/data/women-bands.ts';
import { flatten } from '../../src/lib/words-check.ts';
import { dayNumber, dayText, daysOf, keyOf, monthsBack, monthText, placeOf, rangeText, stopDays, todayOf } from '../../src/lib/week-dates.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { LANGS, siteAt } from './helpers.ts';

const holds = (n: number, [from, below]: Range) => (from === null || n >= from) && (below === null || n < below);
/** every reading a report can print: whole numbers, or tenths for HbA1c */
const readings = (kind: SugarKind) => (kind === 'hba1c' ? Array.from({ length: 171 }, (_, i) => (30 + i) / 10) : Array.from({ length: 881 }, (_, i) => 20 + i));
const sugarRows = (kind: SugarKind, n: number): SugarBand[] => SUGAR_BANDS.filter((b) => SUGAR[b][kind] && holds(n, SUGAR[b][kind]!));

describe('blood sugar', () => {
  test.each(SUGAR_KINDS)('%s: every reading stands in one printed row and only one, and rows only rise', (kind) => {
    let before = 0;
    for (const n of readings(kind)) {
      const rows = sugarRows(kind, n);
      expect(rows, `${kind} ${n}`).toHaveLength(1);
      const now = SUGAR_BANDS.indexOf(rows[0]!);
      expect(now, `${kind} ${n}`).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });
  test('between two whole numbers there is no hole', () => {
    expect([sugarRows('fasting', 99.9), sugarRows('fasting', 125.5), sugarRows('hba1c', 5.69), sugarRows('hba1c', 6.49)]).toEqual([['inRange'], ['borderline'], ['inRange'], ['borderline']]);
  });
  test('the reading the instrument shows for a row stands in that row, and every row a test has shows one', () => {
    for (const kind of SUGAR_KINDS) {
      expect(Object.keys(SUGAR_SHOWN[kind]), kind).toEqual(SUGAR_BANDS.filter((b) => SUGAR[b][kind]));
      for (const [band, n] of Object.entries(SUGAR_SHOWN[kind])) expect(sugarRows(kind, n), `${kind} ${n}`).toEqual([band]);
    }
  });
});

/** the rows of a printed chart in which a person finds a reading: the upper number, "and" or "or", the lower number */
const bpRows = (u: number, l: number, limits: BpLimits): BpBand[] => BP_BANDS.filter((b) => {
  const r = limits[b];
  if (!r) return false;
  const [up, low] = [holds(u, r.upper), !!r.lower && holds(l, r.lower)];
  return r.join === 'and' ? up && low : r.join === 'or' ? up || low : up;
});
/** what the card says to do with two rows: "Take the one for higher BP" */
const taken = (u: number, l: number, limits: BpLimits): BpBand => bpRows(u, l, limits).at(-1)!;
const rank = (b: BpBand) => BP_BANDS.indexOf(b);
const everyPair = (each: (u: number, l: number) => void) => { for (let u = 50; u <= 280; u++) for (let l = 25; l < Math.min(u, 181); l++) each(u, l); };

describe.each([['blood pressure at a clinic', BP], ['blood pressure at home', BP_HOME], ['blood pressure in pregnancy', BP_PREGNANCY]] as [string, BpLimits][])('%s', (_, limits) => {
  test('every pair of numbers is found in a printed row, and one more on either side never leads to a milder one', () => {
    everyPair((u, l) => {
      const rows = bpRows(u, l, limits);
      if (!rows.length) expect.fail(`${u}/${l} stands in no row`);
      for (const [a, b] of [[u + 1, l], [u, l + 1]] as const) if (rank(taken(a, b, limits)) < rank(taken(u, l, limits))) expect.fail(`${a}/${b} is milder than ${u}/${l}`);
    });
  });
  test('"in range" never stands beside another row: a reading that is low, or high on either side, is not found there', () => {
    everyPair((u, l) => { const rows = bpRows(u, l, limits); if (rows.includes('inRange') && rows.length > 1) expect.fail(`${u}/${l}: ${rows}`); });
  });
  test('the reading the instrument shows for a row stands in that row alone', () => {
    for (const b of BP_BANDS) if (limits[b]) expect(bpRows(...BP_SHOWN[b], limits), b).toEqual([b]);
  });
});

test('at home no reading is judged milder than at a clinic, and where they differ it is "high" at home', () => {
  expect(BP_PLACES).toEqual(['home', 'clinic']);
  expect([[134, 84], [135, 84], [134, 85]].map(([u, l]) => taken(u!, l!, BP_HOME))).toEqual(['raised', 'high', 'high']);
  let differ = 0;
  everyPair((u, l) => {
    const home = taken(u, l, BP_HOME), clinic = taken(u, l, BP);
    if (home !== clinic) { differ++; if (home !== 'high' || clinic !== 'raised') expect.fail(`${u}/${l}: ${home}, ${clinic}`); }
  });
  expect(differ).toBeGreaterThan(0);
});
test('in pregnancy no reading is judged milder than outside it, but for the low and the slightly raised ones', () => {
  everyPair((u, l) => {
    const [usual, pregnant] = [taken(u, l, BP), taken(u, l, BP_PREGNANCY)];
    if (usual === 'high' && !['high', 'veryHigh'].includes(pregnant)) expect.fail(`${u}/${l}`);
    if (usual === 'veryHigh' && pregnant !== 'veryHigh') expect.fail(`${u}/${l}`);
  });
});
test('sugar in pregnancy: what is asked of her lies inside what is usual for everybody else', () => {
  expect(sugarRows('fasting', SUGAR_PREGNANCY.fasting - 1)).toEqual(['inRange']);
  expect(sugarRows('after', SUGAR_PREGNANCY.after - 1)).toEqual(['inRange']);
  expect([sugarRows('fasting', SUGAR_PREGNANCY.low - 1), sugarRows('fasting', SUGAR_PREGNANCY.low)]).toEqual([['low'], ['inRange']]);
  expect(FAILED.pill).toBeLessThan(FAILED.copper);
});

describe('the thyroid rows', () => {
  let site: SiteState;
  beforeAll(async () => { site = await siteAt('/internal-medicine'); });
  test('the usual numbers are printed as "about", once in the code and nowhere in the words; the report’s own range comes first', async () => {
    expect(TSH).toEqual({ from: 0.4, to: 4 });
    for (const lang of LANGS) {
      const words = flatten(site.bundles.condition![lang]);
      const rows = Object.entries(words).filter(([k]) => /tsh|thyroid/i.test(k) && /row|high|low|range/i.test(k));
      expect(rows.length, lang).toBeGreaterThan(0);
      for (const [k, v] of rows) expect(v, `${lang} ${k}`).not.toMatch(/\d(\.\d)?\s*(mIU|µIU|uIU)/i);
      expect(words['general.problems.thyroid.chart.range']?.length, `${lang}: the laboratory’s own range`).toBeGreaterThan(10);
    }
  });
});

describe('the period check', () => {
  const by = PERIOD_ASKS.map((ask) => [null, ...PERIOD_ANSWERS.filter((a) => a.ask === ask)]);
  const all = by[0]!.flatMap((a) => by[1]!.flatMap((b) => by[2]!.map((c) => [a, b, c].filter((x) => x !== null))));
  const urgency = (ids: string[]) => { const r = periodAnswer(ids); return r ? TIMINGS.indexOf(r.timing) : -1; };
  test('one more answer never makes it less urgent, and the order of tapping makes no difference', () => {
    for (const chosen of all) {
      const ids = chosen.map((a) => a.id);
      for (const id of ids) expect(urgency(ids), ids.join()).toBeGreaterThanOrEqual(urgency(ids.filter((x) => x !== id)));
      expect(periodAnswer([...ids].reverse())).toEqual(periodAnswer(ids));
      if (ids.length) expect(urgency(ids)).toBe(Math.max(...chosen.map((a) => TIMINGS.indexOf(a.timing))));
    }
  });
  test('every sentence it can say is written in each language', async () => {
    const said = new Set(all.flatMap((c) => periodAnswer(c.map((a) => a.id))?.why ?? []));
    const keys = Object.keys(flatten((await siteAt('/')).bundles.condition!.en));
    for (const why of said) expect(keys.some((k) => k.startsWith('women.') && k.endsWith(`.${why}`)), why).toBe(true);
  });
});

describe('the weeks of a pregnancy', () => {
  test('from the first day to the last there is one place for each day, and it only moves on', () => {
    let stop = -1, order = 0;
    for (let n = 0; n <= PREGNANCY.last; n++) {
      const p = placeOf(n);
      expect(p.weeks * 7 + p.days).toBe(n);
      const o = ['early', 'weeks', 'late'].indexOf(p.state);
      expect(o).toBeGreaterThanOrEqual(order); order = o;
      if (p.now !== null) {
        const [first, last] = stopDays(0, p.now);
        expect(n >= first && n <= last && p.now >= stop).toBe(true); stop = p.now;
      }
      if (p.next !== null) expect(stopDays(0, p.next)[0]).toBeGreaterThan(n);
      // no day of a pregnancy that is going on is without a stop to look to
      if (p.state !== 'late') expect(p.now ?? p.next, `day ${n}`).not.toBeNull();
    }
    expect(PREGNANCY.parts.flat()).toEqual([0, 14, 14, 28, 28, PREGNANCY.due / 7]);
    expect(STOPS.at(-1)!.to * 7).toBe(PREGNANCY.due);
  });
  test('on every day of four years the lists hold each month once and end today', () => {
    for (let t = dayNumber(2026, 1, 1); t < dayNumber(2030, 1, 1); t++) {
      const months = monthsBack(t), days = months.flatMap((m) => daysOf(m, t));
      if (new Set(months.map((m) => m.m)).size !== months.length) expect.fail(`${keyOf(t)}: a month stands twice`);
      if (days.length !== PREGNANCY.last + 1) expect.fail(`${keyOf(t)}: ${days.length} days`);
      if (Number(keyOf(t).slice(8)) !== daysOf(months[0]!, t).at(-1)) expect.fail(`${keyOf(t)}: does not end today`);
    }
  });
  test.each([['en', 'October', '5 October', '24 July 2027', '12', '25 January 2027'], ['hinglish', 'October', '5 October', '24 July 2027', '12', '25 January 2027'], ['hi', 'अक्टूबर', '5 अक्टूबर', '24 जुलाई 2027', '12', '25 जनवरी 2027']] as const)('%s: months and dates as people say them', (lang, month, day, next, from, to) => {
    const today = todayOf(new Date('2026-12-22T06:00:00Z'));
    expect(monthText({ y: 2026, m: 10 }, lang)).toBe(month);
    expect([dayText(dayNumber(2026, 10, 5), today, lang), dayText(dayNumber(2027, 7, 24), today, lang)]).toEqual([day, next]);
    expect(rangeText(dayNumber(2027, 1, 12), dayNumber(2027, 1, 25), today, lang)).toEqual({ from, to });
  });
  test('any stretch of days can be read back to its own two days, whatever year it begins and ends in', () => {
    const today = dayNumber(2026, 12, 22);
    for (let from = dayNumber(2025, 11, 1); from < dayNumber(2028, 2, 1); from += 3) for (const long of [6, 20, 34]) {
      const r = rangeText(from, from + long, today, 'en'), [d1, m1, y1] = r.from.split(' '), [d2, m2, y2 = '2026'] = r.to.split(' ');
      // what the first half leaves out it takes from the second; a year that is left out of both is this year
      const start = `${d1} ${m1 ?? m2} ${y1 ?? (m1 && Date.parse(`${d1} ${m1} ${y2} UTC`) > Date.parse(`${d2} ${m2} ${y2} UTC`) ? 2026 : y2)}`;
      expect(new Date(`${start} UTC`).toISOString().slice(0, 10), `${r.from} to ${r.to}`).toBe(keyOf(from));
      expect(new Date(`${d2} ${m2} ${y2} UTC`).toISOString().slice(0, 10)).toBe(keyOf(from + long));
    }
  });
});
