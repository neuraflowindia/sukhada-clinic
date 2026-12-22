/* The labels beside the body: they must stay readable and point at their organs, whatever the window's height. */
import { describe, expect, test } from 'vitest';
import { layoutBand, layoutSide, placeSide, type LabelSpec, type Placed } from '../../../src/components/art/body-figure';
import { CHIPS, of, specs } from '../../page/figures/hero-data';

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
const both = [{ side: 'a' as const, specs: specs('physician'), more: of(CHIPS, 'physician').length }, { side: 'm' as const, specs: specs('gynaecologist'), more: of(CHIPS, 'gynaecologist').length }];

describe.each([520, 560, 640, 720, 800, 960])('a figure %i px high', (H) => {
  const [arjun, meera] = layoutBand(both, H) as [ReturnType<typeof layoutBand>[number], ReturnType<typeof layoutBand>[number]];
  test('every label has its place, a finger’s width from the next', () => {
    expect([arjun, meera].map((g) => g.placed.map((p) => p.key))).toEqual([specs('physician'), specs('gynaecologist')].map((l) => l.map((s) => s.key)));
    for (const g of [arjun, meera]) for (const [a, b] of pairs(g.placed)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(51.8);
  });
  test('no two pointers cross and none is steeper than 30°', () => {
    for (const g of [arjun, meera]) {
      for (const [a, b] of pairs(g.placed)) expect(cross(a, b), `${a.key} and ${b.key}`).toBe(false);
      for (const p of g.placed) expect(steep(p), p.key).toBeLessThanOrEqual(30.1);
    }
  });
  test('Dr. Arjun stands left, Dr. Meera right, their names at one height above everything of theirs', () => {
    expect(arjun.hy).toBe(meera.hy);
    for (const p of arjun.placed) expect(p.x).toBeLessThan(p.ax);
    for (const p of meera.placed) expect(p.x).toBeGreaterThan(p.ax);
    for (const g of [arjun, meera]) for (const p of g.placed) expect(p.y - 22).toBeGreaterThanOrEqual(g.hy);
  });
  test('the other problems never lie over the labels', () => {
    expect(arjun.my).toBeGreaterThanOrEqual(Math.max(...arjun.placed.map((p) => p.y + 22)));
    expect(meera.my + 3 * 52 - 8).toBeLessThanOrEqual(Math.min(...meera.placed.map((p) => p.y - 22)));
  });
});

test('with one doctor hidden the other keeps a full side', () => {
  const [only] = layoutBand([both[1]!], 800);
  expect(only!.placed).toHaveLength(4);
  expect(only!.hy).toBeLessThan(only!.placed[0]!.y);
});

test('a side without labels keeps its heading and its other problems', () => {
  const [a, m] = layoutBand([{ side: 'a', specs: [], more: 2 }, { side: 'm', specs: [], more: 0 }], 800);
  expect(a).toMatchObject({ placed: [], my: a!.hy + 12 });
  expect(m!.hy).toBe(a!.hy);
});

test('two labels on one spot of an organ get two dots', () => {
  const [one, two] = placeSide([{ key: 'one', ax: 0.5, ay: 0.7 }, { key: 'two', ax: 0.5, ay: 0.7 }], 'm', 800);
  expect(two!.ay).toBeGreaterThan(one!.ay);
  expect(Math.abs(two!.y - one!.y)).toBeGreaterThanOrEqual(51.8);
});

test('a crowd of labels round one organ still keeps its distances and the 30°', () => {
  const crowd: LabelSpec[] = Array.from({ length: 9 }, (_, i) => ({ key: `l${i}`, ax: 0.45, ay: 0.5 + i * 0.002 }));
  for (const s of ['a', 'm'] as const) {
    const { placed } = layoutSide(crowd, s, 800, { lift: true });
    for (const [a, b] of pairs(placed)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(51.8);
    for (const p of placed) expect(steep(p)).toBeLessThanOrEqual(30.1);
  }
});
