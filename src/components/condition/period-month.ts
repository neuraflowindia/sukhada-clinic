/* period-month.ts — what each of the 42 days of DotMonth is, for a set of answers: used by the server for the month at
   rest and by period-check.ts for every change. The pictures of the answers are examples inside the answer's own range
   (data/women-bands.ts), so "less than 24 days" shows a next period after 21. */
export type Dot = 'day' | 'next' | 'then' | 'spot' | null;
export const DAYS = 42;

/** where the next period begins, by answer; null: not on the page */
const NEXT: Record<string, number | null> = { gapShort: 21, gapUsual: 28, gapLong: 40, gapNone: null };
const SPOTS = [10, 13, 17];

export const MONTH_AT_REST: readonly string[] = ['gapUsual', 'daysUsual', 'padUsual'];

/** the day the next period begins on, or null */
export const nextOf = (chosen: readonly string[]): number | null => {
  const gap = chosen.find((c) => c in NEXT);
  return gap ? NEXT[gap]! : NEXT.gapUsual!;
};
export function monthOf(chosen: readonly string[]): Dot[] {
  const next = nextOf(chosen), days = chosen.includes('daysLong') ? 9 : 5, spots = chosen.includes('daysBetween') ? SPOTS : [];
  return Array.from({ length: DAYS }, (_, i): Dot => {
    if (next !== null && i >= next) return i === next ? 'next' : i < next + days ? 'then' : null;
    return i < days ? 'day' : spots.includes(i) ? 'spot' : null;
  });
}
