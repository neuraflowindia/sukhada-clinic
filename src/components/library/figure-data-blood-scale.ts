/* figure-data-blood-scale.ts — the limits of the haemoglobin scale in the iron article, in g/dL, in one place, so that a doctor
   can check them. Women who are not pregnant: WHO 2024 (12 and more; 11 to 11.9; 8 to 10.9; below 8). In pregnancy 11 and more
   is fine; the middle three months (10.5) stand in the sentence under the scale. Below 8 is "the same day" for everybody, as
   in the article's own "Come to the clinic". `from` is the first number of a row; highest first. The words: the article's
   `sections.test.hb`. */
export const BLOOD_RANGE = { min: 6, max: 15, step: 0.1, start: 11.4 } as const;
export const BLOOD_ROWS = [
  { id: 'normal', from: 12, tone: 'ok' },
  { id: 'little', from: 11, tone: 'near' },
  { id: 'low', from: 8, tone: 'high' },
  { id: 'veryLow', from: 6, tone: 'low' },
] as const;
export const BLOOD_ROWS_PREGNANT = [
  { id: 'fine', from: 11, tone: 'ok' },
  { id: 'low', from: 8, tone: 'high' },
  { id: 'veryLow', from: 6, tone: 'low' },
] as const;
