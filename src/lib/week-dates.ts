/* week-dates.ts — the week finder's arithmetic (chunk 16 plan §6.2). A day is one whole number (days since 1 January 1970,
   counted at noon UTC), so no clock change, month end or leap year can shift it; "today" is the day in India.
   Limits: data/women-bands.ts. Proved by scripts/check-weeks.mjs. No words here: lib/clock.ts names the months. */
import { PREGNANCY, STOPS } from '../data/women-bands.ts';
import { formatDayMonth, india } from './clock.ts';
import type { Lang } from './types.ts';

const DAY = 86_400_000;
export interface Month {
  y: number;
  /** 1 to 12 */
  m: number;
}
export const dayNumber = (y: number, m: number, d: number): number => Math.floor(Date.UTC(y, m - 1, d, 12) / DAY);
export const keyOf = (day: number): string => new Date(day * DAY + DAY / 2).toISOString().slice(0, 10);
const yearOf = (day: number): number => Number(keyOf(day).slice(0, 4));
const daysIn = ({ y, m }: Month): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** today in India */
export function todayOf(now: Date): number {
  const [y = 1970, m = 1, d = 1] = india(now).dateKey.split('-').map(Number);
  return dayNumber(y, m, d);
}

/** The months a last period can have begun in, newest first (ten or eleven of them). */
export function monthsBack(today: number): Month[] {
  const [y = 1970, m = 1] = keyOf(today).split('-').map(Number);
  const out: Month[] = [];
  for (let i = 0; ; i++) {
    const months = y * 12 + (m - 1) - i;
    const month = { y: Math.floor(months / 12), m: (months % 12) + 1 };
    if (!daysOf(month, today).length) return out;
    out.push(month);
  }
}

/** The days of a month that exist, have come, and are not too long ago. */
export function daysOf(month: Month, today: number): number[] {
  return Array.from({ length: daysIn(month) }, (_, i) => i + 1).filter((d) => {
    const n = today - dayNumber(month.y, month.m, d);
    return n >= 0 && n <= PREGNANCY.last;
  });
}

export interface Place {
  state: 'early' | 'weeks' | 'late';
  weeks: number;
  days: number;
  /** the stop she is in, and the one after it (their places in STOPS); null where there is none */
  now: number | null;
  next: number | null;
  /** the first visit's weeks are over */
  unseen: boolean;
}
/** Where a pregnancy stands, n days after the first day of the last period. */
export function placeOf(n: number): Place {
  const state = n < PREGNANCY.early ? 'early' : n >= PREGNANCY.late ? 'late' : 'weeks';
  const inside = STOPS.findIndex((s) => n >= s.from * 7 && n <= s.to * 7 + 6);
  const after = STOPS.findIndex((s) => n < s.from * 7);
  return {
    state,
    weeks: Math.floor(n / 7),
    days: n % 7,
    now: state === 'weeks' && inside >= 0 ? inside : null,
    next: state !== 'late' && after >= 0 ? after : null,
    unseen: state === 'weeks' && n >= PREGNANCY.unseen,
  };
}

/** "October". Without its year: the list reaches back ten months, so no month stands in it twice. */
export const monthText = ({ y, m }: Month, lang: Lang): string => formatDayMonth(keyOf(dayNumber(y, m, 1)), lang).replace(/^\d+ /, '');

/** A stop's first and last day, for a period that began on `start`. */
export const stopDays = (start: number, stop: number): [number, number] => [start + STOPS[stop]!.from * 7, start + STOPS[stop]!.to * 7 + 6];

/** "24 July 2027"; this year's dates go without the year. */
export function dayText(day: number, today: number, lang: Lang): string {
  const year = yearOf(day);
  return `${formatDayMonth(keyOf(day), lang)}${year === yearOf(today) ? '' : ` ${year}`}`;
}

/** Both ends of a stretch of days, each said as short as it can be: "12" and "25 January", "28 January" and "10 February",
    "28 December" and "10 January 2027". */
export function rangeText(from: number, to: number, today: number, lang: Lang): { from: string; to: string } {
  const a = keyOf(from), b = keyOf(to);
  if (a.slice(0, 7) === b.slice(0, 7)) return { from: String(Number(a.slice(8))), to: dayText(to, today, lang) };
  return { from: yearOf(from) === yearOf(to) || yearOf(from) === yearOf(today) ? formatDayMonth(a, lang) : dayText(from, today, lang), to: dayText(to, today, lang) };
}
