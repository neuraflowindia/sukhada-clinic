/* women-bands.ts — every medical limit on the page "Women's health" (chunk 16 plan §6), in one place for a doctor to read:
   the page prints these numbers, and the same numbers decide what its three tools answer.
   A CHANGE HERE IS A MEDICAL DECISION: the doctor's, never the website's.
   The sentences that go with them are content/pages/condition/{en,hinglish,hi}.yaml, group `women`.
   Sources for every line: 0006-qa/2026-12-22-chunk-16-women/sources.md. Proved by scripts/check-weeks.mjs and check-bands.mjs. */
import type { BpLimits } from './number-bands.ts';

/* ================= 1. Is my period in the usual range? ================= */

/** how soon to come, from "nothing to do" to "now"; `book`: a visit on a day that suits her, `test`: a pregnancy test, then a visit */
export const TIMINGS = ['usual', 'book', 'test', 'week', 'hospital'] as const;
export type Timing = (typeof TIMINGS)[number];

export const PERIOD = {
  /** days from the first day of one period to the first day of the next */
  gap: { from: 24, to: 38 },
  /** months without a period, after which it needs a look */
  none: 3,
  /** days of bleeding: up to this many is usual, one more is not */
  days: 7,
  /** hours one pad lasts on the heaviest day; the three answers meet, so no number of hours is left without one */
  pad: { usual: 3, fast: [1, 3] },
  /** days from period to period that are usual in the first three years of periods */
  young: { from: 21, to: 45 },
} as const;

/** Every answer she can choose, how soon it asks her to come, and the sentence that says why. */
export const PERIOD_ANSWERS = [
  { ask: 'gap', id: 'gapShort', timing: 'book', why: 'whyShort' },
  { ask: 'gap', id: 'gapUsual', timing: 'usual', why: 'whyUsual' },
  { ask: 'gap', id: 'gapLong', timing: 'book', why: 'whyLong' },
  { ask: 'gap', id: 'gapNone', timing: 'test', why: 'whyNone' },
  { ask: 'days', id: 'daysUsual', timing: 'usual', why: 'whyUsual' },
  { ask: 'days', id: 'daysLong', timing: 'book', why: 'whyDays' },
  { ask: 'days', id: 'daysBetween', timing: 'week', why: 'whyBetween' },
  { ask: 'pad', id: 'padUsual', timing: 'usual', why: 'whyUsual' },
  { ask: 'pad', id: 'padFast', timing: 'week', why: 'whyFast' },
  { ask: 'pad', id: 'padHour', timing: 'hospital', why: 'whyHour' },
] as const satisfies ReadonlyArray<{ ask: 'gap' | 'days' | 'pad'; id: string; timing: Timing; why: string }>;
export const PERIOD_ASKS = ['gap', 'days', 'pad'] as const;
export type PeriodAsk = (typeof PERIOD_ASKS)[number];
export type PeriodAnswerId = (typeof PERIOD_ANSWERS)[number]['id'];
export type PeriodWhy = (typeof PERIOD_ANSWERS)[number]['why'] | 'whyTest';

/** The answer to what she has chosen: the most urgent timing among it, and the reason of every choice that has that timing.
    Nothing chosen: null. Two choices that give the same reason say it once. No period for months is never lost behind another
    answer that says "this week": the pregnancy test is said there too. */
export function periodAnswer(chosen: readonly string[]): { timing: Timing; why: PeriodWhy[] } | null {
  const picked = PERIOD_ANSWERS.filter((a) => chosen.includes(a.id));
  if (!picked.length) return null;
  const timing = TIMINGS[Math.max(...picked.map((a) => TIMINGS.indexOf(a.timing)))]!;
  const why: PeriodWhy[] = [...new Set(picked.filter((a) => a.timing === timing).map((a) => a.why))];
  if (timing === 'week' && chosen.includes('gapNone')) why.push('whyTest');
  return { timing, why };
}

/* ================= 2. The weeks of a pregnancy ================= */

/** All in days from the first day of the last period. */
export const PREGNANCY = {
  /** the date it is due: 40 weeks */
  due: 280,
  /** before this many days it is too early to say (4 weeks) */
  early: 28,
  /** from here on: "Not seen a doctor yet? Come this week." (9 weeks: the first visit's weeks are over) */
  unseen: 63,
  /** from here on: "Call us today" (41 weeks) */
  late: 287,
  /** older dates are not offered (43 weeks) */
  last: 301,
  /** the three parts of a pregnancy, in weeks (to 13 weeks and 6 days, to 27 weeks and 6 days, to the due date), for the wheel's three tints */
  parts: [[0, 14], [14, 28], [28, 40]],
} as const;

/** The six stops: first and last week of each, both counted whole ("Weeks 6 to 8" ends on the last day of week 8). */
export const STOPS = [
  { id: 's1', from: 6, to: 8 },
  { id: 's2', from: 11, to: 13 },
  { id: 's3', from: 18, to: 20 },
  { id: 's4', from: 24, to: 28 },
  { id: 's5', from: 30, to: 34 },
  { id: 's6', from: 36, to: 40 },
] as const;

/* ================= 3. BP and sugar in pregnancy ================= */

/** mmHg; in pregnancy and for six weeks after the birth. The worse of the two numbers decides. */
export const BP_PREGNANCY: BpLimits = {
  inRange: { upper: [null, 140], join: 'and', lower: [null, 90] },
  high: { upper: [140, 160], join: 'or', lower: [90, 110] },
  veryHigh: { upper: [160, null], join: 'or', lower: [110, null] },
};

/** mg/dL, on a home meter, for a woman who has sugar in pregnancy */
export const SUGAR_PREGNANCY = { fasting: 95, after: 120, low: 70 } as const;

/* ================= 4. After a method has failed ================= */

/** how many days after sex each still works */
export const FAILED = { pill: 3, copper: 5 } as const;
