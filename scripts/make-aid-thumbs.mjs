// make-aid-thumbs.mjs — the small figures of the emergency page's list of signs (components/emergency/SignIndex.astro): of every
// large picture, the square that still says what is done when it is as small as a stamp. Run by hand after a picture changes:
//   node scripts/make-aid-thumbs.mjs
// Reads src/assets/aid and src/assets/reception; writes src/assets/aid-small/<name>.webp (kept in git), which
// make-images.mjs then serves like any other folder.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ASSETS = fileURLToPath(new URL('../src/assets/', import.meta.url));
const OUT = `${ASSETS}aid-small/`;
const SIDE = 192;
/** name: source picture, then the square cut from it: left, top, side (it may reach past the picture's edge: that stays clear) */
const CUTS = {
  side: ['aid/side.webp', 560, -190, 722],
  push: ['aid/push.webp', 400, -70, 770],
  blows: ['aid/blows.webp', -10, -14, 880],
  'stroke-face': ['aid/stroke-face.webp', -40, 96, 680],
  chest: ['aid/chest.webp', 26, 70, 640],
  breath: ['aid/breath.webp', -40, -20, 740],
  swollen: ['aid/swollen.webp', 130, 100, 620],
  fit: ['aid/fit.webp', 500, -120, 680],
  sip: ['aid/sip.webp', 60, 0, 700],
  meter: ['aid/meter.webp', -12, 190, 630],
  thermometer: ['aid/thermometer.webp', 520, -150, 770],
  heat: ['aid/heat.webp', 470, -20, 776],
  left: ['aid/left.webp', 520, -190, 800],
  baby: ['aid/baby.webp', 0, 40, 665],
  press: ['aid/press.webp', 130, -10, 660],
  tap: ['aid/tap.webp', 160, -8, 706],
  fall: ['aid/fall.webp', -4, -340, 1002],
  packet: ['aid/packet.webp', -24, -145, 854],
  splint: ['aid/splint.webp', -20, 20, 660],
  wash: ['aid/wash.webp', 230, -10, 660],
  telephone: ['reception/telephone.webp', null],
};

mkdirSync(OUT, { recursive: true });
for (const [name, [file, x, y, side]] of Object.entries(CUTS)) {
  const { width: w, height: h } = await sharp(ASSETS + file).metadata();
  const s = side ?? Math.round(Math.max(w, h) * 1.08);
  const left = x ?? Math.round((w - s) / 2), top = y ?? Math.round((h - s) / 2);
  const box = { left: Math.max(0, left), top: Math.max(0, top) };
  box.width = Math.min(w, left + s) - box.left;
  box.height = Math.min(h, top + s) - box.top;
  const cut = await sharp(ASSETS + file).ensureAlpha().extract(box).png().toBuffer();
  const pad = { left: box.left - left, top: box.top - top };
  const whole = await sharp(cut).extend({ ...pad, right: s - pad.left - box.width, bottom: s - pad.top - box.height, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const { size } = await sharp(whole).resize(SIDE, SIDE).sharpen({ sigma: 0.6 }).webp({ quality: 88, alphaQuality: 90 }).toFile(`${OUT}${name}.webp`);
  console.log(`${name}  ${size} bytes`);
}
