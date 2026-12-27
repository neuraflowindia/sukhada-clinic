/* Every dot on the body stands well inside the organ its label names, on the organ itself and not on a vessel in front of
   it: held to the pictures' own pixels (first look of 27 December 2026: the stomach's dot sat on the large vein). */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import organMap from '../../../src/assets/body/body-organs.json';
import { ORGAN_POINTS, organPoint } from '../../../src/components/home/organ-points';

const W = 1024, H = 1536;                      // the layers' own size
const DOT = 9;                                 // the dot with its rim, at the figure's smallest size on a laptop, in the layers' px
const TUBE = 3.5;                              // the tube beside the womb is thinner than a dot: there the dot's middle lies on it
const layer = async (name: string) => sharp(fileURLToPath(new URL(`../../../src/assets/body/${name}.png`, import.meta.url))).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
let atlas: Awaited<ReturnType<typeof layer>>, vessels: Awaited<ReturnType<typeof layer>>[];
beforeAll(async () => { [atlas, ...vessels] = await Promise.all(['body-organs', 'body-arteries', 'body-veins'].map(layer)) as [typeof atlas, ...typeof vessels]; });

/** How solid an organ is at a point of the figure (0–255). */
const solid = (organ: string, x: number, y: number): number => {
  const o = organMap.organs.find((n) => n.name === organ)!;
  const u = Math.round(o.atlas.x + ((x - o.rect.x) / o.rect.w) * o.atlas.w), v = Math.round(o.atlas.y + ((y - o.rect.y) / o.rect.h) * o.atlas.h);
  return u < o.atlas.x || v < o.atlas.y || u >= o.atlas.x + o.atlas.w || v >= o.atlas.y + o.atlas.h ? 0 : atlas.data[v * atlas.info.width + u]!;
};
const round = (px: number) => Array.from({ length: 16 }, (_, i): [number, number] => [(px * Math.cos((i * Math.PI) / 8)) / W, (px * Math.sin((i * Math.PI) / 8)) / H]);

describe.each(Object.entries(ORGAN_POINTS))('%s', (key, { organ }) => {
  test(key === 'tryingForBaby' ? 'the middle of the dot lies on the tube' : `the whole dot lies on the ${organ}`, () => {
    const p = organPoint(key)!;
    for (const [dx, dy] of [[0, 0] as [number, number], ...round(key === 'tryingForBaby' ? TUBE : DOT)]) expect(solid(organ, p.x + dx, p.y + dy)).toBeGreaterThan(180);
  });
  test('no vessel runs under its middle', () => {
    const p = organPoint(key)!;
    for (const v of vessels) expect(v.data[Math.round(p.y * H) * v.info.width + Math.round(p.x * W)]).toBeLessThan(90);
  });
});

test('no two dots touch', () => {
  const all = Object.keys(ORGAN_POINTS).map((k) => organPoint(k)!);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.hypot((a.x - b.x) * W, (a.y - b.y) * H)).toBeGreaterThan(2 * DOT)));
});
test('a problem without an organ has no point', () => expect(organPoint('fever')).toBeNull());
