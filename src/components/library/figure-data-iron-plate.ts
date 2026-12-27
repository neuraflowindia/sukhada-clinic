/* figure-data-iron-plate.ts — the rules of the iron board, in one place, so that a doctor can check them.
   The words are in the article (src/content/articles/iron-and-tiredness/) and in content/pages/figures. */

/** The foods that give iron, most first, and the beads printed beside each: one bead for one milligram in the amount named
    there (the milligrams in words are the article's own; a half bead is half a milligram). Two columns of four. */
export const GIVES: ReadonlyArray<{ id: string; mg: number }> = [
  { id: 'methi', mg: 5 },
  { id: 'palak', mg: 3 },
  { id: 'roti', mg: 3 },
  { id: 'liver', mg: 3 },
  { id: 'dal', mg: 2 },
  { id: 'til', mg: 1.5 },
  { id: 'egg', mg: 1 },
  { id: 'gud', mg: 0.5 },
];
/** A day's need, in milligrams, drawn as a row of beads, and how many of them the plate in the picture fills: palak or sarson 3,
    two rotis 3, rajma 2, til 1.5. The need: ICMR-NIN 2020, table 4 (a woman's recommended allowance: 29 mg). */
export const DAY = { need: 29, plate: 10 } as const;
export const HELPS = ['nimbu', 'amla', 'sprouts', 'kadhai'] as const;
export const BLOCKS = ['chai', 'calcium', 'antacid'] as const;

/** What comes of the reader's two choices: chai an hour away counts one, a nimbu counts one. In words, never a percentage. */
export const ANSWERS = ['low', 'more', 'most'] as const;
export const answerOf = (chaiLater: boolean, nimbu: boolean): (typeof ANSWERS)[number] => ANSWERS[Number(chaiLater) + Number(nimbu)]!;

/** The paper tags: where each one's middle lies, in per cent of the plate's picture. */
export const TAGS: ReadonlyArray<{ id: string; x: number; y: number; turn: number }> = [
  { id: 'til', x: 13, y: 12, turn: -5 },
  { id: 'rajma', x: 87, y: 14, turn: 4 },
  { id: 'saag', x: 12, y: 82, turn: 4 },
  { id: 'roti', x: 62, y: 95, turn: -3 },
];
