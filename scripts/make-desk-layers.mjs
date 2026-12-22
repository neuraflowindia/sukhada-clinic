/* make-desk-layers.mjs — a one-off tool (not part of dev or build): cuts the picture of a doctor's desk into the room and
   the things that are set down on it (chunk 07 plan §5.1, §6 timeline P).
   Run from the website folder:
     node scripts/make-desk-layers.mjs [with-things.png] [empty.png] [outdir]
   Defaults: the project folder's 0003-generated-assets/00000-ai-images/desk-physician-v2.png and …-empty.png →
   src/assets/desk/.
   The two sources are the same room, with and without the things, and differ by 2 to 3 of 255 levels where nothing
   stands. So a thing is where the two differ clearly; each piece keeps the source's own pixels, shadow included, inside a soft
   mask, and laid back in its place it gives the source again (the difference is printed).
   Writes:
     desk-room.webp    the empty room, wider than the picture: the camera looks straight at the desk, so its lines are level and
                       both sides can be stretched sideways without a trace
     desk-<piece>.png  one transparent picture for each piece: meter, pad, stethoscope, plate
     desk-room-phone.webp   the middle of the room, for phones
     desk-light.png    the window's light with its leaves, alone and transparent
     desk-meta.json    the room's canvas in source pixels, every piece's box in it, and the nameplate's face (for the name) */
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pics = path.resolve(site, '../../0003-generated-assets/00000-ai-images');
const withThings = path.resolve(process.argv[2] ?? path.join(pics, 'desk-physician-v2.png'));
const empty = path.resolve(process.argv[3] ?? path.join(pics, 'desk-physician-v2-empty.png'));
const out = path.resolve(process.argv[4] ?? path.join(site, 'src/assets/desk'));
await mkdir(out, { recursive: true });

/* the canvas in source pixels: x from -540 to 2960 (sides stretched), y from 0 to the desk's front edge */
const CANVAS = { x: -540, y: 0, w: 3500, h: 988 };
const LEFT = 480, RIGHT = 1100;          // the source between these two stays as it is
/* where to look for each piece (source pixels); `not`: the places in the box that belong to a neighbour (the plate's shadow
   runs on between the ear tips, so it is the plate's all the way) */
const PIECES = [
  { name: 'plate', box: [470, 430, 1108, 598], not: [[978, 581, 1108, 598], [1070, 554, 1108, 598]] },
  { name: 'meter', box: [240, 540, 568, 800], not: [[462, 540, 568, 600]] },
  { name: 'pad', box: [550, 598, 954, 840] },
  { name: 'stethoscope', box: [936, 520, 1370, 830], not: [[936, 520, 1062, 582], [936, 520, 1088, 552]] },
];
/** the window's light on the wall, lifted off it: the picture that sways and travels down the page */
const LIGHT = { x: 0, y: 0, w: 640, h: 448, from: 200, to: 238 };
/** a phone shows only the middle of the desk: its own cut of the room */
const PHONE = { x: 100, w: 1436 };
/** the nameplate's flat face, inside its rounded edge */
const FACE = { x: 496, y: 452, w: 484, h: 108 };

const raw = async (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const a = await raw(withThings), b = await raw(empty);
const { width: W, height: H } = a.info;
if (b.info.width !== W || b.info.height !== H) throw new Error('The two pictures differ in size');

/* ---------- the room ---------- */
const strip = (x, w, to) => sharp(empty).extract({ left: x, top: CANVAS.y, width: w, height: CANVAS.h }).resize(to, CANVAS.h, { fit: 'fill' }).toBuffer();
const midW = RIGHT - LEFT;
await sharp({ create: { width: CANVAS.w, height: CANVAS.h, channels: 3, background: '#d8c8bb' } })
  .composite([
    { input: await strip(0, LEFT, LEFT - CANVAS.x), left: 0, top: 0 },
    { input: await strip(LEFT, midW, midW), left: LEFT - CANVAS.x, top: 0 },
    { input: await strip(RIGHT, W - RIGHT, CANVAS.x + CANVAS.w - RIGHT), left: RIGHT - CANVAS.x, top: 0 },
  ]).webp({ quality: 94, effort: 5 }).toFile(path.join(out, 'desk-room.webp'));

await sharp(empty).extract({ left: PHONE.x, top: CANVAS.y, width: PHONE.w, height: CANVAS.h }).webp({ quality: 94, effort: 5 }).toFile(path.join(out, 'desk-room-phone.webp'));

/* ---------- the light ---------- */
{
  const { x: x0, y: y0, w, h, from, to } = LIGHT;
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3, o = (y * w + x) * 4;
    const v = (b.data[i] * 0.3 + b.data[i + 1] * 0.59 + b.data[i + 2] * 0.11 - from) / (to - from);
    const t = Math.min(1, Math.max(0, v));
    const rim = Math.min(1, x / 60, y / 40, (w - 1 - x) / 60, (h - 1 - y) / 40);   // the picture's own edge never shows
    px[o] = 255; px[o + 1] = 236; px[o + 2] = 208; px[o + 3] = Math.round(255 * t * rim);
  }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).blur(1.2).png().toFile(path.join(out, 'desk-light.png'));
}

/* ---------- the pieces ---------- */
const gray = (data, w, h) => sharp(data, { raw: { width: w, height: h, channels: 1 } });
const blur = async (data, w, h, sigma) => gray(data, w, h).blur(sigma).extractChannel(0).raw().toBuffer();
/** what differs by more than `level`, grown a little, with everything it encloses, soft at the rim */
async function enclosed(data, w, h, level) {
  const hit = Buffer.alloc(w * h);
  for (let i = 0; i < hit.length; i++) hit[i] = data[i] > level ? 255 : 0;
  const grown = await blur(hit, w, h, 3);
  const out = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !out[i] && grown[i] <= 60) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const i = stack.pop(), x = i % w, y = (i - x) / w; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  for (let i = 0; i < hit.length; i++) hit[i] = out[i] ? 0 : 255;
  return blur(hit, w, h, 2);
}
const pieces = {};
for (const { name, box: [x0, y0, x1, y1], not } of PIECES) {
  const w = x1 - x0, h = y1 - y0;
  const diff = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3;
    diff[y * w + x] = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
  }
  const soft = await blur(diff, w, h, 1.6);
  const hit = Buffer.alloc(w * h);
  for (let i = 0; i < hit.length; i++) hit[i] = soft[i] > 9 ? 255 : 0;
  /* grow the hits, then fill what they enclose: a pale face on the pale desk differs little */
  const grown = await blur(hit, w, h, 4);
  const mask = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = grown[i] > 46 ? 255 : 0;
  const outside = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !outside[i] && !mask[i]) { outside[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const i = stack.pop(), x = i % w, y = (i - x) / w; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  for (let i = 0; i < mask.length; i++) mask[i] = outside[i] ? 0 : 255;
  /* specks away from the thing itself are noise: keep parts of a fair size */
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < mask.length && mask[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length < 900) part.forEach((i) => { mask[i] = 0; });
  }
  /* the thing itself, without its soft shadow: what differs strongly, and what that encloses */
  const solid = await enclosed(soft, w, h, 34);
  const wide = await blur(mask, w, h, 5);
  /* how far a shadow has faded: its alpha follows it down to the noise, so it never ends in an edge */
  const faint = await blur(diff, w, h, 5);
  const alpha = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / 8;             // the box's own rim always fades out
    const t = Math.min(1, Math.max(0, (wide[i] - 40) / 88));
    const px = x + x0, py = y + y0;
    const apart = Math.min(1, ...(not ?? []).map((r) => Math.hypot(Math.max(r[0] - px, 0, px - r[2]), Math.max(r[1] - py, 0, py - r[3])) / 8));
    const f = Math.min(1, Math.max(0, (faint[i] - 4) / 14));
    alpha[i] = Math.round(255 * Math.min(1, edge) * apart * t * t * (3 - 2 * t) * Math.max(f * f * (3 - 2 * f), solid[i] / 255));
  }
  const rgba = Buffer.alloc(w * h * 4);
  let sum = 0, bx0 = w, by0 = h, bx1 = 0, by1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = ((y + y0) * W + x + x0) * 3, al = alpha[i] / 255;
    for (let c = 0; c < 3; c++) {
      rgba[i * 4 + c] = a.data[s + c];
      sum += Math.abs(a.data[s + c] * al + b.data[s + c] * (1 - al) - a.data[s + c]);
    }
    rgba[i * 4 + 3] = alpha[i];
    if (alpha[i] > 2) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  }
  const crop = { left: bx0, top: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(crop).png().toFile(path.join(out, `desk-${name}.png`));
  pieces[name] = { x: x0 + bx0, y: y0 + by0, w: crop.width, h: crop.height };
  console.log(name, pieces[name], `mean difference when laid back: ${(sum / (w * h * 3)).toFixed(2)} of 255`);
}
await writeFile(path.join(out, 'desk-meta.json'), JSON.stringify({ canvas: CANVAS, phone: PHONE, light: { x: LIGHT.x, y: LIGHT.y, w: LIGHT.w, h: LIGHT.h }, pieces, face: FACE }, null, 1) + '\n');
