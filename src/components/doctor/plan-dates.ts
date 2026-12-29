/* plan-dates.ts — the dates on the sheet a patient takes home from Dr. Sanjay (PlanSheet.astro), counted in India's days: the
   day he wrote it (today, or his last working day while he is away), the three days before it, whose readings stand on it,
   and the day to come back, two weeks on. Both are days on which he sits: no Sunday, no closed holiday, no leave. */
import { formatDayMonth, india, sessionsOn, weekdayShort, type ClockDoctor } from '../../lib/clock.ts';
import type { Holiday, Lang } from '../../lib/types.ts';

const DAY_MS = 86_400_000;
const WEEKS = 2, MOST = 60;

export interface PlanDates {
  /** the days of the three readings, oldest first: "Thu", "Fri", "Sat" */
  readings: string[];
  /** the day it was written: "26 December" */
  written: string;
  /** the day to come back: "Mon 11 January" */
  back: string;
}

export function planDates(now: Date, doctor: ClockDoctor, holidays: Holiday[], lang: Lang): PlanDates {
  const noon = new Date(`${india(now).dateKey}T12:00:00Z`).getTime();
  const on = (days: number) => {
    const d = new Date(noon + days * DAY_MS);
    return { key: d.toISOString().slice(0, 10), dow: d.getUTCDay() };
  };
  const sits = (days: number) => sessionsOn(doctor, on(days).key, on(days).dow, holidays).length > 0;
  /** the nearest day on which he sits, from `days`, walking by `step`; a leave of months ends the search */
  const nearest = (days: number, step: 1 | -1) => {
    for (let n = days; Math.abs(n - days) < MOST; n += step) if (sits(n)) return n;
    return days;
  };
  const day = nearest(0, -1);
  const back = on(nearest(day + WEEKS * 7, 1));
  return {
    readings: [-3, -2, -1].map((n) => weekdayShort(on(day + n).dow, lang)),
    written: formatDayMonth(on(day).key, lang),
    back: `${weekdayShort(back.dow, lang)}${lang === 'hi' ? ',' : ''} ${formatDayMonth(back.key, lang)}`,
  };
}
