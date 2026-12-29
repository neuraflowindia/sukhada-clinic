/* The labels beside the body: they must stay readable and point at their organs, whatever the window's height. */
import { describe, expect, test } from 'vitest';
import { layoutBand, layoutSide, placeSide, type LabelSpec, type Placed } from '../../../src/components/art/body-figure';
import { specs } from '../../page/figures/hero-data';

type P = [number, number];
/** A pointer: from the organ's point to where it meets its chip. */
const ends = (p: Placed): [P, P] => [[p.ax, p.ay], [p.ax + p.len * Math.cos((p.ang * Math.PI) / 180), p.ay + p.len * Math.sin((p.ang * Math.PI) / 180)]];
const side = ([ax, ay]: P, [bx, by]: P, [cx, cy]: P): number => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
const cross = (one: Placed, two: Placed): boolean => {
  const [a, b] = ends(one), [c, d] = ends(two);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
};
const pairs = <T,>(list: T[]): [T, T][] => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));
const steep = (p: Placed): number => { const a = Math.abs(p.ang); return Math.min(a, 180 - a); };
const both = [{ side: 'a' as const, specs: specs('physician') }, { side: 'm' as const, specs: specs('gynaecologist') }];

describe.each([520, 560, 640, 720, 800, 960])('a figure %i px high', (H) => {
  const [sanjay, parul] = layoutBand(both, H) as [ReturnType<typeof layoutBand>[number], ReturnType<typeof layoutBand>[number]];
  test('every label has its place, a finger’s width from the next', () => {
    expect([sanjay, parul].map((g) => g.placed.map((p) => p.key))).toEqual([specs('physician'), specs('gynaecologist')].map((l) => l.map((s) => s.key)));
    for (const g of [sanjay, parul]) for (const [a, b] of pairs(g.placed)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(51.8);
  });
  test('no two pointers cross and none is steeper than 30°, or 35° where the labels are lifted', () => {
    for (const [g, limit] of [[sanjay, 30.1], [parul, 35.1]] as const) {
      for (const [a, b] of pairs(g.placed)) expect(cross(a, b), `${a.key} and ${b.key}`).toBe(false);
      for (const p of g.placed) expect(steep(p), p.key).toBeLessThanOrEqual(limit);
    }
  });
  test('Dr. Sanjay stands left, Dr. Parul right, each name straight above its own labels', () => {
    for (const g of [sanjay, parul]) expect(Math.min(...g.placed.map((p) => p.y - 22)) - g.hy).toBeCloseTo(12, 0);
    for (const p of sanjay.placed) expect(p.x).toBeLessThan(p.ax);
    for (const p of parul.placed) expect(p.x).toBeGreaterThan(p.ax);
    for (const g of [sanjay, parul]) for (const p of g.placed) expect(p.y - 22).toBeGreaterThanOrEqual(g.hy);
  });
  test('on both sides the problems with an organ come first and the others under them, two rows of them above the screen’s foot', () => {
    for (const g of [sanjay, parul]) expect(g.my).toBeGreaterThanOrEqual(Math.max(...g.placed.map((p) => p.y + 22)));
    /* the figure starts 220 px from the screen's top, and the screen is 200 px taller than the case (H / 0.93) */
    expect(220 + parul.my + 96).toBeLessThan(H / 0.93 + 200);
  });
});

test('with one doctor hidden the other keeps a full side', () => {
  const [only] = layoutBand([both[1]!], 800);
  expect(only!.placed).toHaveLength(4);
  expect(only!.hy).toBeLessThan(only!.placed[0]!.y);
});

test('a side without labels keeps its heading and its other problems', () => {
  const [a, m] = layoutBand([{ side: 'a', specs: [] }, { side: 'm', specs: [] }], 800);
  expect(a).toMatchObject({ placed: [], my: a!.hy + 12 });
  expect(m!.hy).toBe(a!.hy);
});

test('two labels on one spot of an organ get two dots', () => {
  const [one, two] = placeSide([{ key: 'one', ax: 0.5, ay: 0.7 }, { key: 'two', ax: 0.5, ay: 0.7 }], 'm', 800);
  expect(two!.ay).toBeGreaterThan(one!.ay);
  expect(Math.abs(two!.y - one!.y)).toBeGreaterThanOrEqual(51.8);
});

test('a crowd of labels round one organ still keeps its distances and its slopes', () => {
  const crowd: LabelSpec[] = Array.from({ length: 9 }, (_, i) => ({ key: `l${i}`, ax: 0.45, ay: 0.5 + i * 0.002 }));
  for (const s of ['a', 'm'] as const) {
    const { placed } = layoutSide(crowd, s, 800, { lift: true });
    for (const [a, b] of pairs(placed)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(51.8);
    for (const p of placed) expect(steep(p)).toBeLessThanOrEqual(35.1);
  }
});
