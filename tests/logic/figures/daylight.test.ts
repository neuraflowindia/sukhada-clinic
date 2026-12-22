import { describe, expect, test } from 'vitest';
import { daylight } from '../../../src/components/home/daylight';

/** The light over the clinic at an India time. */
const at = (local: string): Record<string, number> =>
  Object.fromEntries(daylight(new Date(`${local}:00+05:30`)).split(';').map((line) => { const [k, v] = line.split(':'); return [k!.replace('--sun-', ''), Number(v)]; }));

test('at night there is only the moon', () => {
  for (const night of ['2026-12-22T23:30', '2026-12-22T03:00', '2026-06-21T22:00']) expect(at(night)).toMatchObject({ warm: 0, clear: 0, moon: 1 });
});
test('at noon the light is clear and stands upright; low sun is warm', () => {
  const noon = at('2026-06-21T12:06'), early = at('2026-06-21T06:00');
  expect(noon).toMatchObject({ clear: 1, warm: 0, moon: 0 });
  expect(noon.tilt).toBeCloseTo(0, 1);
  expect(early.warm).toBeGreaterThan(early.clear!);
});
test('it walks from the morning side to the evening side and never into the heading’s corner', () => {
  const day = Array.from({ length: 11 }, (_, i) => at(`2026-03-21T${String(7 + i).padStart(2, '0')}:00`));
  const x = day.map((d) => d.x!), tilt = day.map((d) => d.tilt!);
  expect(x).toEqual([...x].sort((a, b) => a - b));
  expect(tilt).toEqual([...tilt].sort((a, b) => b - a));
  expect(x[0]).toBeGreaterThanOrEqual(0.34);
});
describe('the evening session', () => {
  test('is moonlit in December and still in daylight in June', () => {
    expect(at('2026-12-22T18:30').moon).toBe(1);
    expect(at('2026-06-21T18:30').moon).toBe(0);
  });
});
test('every value stays in its range, every hour of the year', () => {
  for (let m = 1; m <= 12; m++) for (let h = 0; h < 24; h++) {
    const d = at(`2026-${String(m).padStart(2, '0')}-15T${String(h).padStart(2, '0')}:20`);
    for (const k of ['x', 'warm', 'clear', 'moon']) { expect(d[k]).toBeGreaterThanOrEqual(0); expect(d[k]).toBeLessThanOrEqual(1); }
    expect(d.warm! + d.clear! + d.moon!).toBeCloseTo(1, 1);
  }
});
