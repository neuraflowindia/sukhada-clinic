// make-checkup-shadows.mjs — bakes the shadow of every thing of the check-up tray into one small sheet, so the browser never
// runs a blur filter and one request brings them all. Run from the website folder after a thing changes:
//   node scripts/make-checkup-shadows.mjs
// Reads  src/assets/checkup/<thing>.webp (transparent)
// Writes src/assets/checkup/shadows.webp: one cell per thing, in the order of THINGS below: one dark ink, the shadow in its alpha.
//        src/data/checkup-shadows.json: the sheet's grid and each thing's cell, read by components/checkups/Thing.astro.
// The light falls from the upper left. A thing that lies on the tray has a shadow of its own outline, close under it; a thing
// that stands has a dark line at its foot and a soft fall to the right, as long as it is tall.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'src/assets/checkup');
const W = 160;                                       // a thing's width while its shadow is worked out
const PAD = { left: 20, right: 70, top: 14, bottom: 42 }; // room around it: the light comes from the upper left
const CELL = [W + PAD.left + PAD.right, 196 + PAD.top + PAD.bottom];
const SHEET = 0.6;                                   // the sheet is made smaller: a shadow is soft, scaled up it loses nothing
const COLS = 5;

/** lies: how high it lies above the tray (1 = a cuff, 0.4 = a card). stands: where its foot is (share of its height) and how deep it is. */
const THINGS = {
  cuff: { lies: 1 }, ecg: { lies: 0.8 }, fork: { lies: 0.6 }, glasses: { lies: 0.45 }, pills: { lies: 0.8 }, tape: { lies: 0.8 },
  torch: { lies: 0.7 }, risk: { lies: 0.35 }, clock: { lies: 0.35 }, watch: { lies: 0.6 }, goldtube: { lies: 0.6 }, shoes: { lies: 1 }, tea: { lies: 0.8 }, meter: { lies: 0.8 }, cloth: { lies: 0.7 },
  tubes: { stands: 0.94, deep: 0.16 }, vials: { stands: 0.96, deep: 0.2 }, cup: { stands: 0.95, deep: 0.3 }, pot: { stands: 0.94, deep: 0.36 }, month: { stands: 0.98, deep: 0.14 }, case: { stands: 0.96, deep: 0.2 },
};

const at = (x, y) => y * CELL[0] + x;
async function blur(field, sigma) {
  const { data, info } = await sharp(Buffer.from(field.map((v) => Math.round(Math.min(1, v) * 255))), { raw: { width: CELL[0], height: CELL[1], channels: 1 } })
    .blur(Math.max(0.5, sigma)).raw().toBuffer({ resolveWithObject: true });
  return Float32Array.from({ length: CELL[0] * CELL[1] }, (_, i) => data[i * info.channels] / 255);
}
const empty = () => new Float32Array(CELL[0] * CELL[1]);

/** the thing's outline, moved by (dx, dy) */
function outline(alpha, h, dx, dy, weight = () => 1) {
  const f = empty();
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const X = Math.round(x + PAD.left + dx), Y = Math.round(y + PAD.top + dy);
    if (X >= 0 && Y >= 0 && X < CELL[0] && Y < CELL[1]) f[at(X, Y)] = (alpha[y * W + x] / 255) * weight(y / h);
  }
  return f;
}
/** what a standing thing throws on the tray: each of its rows, as deep as the thing is, moved to the right by its height */
function fall(alpha, h, foot, deep) {
  const f = empty();
  const footY = foot * h;
  for (let y = 0; y < footY; y++) {
    const z = footY - y;
    for (let x = 0; x < W; x++) {
      if (alpha[y * W + x] < 128) continue;
      let end = x;
      while (end + 1 < W && alpha[y * W + end + 1] >= 128) end++;
      const r = (end - x + 1) / 2, ry = Math.max(2, r * deep), cx = PAD.left + x + r + 0.34 * z, cy = PAD.top + footY - ry + 0.05 * z;
      const s = 1 - 0.55 * (z / footY);
      for (let Y = Math.floor(cy - ry); Y <= cy + ry; Y++) {
        const half = r * Math.sqrt(Math.max(0, 1 - ((Y - cy) / ry) ** 2));
        for (let X = Math.floor(cx - half); X <= cx + half; X++) if (X >= 0 && Y >= 0 && X < CELL[0] && Y < CELL[1]) f[at(X, Y)] = Math.max(f[at(X, Y)], s);
      }
      x = end;
    }
  }
  return f;
}

async function shadow(key, how) {
  const file = path.join(DIR, `${key}.webp`);
  const { width, height } = await sharp(file).metadata();
  const h = Math.round((height * W) / width);
  if (h > CELL[1] - PAD.top - PAD.bottom) throw new Error(`${key} is taller than its cell`);
  const alpha = await sharp(file).resize(W, h).extractChannel('alpha').raw().toBuffer();
  const layers = how.lies
    ? [[await blur(outline(alpha, h, 1, 2.4), 1.7), 0.62], [await blur(outline(alpha, h, 6 * how.lies, 8 * how.lies), 5.5), 0.42], [await blur(outline(alpha, h, 11 * how.lies, 13 * how.lies), 11), 0.2]]
    : [[await blur(outline(alpha, h, 0.6, 2.6, (y) => (y > how.stands - 0.14 ? 1 : 0)), 1.8), 0.72], [await blur(fall(alpha, h, how.stands, how.deep), 5), 0.5], [await blur(outline(alpha, h, 4, 6, (y) => (y > 0.55 ? 1 : 0)), 9), 0.24]];
  const out = empty();
  for (const [f, k] of layers) for (let i = 0; i < out.length; i++) out[i] = 1 - (1 - out[i]) * (1 - f[i] * k);
  return out;
}

const keys = Object.keys(THINGS);
const rows = Math.ceil(keys.length / COLS);
const [SW, SH] = [CELL[0] * COLS, CELL[1] * rows];
const INK = [46, 32, 30]; // a warm dark, like the tray's own shade
const sheet = Buffer.alloc(SW * SH * 4);
for (let i = 0; i < sheet.length; i += 4) sheet.set(INK, i);
for (const [i, key] of keys.entries()) {
  const f = await shadow(key, THINGS[key]);
  const ox = (i % COLS) * CELL[0], oy = Math.floor(i / COLS) * CELL[1];
  for (let y = 0; y < CELL[1]; y++) for (let x = 0; x < CELL[0]; x++) sheet[((oy + y) * SW + ox + x) * 4 + 3] = Math.round(f[at(x, y)] * 255);
}
const info = await sharp(sheet, { raw: { width: SW, height: SH, channels: 4 } }).resize(Math.round(SW * SHEET)).webp({ quality: 60, alphaQuality: 80, effort: 6 }).toFile(path.join(DIR, 'shadows.webp'));
await writeFile(path.join(root, 'src/data/checkup-shadows.json'), `${JSON.stringify({ thing: W, left: PAD.left, top: PAD.top, cell: CELL, cols: COLS, rows, order: keys })}\n`);
console.log(`shadows.webp: ${info.width}×${info.height}, ${(info.size / 1024).toFixed(1)} KB`);
