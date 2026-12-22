import { beforeAll, expect, test } from 'vitest';
import { device, pass, stopClock } from '../figures/helpers';
import { clamp, ease, lerp, smooth, tween } from '../../../src/scripts/ease';

beforeAll(() => device());

test.each(Object.entries(ease))('%s starts at rest, ends in place and never turns back', (_name, curve) => {
  expect(curve(0)).toBeCloseTo(0);
  expect(curve(1)).toBe(1);
  const way = Array.from({ length: 21 }, (_, i) => curve(i / 20));
  expect(way).toEqual([...way].sort((a, b) => a - b));
});

test('numbers are kept inside their limits, and a soft step has soft ends', () => {
  expect([clamp(-3, 0, 5), clamp(3, 0, 5), clamp(9, 0, 5)]).toEqual([0, 3, 5]);
  expect(lerp(10, 20, 0.25)).toBe(12.5);
  expect([smooth(10, 20, 5), smooth(10, 20, 15), smooth(10, 20, 30)]).toEqual([0, 0.5, 1]);
  expect(smooth(0, 1, 0.1)).toBeLessThan(0.1);
});

test('a change takes the time it was given and ends exactly at its end', async () => {
  stopClock();
  const seen: number[] = [];
  let over = false;
  void tween(400, (p) => seen.push(p), (x) => x).then(() => { over = true; });
  await pass(200);
  expect(over).toBe(false);
  expect(seen.at(-1)).toBeGreaterThan(0.4);
  expect(seen.at(-1)).toBeLessThan(0.6);
  await pass(250);
  expect(over).toBe(true);
  expect(seen.at(-1)).toBe(1);
});

test('with less motion, or no time at all, the end is there at once', async () => {
  const seen: number[] = [];
  await tween(0, (p) => seen.push(p));
  await device({ reduce: true });
  await tween(400, (p) => seen.push(p));
  expect(seen).toEqual([1, 1]);
  await device();
});
