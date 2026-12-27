/* organ-points.ts — where each problem's pointer ends on the figure (HeroBody.astro): well inside the organ it names, clear
   of the vessels and the organs in front, leaning to its doctor's side. Fractions of the organ's own box in
   body-organs.json, so a new body picture needs no change here. The womb holds three: its body for Pregnancy, its lower
   part for Periods, the tube beside it for Trying for a baby.
   tests/logic/figures/organ-points.test.ts holds each point to the picture itself. */
import organMap from '../../assets/body/body-organs.json';

export const ORGAN_POINTS: Record<string, { organ: string; rx: number; ry: number }> = {
  thyroid: { organ: 'thyroid', rx: 0.3, ry: 0.52 },
  lungs: { organ: 'lung-l', rx: 0.42, ry: 0.72 },
  heart: { organ: 'heart', rx: 0.36, ry: 0.5 },
  stomach: { organ: 'stomach', rx: 0.58, ry: 0.64 },
  sugar: { organ: 'pancreas', rx: 0.18, ry: 0.47 },
  kidneys: { organ: 'kidney-l', rx: 0.44, ry: 0.36 },
  periods: { organ: 'womb', rx: 0.52, ry: 0.66 },
  pregnancy: { organ: 'womb', rx: 0.498, ry: 0.3 },
  pcos: { organ: 'ovary-r', rx: 0.5, ry: 0.36 },
  tryingForBaby: { organ: 'womb', rx: 0.78, ry: 0.17 },
};

/** The point as fractions of the figure, or none where the picture does not show the organ (or the problem has none). */
export function organPoint(problem: string): { x: number; y: number } | null {
  const p = ORGAN_POINTS[problem];
  const o = p && organMap.organs.find((x) => x.name === p.organ);
  return o ? { x: o.rect.x + o.rect.w * p.rx, y: o.rect.y + o.rect.h * p.ry } : null;
}
