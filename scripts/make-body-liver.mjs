/* make-body-liver.mjs: a one-off tool (not part of dev or build), run once after make-body-layers.mjs. The body's own
   painting (body-v3-a) has no liver, which a doctor sees at once. body-liver-v1 is the same torso painted again with one
   (27 Dec 2026): the crop (312,400)–(712,1000) of body-v3-a at 2.56 times its size. This cuts the liver out of it along
   LIVER, adds it to the organ atlas as the last piece, takes away what it covers of the lung and the stomach (they are
   drawn once more, over everything, while they are lit) and what it covers of the two vessel layers.
   Run from the website folder:  node scripts/make-body-liver.mjs   then  npm run images  and  node scripts/make-wall-chart.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const body = (f) => fileURLToPath(new URL(`../src/assets/body/${f}`, import.meta.url));
const painting = fileURLToPath(new URL('../../../0003-generated-assets/00000-ai-images/body-liver-v1.webp', import.meta.url));
const CROP = { left: 312, top: 400, width: 400, height: 600 };   // where the painting lies on the figure
/* the liver's outline, in the painting's own pixels, clockwise from where it meets the lung's tip */
const LIVER = [[131, 798], [144, 791], [164, 775], [195, 751], [235, 730], [285, 712], [340, 699], [372, 690], [402, 688], [434, 689], [462, 695], [492, 705], [522, 715], [560, 726], [600, 734], [640, 742], [672, 754], [692, 764], [701, 773], [697, 782], [680, 787], [652, 797], [622, 811], [594, 825], [560, 843], [520, 857], [480, 868], [445, 884], [415, 903], [385, 926], [350, 947], [308, 973], [272, 999], [240, 1027], [212, 1054], [194, 1066], [174, 1070], [156, 1065], [146, 1050], [138, 1025], [130, 985], [125, 945], [121, 905], [120, 870], [122, 835], [126, 810]];

const map = JSON.parse(readFileSync(body('body-organs.json'), 'utf8'));
if (map.organs.some((o) => o.name === 'liver')) throw new Error('The atlas has its liver already: run make-body-layers.mjs first to start again.');
const { w: W, h: H } = map.figure;

/* the outline as one smooth closed curve (Catmull-Rom), drawn large and brought down, so its edge is soft */
const n = LIVER.length, p = (i) => LIVER[(i + n) % n];
const curve = `M${p(0)}` + LIVER.map((_, i) => {
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (d[0] - b[0]) / 6} ${c[1] - (d[1] - b[1]) / 6} ${c[0]} ${c[1]}`;
}).join('') + 'Z';
const big = await sharp(painting).metadata();
const shape = (fill) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${big.width}" height="${big.height}"><path d="${curve}" fill="${fill}"/></svg>`);
const down = (img) => img.resize(CROP.width, CROP.height, { kernel: 'lanczos3' });
const N = CROP.width * CROP.height;
const mask = await down(sharp(await sharp(shape('#fff')).flatten({ background: '#000' }).toColourspace('b-w').png().toBuffer())).extractChannel(0).raw().toBuffer();
const rgb = await down(sharp(painting).removeAlpha()).raw().toBuffer();
/* the soft shade it casts on what lies under its lower edge */
const shade = await sharp(mask, { raw: { width: CROP.width, height: CROP.height, channels: 1 } }).blur(3.2).raw().toBuffer({ resolveWithObject: true });
const out = Buffer.alloc(N * 4);
let x0 = CROP.width, y0 = CROP.height, x1 = 0, y1 = 0;
for (let y = 0; y < CROP.height; y++) for (let x = 0; x < CROP.width; x++) {
  const i = y * CROP.width + x, m = mask[i] / 255, under = y > 1 ? shade.data[(i - 2 * CROP.width) * shade.info.channels] / 255 : 0;
  const s = 0.34 * under * (1 - m), a = m + s;
  if (a < 0.02) continue;
  [92, 62, 50].forEach((dark, c) => { out[i * 4 + c] = Math.round((rgb[i * 3 + c] * m + dark * s) / a); });
  out[i * 4 + 3] = Math.round(a * 255);
  x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
}
const w = x1 - x0 + 1, h = y1 - y0 + 1;
/** how much of what lies behind the liver is left at a point of the figure: nothing under it, all of it past its soft edge */
const left = (x, y) => {
  const u = x - CROP.left, v = y - CROP.top;
  return u < 0 || v < 0 || u >= CROP.width || v >= CROP.height ? 1 : 1 - Math.max(0, Math.min(1, (mask[v * CROP.width + u] / 255 - 0.5) * 2));
};
const piece = await sharp(out, { raw: { width: CROP.width, height: CROP.height, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h }).png().toBuffer();

/* into the atlas, on a new row; raw, because its see-through parts keep their own colours */
const old = await sharp(body('body-organs.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const A = { w: old.info.width, h: old.info.height + 2 + h }, atlas = Buffer.alloc(A.w * A.h * 4), at = { x: 0, y: old.info.height + 2 };
old.data.copy(atlas);
for (const o of map.organs) {
  const ox = Math.round(o.rect.x * W), oy = Math.round(o.rect.y * H);
  for (let y = 0; y < o.atlas.h; y++) for (let x = 0; x < o.atlas.w; x++) {
    const i = ((o.atlas.y + y) * A.w + o.atlas.x + x) * 4 + 3;
    atlas[i] = Math.round(atlas[i] * left(ox + x, oy + y));
  }
}
const cut = await sharp(piece).raw().toBuffer();
/* where nothing is painted, the liver's own mean colour: a smooth ground costs the small files nothing */
let sum = [0, 0, 0], k = 0;
for (let i = 0; i < w * h; i++) if (cut[i * 4 + 3] > 250) { for (let c = 0; c < 3; c++) sum[c] += cut[i * 4 + c]; k++; }
const mean = sum.map((v) => Math.round(v / k));
for (let y = at.y - 2; y < A.h; y++) for (let x = 0; x < A.w; x++) for (let c = 0; c < 3; c++) atlas[(y * A.w + x) * 4 + c] = mean[c];
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cut[(y * w + x) * 4 + 3]) cut.copy(atlas, ((at.y + y) * A.w + at.x + x) * 4, (y * w + x) * 4, (y * w + x) * 4 + 4);
await sharp(atlas, { raw: { width: A.w, height: A.h, channels: 4 } }).png().toFile(body('body-organs.png'));

const f = (v) => +v.toFixed(4);
let cx = 0, cy = 0, cn = 0;
for (let i = 0; i < N; i++) if (mask[i] > 127) { cx += i % CROP.width; cy += Math.floor(i / CROP.width); cn++; }
map.atlas = { ...map.atlas, w: A.w, h: A.h };
map.organs.push({ name: 'liver', atlas: { ...at, w, h }, rect: { x: f((CROP.left + x0) / W), y: f((CROP.top + y0) / H), w: f(w / W), h: f(h / H) }, centre: { x: f((CROP.left + cx / cn) / W), y: f((CROP.top + cy / cn) / H) } });
writeFileSync(body('body-organs.json'), JSON.stringify(map, null, 2) + '\n');

/* the vessels behind it: gone where the liver lies */
for (const name of ['body-arteries.png', 'body-veins.png']) {
  const v = await sharp(body(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < CROP.height; y++) for (let x = 0; x < CROP.width; x++) {
    const i = ((CROP.top + y) * v.info.width + CROP.left + x) * 4 + 3;
    v.data[i] = Math.round(v.data[i] * left(CROP.left + x, CROP.top + y));
  }
  await sharp(v.data, { raw: { width: v.info.width, height: v.info.height, channels: 4 } }).png().toFile(body(name));
}
console.log(`the liver: ${w} × ${h} in the atlas, now ${A.w} × ${A.h}`);
