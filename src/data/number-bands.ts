/* number-bands.ts — the limits of the condition page's two charts: the one place they are
   written. The chart prints them, and the reader chooses the range a reading stands in; nothing is typed.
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
  /** how the two numbers go together; null: the upper number alone decides. Where the two stand in two rows, the row for the
      higher BP counts, and the tool says so. */
  join: 'and' | 'or' | null;
  lower: Range | null;
}
/** mmHg */
export const BP: Record<BpBand, BpRow> = {
  low: { upper: [null, 90], join: null, lower: null },
  inRange: { upper: [90, 120], join: 'and', lower: [null, 80] },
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

/** India's free line for TB (Ni-kshay Sampark): official, printed beside "test and medicine are free". */
export const TB_LINE = '1800 11 6666';

/** What the instrument beside the chart shows for a chosen row: one plain reading that stands in it, never the reader's own. */
export const SUGAR_SHOWN: Record<SugarKind, Partial<Record<SugarBand, number>>> = {
  fasting: { low: 58, inRange: 96, borderline: 112, diabetes: 168, veryHigh: 290 },
  after: { low: 62, inRange: 118, borderline: 164, diabetes: 236, veryHigh: 340 },
  hba1c: { inRange: 5.4, borderline: 6.1, diabetes: 7.8 },
};
/** upper and lower; each stands in its row at home, at a clinic and in pregnancy */
export const BP_SHOWN: Record<BpBand, readonly [upper: number, lower: number]> = {
  low: [86, 58], inRange: [118, 76], raised: [128, 82], high: [152, 96], veryHigh: [188, 114],
};

/** a BP chart's rows: every one, or only those its readers need (pregnancy has three) */
export type BpLimits = Partial<Record<BpBand, BpRow>> & { inRange: BpRow };
