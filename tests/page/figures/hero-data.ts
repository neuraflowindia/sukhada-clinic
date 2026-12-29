/* The body band's labels, as home/HeroBody.astro places them on the figure: at the points of home/organ-points.ts. */
import meta from '../../../src/assets/body/body-meta.json';
import organMap from '../../../src/assets/body/body-organs.json';
import { organPoint } from '../../../src/components/home/organ-points';
import type { LabelSpec } from '../../../src/components/art/body-figure';

export type Role = 'physician' | 'gynaecologist';
export interface Label { key: string; role: Role; name: string; organs: string[]; ax: number; ay: number }
export interface Chip { key: string; role: Role; name: string; organs: string[]; show: string[] }
export const organs = organMap.organs;
const at = (key: string) => { const p = organPoint(key)!; return { ax: p.x, ay: p.y }; };

export const LABELS: Label[] = [
  { key: 'sugar', role: 'physician', name: 'Sugar (diabetes)', organs: ['pancreas'], ...at('sugar') },
  { key: 'thyroid', role: 'physician', name: 'Thyroid', organs: ['thyroid'], ...at('thyroid') },
  { key: 'lungs', role: 'physician', name: 'Cough and breathing', organs: ['lung-l', 'lung-r'], ...at('lungs') },
  { key: 'heart', role: 'physician', name: 'BP and heart', organs: ['heart'], ...at('heart') },
  { key: 'stomach', role: 'physician', name: 'Acidity and stomach', organs: ['stomach'], ...at('stomach') },
  { key: 'kidneys', role: 'physician', name: 'Kidney and urine problems', organs: ['kidney-l', 'kidney-r'], ...at('kidneys') },
  { key: 'periods', role: 'gynaecologist', name: 'Periods', organs: ['womb'], ...at('periods') },
  { key: 'pregnancy', role: 'gynaecologist', name: 'Pregnancy', organs: ['womb'], ...at('pregnancy') },
  { key: 'pcos', role: 'gynaecologist', name: 'PCOS', organs: ['ovary-l', 'ovary-r'], ...at('pcos') },
  { key: 'tryingForBaby', role: 'gynaecologist', name: 'Trying for a baby', organs: ['womb', 'ovary-l', 'ovary-r'], ...at('tryingForBaby') },
];
export const CHIPS: Chip[] = [
  { key: 'fever', role: 'physician', name: 'Fever', organs: [], show: [] },
  { key: 'tiredness', role: 'physician', name: 'Tiredness', organs: [], show: [] },
  { key: 'olderParent', role: 'physician', name: 'Check-up after 60', organs: [], show: [] },
  { key: 'menopause', role: 'gynaecologist', name: 'Menopause', organs: [], show: ['ovary-l', 'ovary-r'] },
  { key: 'discharge', role: 'gynaecologist', name: 'White discharge', organs: [], show: ['womb'] },
  { key: 'familyPlanning', role: 'gynaecologist', name: 'Family planning', organs: [], show: [] },
];
export const of = <T extends { role: Role }>(list: T[], role: Role): T[] => list.filter((x) => x.role === role);
export const specs = (role: Role): LabelSpec[] => of(LABELS, role).map(({ key, ax, ay }) => ({ key, ax, ay }));
/** Where the card's pointer starts: the label's own point; for a chip, the middle of the organ its card lights. */
export const pointerAt = (key: string, lit: string[]): { x: number; y: number } | null => organPoint(key) ?? organs.find((o) => o.name === lit[0])?.centre ?? null;
/** Which problem an organ opens. */
export const OPENS: Record<string, string> = { thyroid: 'physician.thyroid', lung: 'physician.lungs', heart: 'physician.heart', stomach: 'physician.stomach', pancreas: 'physician.sugar', kidney: 'physician.kidneys', womb: 'gynaecologist.periods', ovary: 'gynaecologist.pcos' };
export const family = (organ: string): string => organ.replace(/-(l|r)$/, '');
export const arm = meta.content.x;
