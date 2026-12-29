/* The chart map: what is drawn must be the way to the real door, and fit its frame. */
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { parse } from 'yaml';
import { chartGeometry } from '../../../src/components/art/chart-map';

const read = (path: string): string => readFileSync(new URL(`../../../src/data/${path}`, import.meta.url), 'utf8');
const pin = (parse(read('practice.yaml')) as { clinic: { pin: { lat: number; lng: number } } }).clinic.pin;
const g = chartGeometry(pin)!;
const { card, wide } = g;
const points = (d: string) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const extract = JSON.parse(read('map/around-the-clinic.geojson')) as { features: { properties: { kind: string; class?: string; name?: string }; geometry: { coordinates: unknown } }[] };
const metresLng = 111_320 * Math.cos((pin.lat * Math.PI) / 180);
/** a place's metres from the pin, x east and y south */
const fromPin = ([lng, lat]: number[]): readonly [number, number] => [(lng! - pin.lng) * metresLng, (pin.lat - lat!) * 111_320];
const lines = (kind: string, cls?: string) => extract.features.filter((f) => f.properties.kind === kind && (!cls || f.properties.class === cls)).map((f) => (f.geometry.coordinates as number[][]).map(fromPin));
const near = ([x, y]: readonly [number, number], line: (readonly [number, number])[]): number => Math.min(...line.slice(1).map(([bx, by], i) => {
  const [ax, ay] = line[i]!, k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / Math.max(1e-6, (bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay));
}));

test('the map was made for the clinic’s own pin', () => {
  expect(g.stale).toBe(false);
});

test('the way runs from the crossing to the clinic, as long as it is on the ground', () => {
  const metres = lines('route')[0]!.reduce((sum, [x, y], i, all) => (i ? sum + Math.hypot(x - all[i - 1]![0], y - all[i - 1]![1]) : 0), 0);
  for (const view of [card, wide]) {
    const way = points(view.routeD), length = way.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - way[i]![0], y - way[i]![1]), 0);
    expect(way[0]![0] - view.cx).toBeCloseTo(view.start.dx, 0);
    expect(way[0]![1] - view.cy).toBeCloseTo(view.start.dy, 0);
    expect(way.at(-1)![0] - view.cx).toBeCloseTo(view.door.dx, 0);
    expect(way.at(-1)![1] - view.cy).toBeCloseTo(view.door.dy, 0);
    expect(length / metres).toBeCloseTo(1, 2);
  }
});

test('the clinic’s point lies on the street, a few steps from the pin itself', () => {
  const door = lines('route')[0]!.at(-1)!;
  expect(Math.hypot(...door)).toBeLessThan(12);
  expect(Math.min(...lines('road').map((r) => near(door, r)))).toBeLessThan(3);
});

test('the crossing and the metro station are the real ones the words name', () => {
  const name = (kind: string) => extract.features.filter((f) => f.properties.kind === kind).map((f) => f.properties.name);
  expect(name('landmark')).toEqual(['Munshi Pulia']);
  expect(name('metro')).toEqual([expect.stringMatching(/^Munshi\s?pulia$/i)]);
});

test('the whole way stands in the view, with room at its sides', () => {
  for (const view of [card, wide]) {
    for (const [x, y] of points(view.routeD)) {
      expect(Math.abs(x - view.cx)).toBeLessThan(view.W / 2);
      expect(Math.abs(y - view.cy)).toBeLessThan(view.H / 2);
    }
    expect(view.OW).toBeGreaterThan(view.W);               // a frame of another shape shows more streets, never an empty edge
    expect(view.OH).toBeGreaterThan(view.H);
  }
  expect(card.W / card.H).toBeCloseTo(4 / 3, 1);
});

test('the names stand on the sides the way leaves free, never both on one', () => {
  expect(['up', 'down']).toContain(card.startSide);
  expect(card.clinicSide).toBe(card.startSide === 'up' ? 'down' : 'up');
  for (const p of [card.startAt, card.doorAt]) for (const n of [p.x, p.y]) { expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(96); }
});

test('a nearly square frame, a tall one and a low one are all filled, and the whole way still stands in them', () => {
  for (const view of [card, wide]) for (const shape of [0.9, 1.04, 4 / 3, 1.6]) {          // width by height, of the pages' own frames
    const h = 1, w = shape, right = view.OW - view.cx, below = view.OH - view.cy;
    const scale = Math.max(Math.min(w / view.W, h / view.H), w / 2 / view.cx, w / 2 / right, h / 2 / view.cy, h / 2 / below);
    for (const end of [view.start, view.door]) expect(Math.abs(end.dx) * scale, `${shape}`).toBeLessThan((w / 2) * 0.93);
  }
});

test('the names keep the room that the way takes as it comes towards them', () => {
  const rise = (card.start.dy - card.door.dy) / Math.abs(card.start.dx - card.door.dx);
  expect(card.lean).toBeCloseTo(Math.max(0, card.clinicSide === 'down' ? rise : -rise), 2);
  expect(card.lean).toBeLessThanOrEqual(0.4);
});

test('the main road’s name lies past the clinic, where the road goes on, and can be read', () => {
  const side = Math.sign(wide.door.dx - wide.start.dx);
  expect((wide.road.dx - wide.door.dx) * side).toBeGreaterThan(60);
  expect(Math.abs(wide.road.dy - wide.door.dy)).toBeLessThan(40);
  expect(Math.abs(wide.road.deg)).toBeLessThan(15);
  expect(Math.min(...lines('road', 'major').map((r) => near([wide.road.dx - wide.door.dx + lines('route')[0]!.at(-1)![0], wide.road.dy - wide.door.dy + lines('route')[0]!.at(-1)![1]], r)))).toBeLessThan(2);
});

test('each kind of ground is one drawing', () => {
  for (const { layers } of [card, wide]) for (const d of Object.values(layers)) expect(d).toMatch(/^(M-?\d+ -?\d+|l-?\d+ -?\d+|z)*$/);
  for (const { layers } of [card, wide]) for (const d of [layers.blocks, layers.parks, layers.street, layers.major]) expect(d.length).toBeGreaterThan(200);
});

test('a moved pin is said aloud, and a place is worked out once only', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const moved = { lat: pin.lat + 0.001, lng: pin.lng };
  expect(chartGeometry(moved)!.stale).toBe(true);
  expect(chartGeometry(moved)).toBe(chartGeometry({ ...moved }));
  expect(warn).toHaveBeenCalledTimes(1);
  expect(chartGeometry(pin)).toBe(g);
});
