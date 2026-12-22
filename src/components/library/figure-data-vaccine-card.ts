/* figure-data-vaccine-card.ts — what each cell of the vaccine card means (chunk 13 plan §5.3), in one place, so that a doctor can
   check it against the words beside it. The words are the article's (figure.flu.age …), from the "Unified Consensus on Adult
   Immunization 2026"; the codes only decide how a cell is stamped:
     'yes' an inked seal · 'ask' a pale seal: it depends · 'no' plain words, no seal. */
export type Code = 'yes' | 'ask' | 'no';
export const GROUPS = ['age', 'diabetes', 'heart', 'pregnancy'] as const;
export type Group = (typeof GROUPS)[number];

/** Every cell that is not a plain yes. */
const NOT_YES: Record<string, Partial<Record<Group, Code>>> = {
  pneumonia: { pregnancy: 'ask' },
  shingles: { diabetes: 'ask', heart: 'ask', pregnancy: 'no' },
  hepatitisB: { pregnancy: 'ask' },
  typhoid: { pregnancy: 'no' },
  hpv: { diabetes: 'ask', heart: 'ask', pregnancy: 'no' },
};
export const VACCINES = ['flu', 'pneumonia', 'tetanus', 'shingles', 'hepatitisB', 'typhoid', 'hpv'] as const;
export const codeOf = (vaccine: string, group: Group): Code => NOT_YES[vaccine]?.[group] ?? 'yes';
