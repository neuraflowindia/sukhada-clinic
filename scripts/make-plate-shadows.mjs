// make-plate-shadows.mjs — bakes each plate's shadow on the chart into one small alpha image, so the browser never
// runs a blur filter (weight rules 2 and 10). Run from the project folder after a plate changes:
//   node scripts/make-plate-shadows.mjs
// Reads  src/assets/plates/<key>.png (the colour plates, transparent)
// Writes src/assets/plate-shadows/<key>.webp: black with the shadow in its alpha, padded by PAD of the plate's own
//        width and height on every side (the Plate component places it with inset: -PAD%).
// The shadow is the board's figure shadow, both parts falling down and to the right (x = 0.25 × y):
//   a crisp contact shadow (blur 1% of the width, 1.2% down) and a long soft fall (blur 5%, 6% down).
// Its colour and strength come from CSS (--plate-shadow-ink), so Day and Night share the file.
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const SRC = path.join(root, 'src/assets/plates');
const OUT = path.join(root, 'src/assets/plate-shadows');
const W = 320;          // the shadow is soft, so a small image scaled up loses nothing
export const PAD = 0.14; // of the plate's width (left/right) and height (top/bottom)

const layers = [
  { blur: 0.010, dy: 0.012, strength: 0.85 }, // contact
  { blur: 0.050, dy: 0.060, strength: 0.55 }, // fall
];

async function shadowFor(file) {
  const meta = await sharp(file).metadata();
  const H = Math.round((meta.height * W) / meta.width);
  const alpha = await sharp(file).ensureAlpha().resize(W, H).extractChannel('alpha').raw().toBuffer();
  const px = Math.round(W * PAD), py = Math.round(H * PAD);
  const CW = W + 2 * px, CH = H + 2 * py;
  const acc = new Float32Array(CW * CH);
  for (const L of layers) {
    const dy = Math.round(L.dy * H), dx = Math.round(0.25 * L.dy * H);
    const buf = await sharp(alpha, { raw: { width: W, height: H, channels: 1 } })
      .extend({ top: py + dy, bottom: py - dy, left: px + dx, right: px - dx, background: { r: 0, g: 0, b: 0, alpha: 1 } })
      .blur(Math.max(0.6, L.blur * W))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const ch = buf.info.channels;
    for (let i = 0; i < CW * CH; i++) {
      const a = (buf.data[i * ch] / 255) * L.strength;
      acc[i] = 1 - (1 - acc[i]) * (1 - a);
    }
  }
  const rgba = Buffer.alloc(CW * CH * 4);
  for (let i = 0; i < CW * CH; i++) rgba[i * 4 + 3] = Math.round(Math.min(1, acc[i]) * 255);
  return sharp(rgba, { raw: { width: CW, height: CH, channels: 4 } }).webp({ quality: 70, alphaQuality: 60, effort: 6 });
}

await mkdir(OUT, { recursive: true });
const files = (await readdir(SRC)).filter((f) => f.endsWith('.png'));
for (const f of files) {
  const key = f.replace(/\.png$/, '');
  const out = path.join(OUT, `${key}.webp`);
  const info = await (await shadowFor(path.join(SRC, f))).toFile(out);
  console.log(`${key}: ${info.width}×${info.height}, ${(info.size / 1024).toFixed(1)} KB`);
}
