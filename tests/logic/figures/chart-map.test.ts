/* The chart map: what is drawn must be the way to the real door, and fit its frame. */
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { parse } from 'yaml';
import { chartGeometry } from '../../../src/components/art/chart-map';

const read = (path: string): string => readFileSync(new URL(`../../../src/data/${path}`, import.meta.url), 'utf8');
const pin = (parse(read('practice.yaml')) as { clinic: { pin: { lat: number; lng: number } } }).clinic.pin;
const g = chartGeometry(pin)!;
const { camera, wide } = g;
const way = [...g.routeD.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const length = way.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - way[i]![0], y - way[i]![1]), 0);

test('the map was made for the clinic’s own pin', () => {
  expect(g.stale).toBe(false);
});

test('the way runs from the crossing to the door, as long as it is on the ground', () => {
  expect(way[0]![0]).toBeCloseTo(g.start[0], 0);
  expect(way[0]![1]).toBeCloseTo(g.start[1], 0);
  expect(way.at(-1)![0]).toBeCloseTo(g.door[0], 0);
  expect(way.at(-1)![1]).toBeCloseTo(g.door[1], 0);
  const metres = (JSON.parse(read('map/around-the-clinic.geojson')) as { features: { properties: { kind: string }; geometry: { coordinates: number[][] } }[] })
    .features.find((f) => f.properties.kind === 'route')!.geometry.coordinates
    .reduce((sum, [lng, lat], i, all) => (i ? sum + Math.hypot((lng! - all[i - 1]![0]!) * 99_300, (lat! - all[i - 1]![1]!) * 111_320) : 0), 0);
  expect(length / metres).toBeCloseTo(1, 1);
});

test('the whole way stands in the frame, with room at its sides', () => {
  for (const [x, y] of way) {
    expect(Math.abs(x - camera.cx)).toBeLessThan(camera.W / 2);
    expect(Math.abs(y - camera.cy)).toBeLessThan(camera.H / 2);
    expect(Math.abs(x - wide.cx)).toBeLessThan(wide.W / 2);
    expect(Math.abs(y - wide.cy)).toBeLessThan(wide.H / 2);
  }
  expect(camera.W / camera.H).toBeCloseTo(4 / 3, 1);
  expect(camera.OW).toBeGreaterThan(camera.W);             // a frame of another shape shows more streets, never an empty edge
  expect(camera.OH).toBeGreaterThan(camera.H);
});

test('the pin and the names stand at their points, on the side the way leaves free', () => {
  expect(g.doorFrom.dx).toBeCloseTo(g.door[0] - camera.cx, 0);
  expect(g.startFrom.dy).toBeCloseTo(g.start[1] - camera.cy, 0);
  expect(['up', 'down']).toContain(g.startSide);
  expect(['right', 'down', 'left']).toContain(g.clinicSide);
  for (const p of [g.startAt, g.doorAt]) for (const n of [p.x, p.y]) { expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(96); }
  expect(g.startDrop).toBeGreaterThanOrEqual(0);
});

test('the turn that is said aloud lies on the way, after the park and before the last steps', () => {
  expect(way.some(([x, y]) => Math.hypot(x - g.turn![0], y - g.turn![1]) < 1)).toBe(true);
  expect(Math.hypot(g.turn![0] - g.door[0], g.turn![1] - g.door[1])).toBeGreaterThan(40);
  expect(Math.hypot(wide.turn!.dx - wide.park!.dx, wide.turn!.dy - wide.park!.dy)).toBeLessThan(60);
  expect(Math.abs(wide.road!.deg)).toBeLessThan(45);       // a name on that road can be read
});

test('each kind of street is one drawing, and the river that is not there is not drawn', () => {
  for (const d of [g.layers.blocks, g.layers.parks, g.layers.lane, g.layers.street, g.layers.major]) expect(d).toMatch(/^M-?\d+ -?\d+(l-?\d+ -?\d+|M-?\d+ -?\d+|z)+$/);
  expect([g.layers.water, g.layers.river]).toEqual(['', '']);
});

test('a moved pin is said aloud, and a place is worked out once only', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const moved = { lat: pin.lat + 0.001, lng: pin.lng };
  expect(chartGeometry(moved)!.stale).toBe(true);
  expect(chartGeometry(moved)).toBe(chartGeometry({ ...moved }));
  expect(warn).toHaveBeenCalledTimes(1);
  expect(chartGeometry(pin)).toBe(g);
});
