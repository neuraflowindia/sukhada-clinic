/* number-bands.ts — the limits of the condition page's two charts (chunk 08 plan §4.4, D-083): the one place they are
   written. The chart prints them, and the same numbers decide which row a typed reading belongs to.
   For adults who are not pregnant (pregnancy has its own rows: data/women-bands.ts). Sources: 0006-qa/2026-12-22-chunk-08/sources.md (ICMR's treatment workflows first).
   A range is [from, below]: from this number up to, but not including, that one; null = no limit on that side.
   Changing a limit is a medical decision: the doctor's, never the website's. */

export type Range = readonly [from: number | null, below: number | null];

export const SUGAR_KINDS = ['fasting', 'after', 'hba1c'] as const;
export type SugarKind = (typeof SUGAR_KINDS)[number];
export const SUGAR_BANDS = ['low', 'inRange', 'borderline', 'diabetes', 'veryHigh'] as const;
export type SugarBand = (typeof SUGAR_BANDS)[number];

/** mg/dL for the two blood sugars, % for HbA1c (which has no low and no very high row) */
export const SUGAR: Record<SugarBand, Partial<Record<SugarKind, Range>>> = {
  low: { fasting: [null, 70], after: [null, 70] },
  inRange: { fasting: [70, 100], after: [70, 140], hba1c: [null, 5.7] },
  borderline: { fasting: [100, 126], after: [140, 200], hba1c: [5.7, 6.5] },
  diabetes: { fasting: [126, 250], after: [200, 300], hba1c: [6.5, null] },
  veryHigh: { fasting: [250, null], after: [300, null] },
};

export const BP_BANDS = ['low', 'inRange', 'raised', 'high', 'veryHigh'] as const;
export type BpBand = (typeof BP_BANDS)[number];
export interface BpRow {
  upper: Range;
  /** how the two numbers go together; null: the upper number alone decides */
  join: 'and' | 'or' | null;
  lower: Range | null;
}
/** mmHg */
export const BP: Record<BpBand, BpRow> = {
  low: { upper: [null, 90], join: null, lower: null },
  inRange: { upper: [null, 120], join: 'and', lower: [null, 80] },
  raised: { upper: [120, 140], join: 'or', lower: [80, 90] },
  high: { upper: [140, 180], join: 'or', lower: [90, 110] },
  veryHigh: { upper: [180, null], join: 'or', lower: [110, null] },
};

/** mmHg, on a monitor at home. The body is calmer there, so the line is lower: 135/85 already counts as high (Indian guidelines
    on hypertension, and the RSSDI's guideline of 2022, both read; sources: 0006-qa/2026-12-27-second-round/notes/conditions.md). */
export const BP_HOME: Record<BpBand, BpRow> = {
  ...BP,
  raised: { upper: [120, 135], join: 'or', lower: [80, 85] },
  high: { upper: [135, 180], join: 'or', lower: [85, 110] },
};
/** where a reading was taken: each place has its own column on the chart */
export const BP_PLACES = ['home', 'clinic'] as const;
export type BpPlace = (typeof BP_PLACES)[number];

/** mIU/L (the same number as µIU/mL), adults who are not pregnant: printed on the page as "about"; the laboratory's own range,
    beside the number on the report, always comes first. */
export const TSH = { from: 0.4, to: 4 } as const;

/** Readings outside these cannot be right (a slip of the finger, another unit): they are not judged. */
export const POSSIBLE = {
  fasting: [20, 900],
  after: [20, 900],
  hba1c: [3, 20],
  upper: [50, 280],
  lower: [25, 180],
} as const satisfies Record<SugarKind | 'upper' | 'lower', readonly [number, number]>;

const within = (n: number, [from, below]: Range): boolean => (from === null || n >= from) && (below === null || n < below);
export const possible = (what: keyof typeof POSSIBLE, n: number): boolean => Number.isFinite(n) && n >= POSSIBLE[what][0] && n <= POSSIBLE[what][1];

/** The row a sugar reading belongs to; null when the number cannot be right. */
export function sugarBand(kind: SugarKind, n: number): SugarBand | null {
  if (!possible(kind, n)) return null;
  return SUGAR_BANDS.find((b) => { const r = SUGAR[b][kind]; return !!r && within(n, r); }) ?? null;
}

/** What a number says whichever blood test it was; it is answered before the test is known. "Very high" from 300 (both sugars
    say so), "low" under 70. A HbA1c is neither: it is printed in %, and no body reaches 20. A small number may still be one, so
    up to 20 nothing is said. */
export function sugarAnyway(n: number): 'low' | 'veryHigh' | null {
  if (possible('hba1c', n) || !possible('fasting', n)) return null;
  const band = sugarBand('fasting', n);
  return (band === 'low' || band === 'veryHigh') && band === sugarBand('after', n) ? band : null;
}

/** a BP chart's rows: every one, or only those its readers need (pregnancy has three) */
export type BpLimits = Partial<Record<BpBand, BpRow>> & { inRange: BpRow };

/** The row a BP reading belongs to and the number that decides it: the worse of the two. Null when it cannot be right. */
export function bpBand(upper: number, lower: number, limits: BpLimits = BP): { band: BpBand; by: 'upper' | 'lower' } | null {
  if (!possible('upper', upper) || !possible('lower', lower) || upper <= lower) return null;
  const high: BpBand[] = ['veryHigh', 'high', 'raised'];
  for (const band of high) {
    const r = limits[band];
    if (!r) continue;
    if (within(upper, r.upper)) return { band, by: 'upper' };
    if (r.lower && within(lower, r.lower)) return { band, by: 'lower' };
  }
  return limits.low && within(upper, limits.low.upper) ? { band: 'low', by: 'upper' } : { band: 'inRange', by: 'upper' };
}

/** The same answer at home and at a clinic, or null where the place decides (133/83 is "a little high" at both, 137/82 is not). */
export function bpAnyway(upper: number, lower: number): ReturnType<typeof bpBand> {
  const home = bpBand(upper, lower, BP_HOME), clinic = bpBand(upper, lower, BP);
  return home && home.band === clinic?.band ? clinic : null;
}

/** How far into its range a number lies, 0 to 1 (an open end is closed by what is possible). */
export function depth(n: number, [from, below]: Range, [least, most]: readonly [number, number]): number {
  const a = from ?? least, b = below ?? most;
  return Math.min(1, Math.max(0, (n - a) / (b - a)));
}
