/* The body band's labels, as home/HeroBody.astro places them on the figure: every anchor comes from the picture's own two files. */
import meta from '../../../src/assets/body/body-meta.json';
import organMap from '../../../src/assets/body/body-organs.json';
import type { LabelSpec } from '../../../src/components/art/body-figure';

export type Role = 'physician' | 'gynaecologist';
export interface Label { key: string; role: Role; name: string; organs: string[]; ax: number; ay: number }
export interface Chip { key: string; role: Role; name: string; organs: string[]; show: string[] }
export const organs = organMap.organs;
const rect = (name: string) => organs.find((o) => o.name === name)!.rect;
const labels = meta.labels as Record<string, { centre: { x: number; y: number }; left: { x: number; y: number }; right: { x: number; y: number } }>;
const inside = (name: string, rx: number, ry: number) => { const r = rect(name); return { ax: r.x + r.w * rx, ay: r.y + r.h * ry }; };
const edge = (name: string, side: 'left' | 'right') => ({ ax: labels[name]![side].x, ay: labels[name]![side].y });

export const LABELS: Label[] = [
  { key: 'thyroid', role: 'physician', name: 'Thyroid', organs: ['thyroid'], ...edge('thyroid', 'left') },
  { key: 'lungs', role: 'physician', name: 'Cough and breathing', organs: ['lung-l', 'lung-r'], ax: rect('lung-l').x + rect('lung-l').w * 0.25, ay: labels.heart!.left.y + 0.045 },
  { key: 'heart', role: 'physician', name: 'BP and heart', organs: ['heart'], ...edge('heart', 'left') },
  { key: 'stomach', role: 'physician', name: 'Acidity and stomach', organs: ['stomach'], ...edge('stomach', 'left') },
  { key: 'sugar', role: 'physician', name: 'Sugar (diabetes)', organs: ['pancreas'], ...edge('pancreas', 'left') },
  { key: 'kidneys', role: 'physician', name: 'Kidney and urine problems', organs: ['kidney-l', 'kidney-r'], ...edge('kidney-l', 'left') },
  { key: 'periods', role: 'gynaecologist', name: 'Periods', organs: ['womb'], ...inside('womb', 0.549, 0.681) },
  { key: 'pregnancy', role: 'gynaecologist', name: 'Pregnancy', organs: ['womb'], ...inside('womb', 0.584, 0.135) },
  { key: 'pcos', role: 'gynaecologist', name: 'PCOS', organs: ['ovary-l', 'ovary-r'], ...edge('ovary-r', 'right') },
  { key: 'tryingForBaby', role: 'gynaecologist', name: 'Trying for a baby', organs: ['womb', 'ovary-l', 'ovary-r'], ...inside('womb', 0.776, 0.144) },
];
export const CHIPS: Chip[] = [
  { key: 'fever', role: 'physician', name: 'Fever', organs: [], show: [] },
  { key: 'tiredness', role: 'physician', name: 'Tiredness', organs: [], show: [] },
  { key: 'olderParent', role: 'physician', name: 'An older parent’s check-up', organs: [], show: [] },
  { key: 'menopause', role: 'gynaecologist', name: 'Menopause', organs: [], show: ['ovary-l', 'ovary-r'] },
  { key: 'discharge', role: 'gynaecologist', name: 'White discharge', organs: [], show: ['womb'] },
  { key: 'familyPlanning', role: 'gynaecologist', name: 'Family planning', organs: [], show: [] },
];
export const of = <T extends { role: Role }>(list: T[], role: Role): T[] => list.filter((x) => x.role === role);
export const specs = (role: Role): LabelSpec[] => of(LABELS, role).map(({ key, ax, ay }) => ({ key, ax, ay }));
/** Where the card's pointer starts: the organ's edge at the card's side; the stomach's middle, as its edge is hidden. */
export const pointerAt = (key: string, lit: string[]): { x: number; y: number } | null => (lit[0] ? labels[lit[0]]![key === 'stomach' ? 'centre' : 'left'] : null);
/** Which problem an organ opens. */
export const OPENS: Record<string, string> = { thyroid: 'physician.thyroid', lung: 'physician.lungs', heart: 'physician.heart', stomach: 'physician.stomach', pancreas: 'physician.sugar', kidney: 'physician.kidneys', womb: 'gynaecologist.periods', ovary: 'gynaecologist.pcos' };
export const family = (organ: string): string => organ.replace(/-(l|r)$/, '');
export const arm = meta.content.x;
