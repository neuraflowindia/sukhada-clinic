// make-grain.mjs — the three paper-grain tiles in public/textures/ (weight rules 3 and 17: one small tile per theme,
// colour and strength baked in, no blend mode). Run from the site folder: node scripts/make-grain.mjs
// Each tile is 256 px made of 2×2 blocks of a 128 px noise field (fine noise with light 2×2 clumping) and is drawn at
// 128 CSS px (--grain-size), so the grain is one CSS pixel fine at every pixel ratio, as on the board. Peaks were set by
// measuring the pixel standard deviation on plain ground at 1440 against the board: day 2.75 (board 2.70), night 4.61
// (board 4.57); the deep field about 60% of its former strength. About 5 KB each.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/textures/', import.meta.url));
const N = 256, M = N / 2, Q = M / 2;
let seed = 11;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// (the first draws are kept so the field is the same one that was measured)
Array.from({ length: N * N }, rnd); Array.from({ length: (N / 2) * (N / 2) }, rnd);
const fine = Float64Array.from({ length: M * M }, rnd);
const clump = Float64Array.from({ length: Q * Q }, rnd);
const field = new Float64Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const yy = y >> 1, xx = x >> 1; field[y * N + x] = 0.7 * fine[yy * M + xx] + 0.3 * clump[(yy >> 1) * Q + (xx >> 1)]; }

async function make(rgb, peak, name) {
  const buf = Buffer.alloc(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    let a = Math.min(1, Math.max(0, (field[i] - 0.3) / 0.7)) ** 1.6;
    a = (Math.ceil(a * 5 - 1e-9) / 5) * peak;
    buf.set([rgb[0], rgb[1], rgb[2], Math.round(a * 255)], i * 4);
  }
  const info = await sharp(buf, { raw: { width: N, height: N, channels: 4 } }).webp({ lossless: true, effort: 6 }).toFile(out + name);
  console.log(name, info.size, 'bytes');
}
await make([20, 33, 43], 0.043, 'grain-day.webp');
await make([219, 230, 245], 0.086, 'grain-night.webp');
await make([219, 230, 245], 0.062, 'grain-deep.webp');
