/* make-desk-layers.mjs — a one-off tool (not part of dev or build): cuts the picture of a doctor's desk into the room and
   the things that are set down on it (chunk 07 plan §5.1, §6 timeline P; chunk 16, Dr. Meera's page, §5.1).
   Run from the website folder, once for each doctor:
     node scripts/make-desk-layers.mjs physician|gynaecologist [with-things] [empty] [outdir]
   Defaults: the two pictures DESKS names in the project folder's 0003-generated-assets/00000-ai-images/ (PNG or WebP) →
   src/assets/desk/.
   The two sources are the same room, with and without the things, and differ by 2 to 3 of 255 levels where nothing
   stands. So a thing is where the two differ clearly; each piece keeps the source's own pixels, shadow included, inside a soft
   mask, and laid back in its place it gives the source again (the difference is printed).
   Where the empty twin came out in a slightly different tone (`even`), it is first brought to the tone of the picture with
   the things, row by row and then softly over the whole of it, so no thing brings a patch of another colour along.
   Writes, with the desk's own prefix (his `desk-`, hers `gynaecologist-`):
     <prefix>room.webp    the empty room, wider than the picture: the camera looks straight at the desk, so its lines are level
                          and both sides can be stretched sideways without a trace
     <prefix><piece>.png  one transparent picture for each piece
     <prefix>disc.png     where a thing turns: the turning part of it, cut round, to lie over the thing it was cut from
     <prefix>room-phone.webp   the middle of the room, for phones
     <prefix>light.png    the window's light, alone and transparent
     <prefix>meta.json    the room's canvas in source pixels, every piece's box in it, and the faces that carry words
   src/lib/desks.ts reads the meta and says how each desk is set. */
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* The two desks, in source pixels.
   left, right  the source between these two stays as it is; outside them the room is stretched to the canvas (`turn`: on the
                right the room is turned back on itself, that many pixels of it, where its own last strip is too narrow)
   pieces       where to look for each; `not`: the places in the box that belong to a neighbour (a box, or how far a point is from it);
                `front`: the thing that stands before this one's shadow: the shadow goes on under it and fades there, so
                the desk shows no cut shadow before that thing has arrived (`under`: a place where that thing's shadow takes over);
                `solid`: parts of the thing whose colour is the room's own, so the two pictures do not differ there (a box, or
                a circle: x, y, radius); `ramp`: over how many pixels its shadow ends beside a neighbour's place
   light        the window's light on the wall, lifted off it: the picture that sways and travels down the page
   phone        a phone shows only the middle of the desk: its own cut of the room
   faces        the flat faces that carry words, inside their edges */
const DESKS = {
  physician: {
    pictures: ['desk-physician-v2.png', 'desk-physician-v2-empty.png'], prefix: 'desk-',
    left: 480, right: 1100,
    pieces: [
      /* the plate's shadow runs on between the ear tips, so it is the plate's all the way */
      { name: 'plate', box: [470, 430, 1108, 598], not: [[978, 581, 1108, 598], [1070, 554, 1108, 598]] },
      { name: 'meter', box: [240, 540, 568, 800], not: [[462, 540, 568, 600]] },
      { name: 'pad', box: [550, 598, 954, 840] },
      { name: 'stethoscope', box: [936, 520, 1370, 830], not: [[936, 520, 1062, 582], [936, 520, 1088, 552]] },
    ],
    light: { x: 0, y: 0, w: 640, h: 448, from: 200, to: 238, tint: [255, 236, 208] },
    phone: { x: 100, w: 1436 },
    faces: { face: { x: 496, y: 452, w: 484, h: 108 } },
  },
  gynaecologist: {
    pictures: ['desk-gynaecologist-v1.webp', 'desk-gynaecologist-v1-empty.webp'], prefix: 'gynaecologist-',
    left: 230, right: 1476, turn: 560,
    even: [0, 509, 950, 988, 1024],       // wall, desk, its front edge, the drawer under it
    pieces: [
      { name: 'plate', box: [690, 426, 1476, 632] },
      { name: 'vase', box: [226, 432, 470, 944], not: [[416, 850, 470, 944]], front: 'card', solid: [[320, 686, 69]] },
      { name: 'card', box: [404, 622, 832, 912], not: [[404, 622, 428, 850], [768, 850, 832, 912]], front: 'wheel', under: [768, 813, 832, 912], solid: [[431, 634, 715, 831]] },
      { name: 'wheel', box: [752, 624, 1052, 944], not: [(x, y) => (x < 872 && y <= 812 ? Math.max(0, 110 - Math.hypot(x - 871.5, y - 740)) : Infinity), [752, 812, 768, 944], [990, 624, 1052, 776]], front: 'womb', solid: [[871.5, 740.5, 106]] },
      { name: 'womb', box: [1004, 648, 1240, 900], not: [[1004, 780, 1034, 900]], ramp: 14, front: 'listener' },
      { name: 'listener', box: [1206, 634, 1500, 944], not: [[1206, 760, 1218, 872]], solid: [[1223, 700, 1350, 816], [1271, 819, 47]] },
    ],
    disc: { of: 'wheel', x: 871.4, y: 739.4, r: 77, hole: 18 },
    light: { x: 0, y: 0, w: 640, h: 448, from: 196, to: 236, tint: [255, 238, 220] },
    phone: { x: 100, w: 1436 },
    faces: { face: { x: 728, y: 456, w: 606, h: 122 }, card: { x: 440, y: 642, w: 266, h: 180 } },
  },
};

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pics = path.resolve(site, '../../0003-generated-assets/00000-ai-images');
const desk = DESKS[process.argv[2]];
if (!desk) throw new Error(`Name the desk: ${Object.keys(DESKS).join(' or ')}`);
const withThings = path.resolve(process.argv[3] ?? path.join(pics, desk.pictures[0]));
const empty = path.resolve(process.argv[4] ?? path.join(pics, desk.pictures[1]));
const out = path.resolve(process.argv[5] ?? path.join(site, 'src/assets/desk'));
const file = (name) => path.join(out, desk.prefix + name);
await mkdir(out, { recursive: true });

/* the canvas in source pixels: x from -540 to 2960 (sides stretched), y from 0 to the desk's front edge */
const CANVAS = { x: -540, y: 0, w: 3500, h: 988 };

const raw = async (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const a = await raw(withThings), b = await raw(empty);
const { width: W, height: H } = a.info;
if (b.info.width !== W || b.info.height !== H) throw new Error('The two pictures differ in size');

/** a soft blur that keeps fractions: three passes of a running mean, the edge pixels going on outside */
function soften(field, w, h, sigma) {
  const r = Math.max(1, Math.round(sigma));
  let from = Float32Array.from(field), to = new Float32Array(from.length);
  const run = (n, lines, step, jump) => {
    for (let l = 0; l < lines; l++) {
      const s = l * jump, at = (i) => from[s + Math.min(n - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { to[s + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    [from, to] = [to, from];
  };
  for (let k = 0; k < 3; k++) { run(w, h, 1, w); run(h, w, w, 1); }
  return from;
}

/** what differs between the two pictures once the wood's grain is smoothed away, the largest of the three colours */
function calm(level, sigma) {
  const out = new Float32Array(W * H);
  for (let c = 0; c < 3; c++) {
    const signed = new Float32Array(W * H);
    for (let i = 0; i < signed.length; i++) signed[i] = a.data[i * 3 + c] - level[i * 3 + c];
    soften(signed, W, H, sigma).forEach((v, i) => { out[i] = Math.max(out[i], Math.abs(v)); });
  }
  return out;
}

/* ---------- one tone for both pictures ----------
   First from what lies outside every thing's place; then twice more from every point where the two already agree, so the
   tone is right close to the things and between them too. */
if (desk.even) {
  const free = new Uint8Array(W * H).fill(1);
  for (const { box: [x0, y0, x1, y1] } of desk.pieces) for (let y = y0; y < y1; y++) free.fill(0, y * W + x0, y * W + x1);
  const level = Float32Array.from(b.data);
  for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) {
    let p = 0, q = 0;
    for (let x = 0; x < W; x++) if (free[y * W + x]) { p += a.data[(y * W + x) * 3 + c]; q += b.data[(y * W + x) * 3 + c]; }
    for (let x = 0; x < W; x++) level[(y * W + x) * 3 + c] *= p / q;
  }
  for (const sigma of [60, 30, 18]) {
    for (let n = 1; n < desk.even.length; n++) {
      const top = desk.even[n - 1], h = desk.even[n] - top, o = top * W;
      const share = new Float32Array(W * h);
      for (let i = 0; i < share.length; i++) share[i] = free[o + i];
      const near = soften(share, W, h, sigma);
      for (let c = 0; c < 3; c++) {
        const p = new Float32Array(W * h), q = new Float32Array(W * h);
        for (let i = 0; i < p.length; i++) if (free[o + i]) { p[i] = a.data[(o + i) * 3 + c]; q[i] = level[(o + i) * 3 + c]; }
        const ps = soften(p, W, h, sigma), qs = soften(q, W, h, sigma);
        for (let i = 0; i < p.length; i++) if (near[i] > 0.02) level[(o + i) * 3 + c] *= 1 + Math.min(1, near[i] * 4) * (ps[i] / qs[i] - 1);
      }
    }
    const off = calm(level, 5);
    for (let i = 0; i < free.length; i++) free[i] = off[i] < 5 ? 1 : 0;
  }
  for (let i = 0; i < level.length; i++) b.data[i] = Math.max(0, Math.min(255, Math.round(level[i])));
}

/* ---------- the room ---------- */
const { left: LEFT, right: RIGHT } = desk;
const room = () => sharp(b.data, { raw: { width: W, height: H, channels: 3 } });
const strip = (x, w, to, turned = false) => room().extract({ left: x, top: CANVAS.y, width: w, height: CANVAS.h }).flop(turned).resize(to, CANVAS.h, { fit: 'fill' }).png().toBuffer();
const midW = RIGHT - LEFT;
await sharp({ create: { width: CANVAS.w, height: CANVAS.h, channels: 3, background: '#d8c8bb' } })
  .composite([
    { input: await strip(0, LEFT, LEFT - CANVAS.x), left: 0, top: 0 },
    { input: await strip(LEFT, midW, midW), left: LEFT - CANVAS.x, top: 0 },
    { input: await (desk.turn ? strip(RIGHT - desk.turn, desk.turn, CANVAS.x + CANVAS.w - RIGHT, true) : strip(RIGHT, W - RIGHT, CANVAS.x + CANVAS.w - RIGHT)), left: RIGHT - CANVAS.x, top: 0 },
  ]).webp({ quality: 94, effort: 5 }).toFile(file('room.webp'));

await room().extract({ left: desk.phone.x, top: CANVAS.y, width: desk.phone.w, height: CANVAS.h }).webp({ quality: 94, effort: 5 }).toFile(file('room-phone.webp'));

/* ---------- the light ---------- */
{
  const { x: x0, y: y0, w, h, from, to, tint } = desk.light;
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3, o = (y * w + x) * 4;
    const v = (b.data[i] * 0.3 + b.data[i + 1] * 0.59 + b.data[i + 2] * 0.11 - from) / (to - from);
    const t = Math.min(1, Math.max(0, v));
    const rim = Math.min(1, x / 60, y / 40, (w - 1 - x) / 60, (h - 1 - y) / 40);   // the picture's own edge never shows
    [px[o], px[o + 1], px[o + 2]] = tint; px[o + 3] = Math.round(255 * t * rim);
  }
  await sharp(px, { raw: { width: w, height: h, channels: 4 } }).blur(1.2).png().toFile(file('light.png'));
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
/** how clearly the two pictures differ at each point of a box */
function difference({ box: [x0, y0, x1, y1] }) {
  const w = x1 - x0, h = y1 - y0, diff = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3;
    diff[y * w + x] = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
  }
  return diff;
}
/** how far a point is from a neighbour's place (0: inside it) */
const far = (r, px, py) => (typeof r === 'function' ? r(px, py) : Math.hypot(Math.max(r[0] - px, 0, px - r[2]), Math.max(r[1] - py, 0, py - r[3])));
/** how deep a point lies inside a box or a circle (below 0: outside) */
const within = (s, px, py) => (s.length === 4 ? Math.min(px - s[0], s[2] - px, py - s[1], s[3] - py) : s[2] - Math.hypot(px - s[0], py - s[1]));
/** each thing itself, without its soft shadow: what differs strongly, and what that encloses */
const SOFT = {}, SOLID = {}, OWN = {};      // OWN: the thing without what a neighbour throws on its place
for (const piece of desk.pieces) {
  const { name, box: [x0, y0, x1, y1], solid, not } = piece, w = x1 - x0, h = y1 - y0;
  SOFT[name] = await blur(difference(piece), w, h, 1.6);
  const s = SOLID[name] = await enclosed(SOFT[name], w, h, 34);
  for (const known of solid ?? []) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    s[y * w + x] = Math.max(s[y * w + x], 255 * Math.min(1, Math.max(0, within(known, x + x0, y + y0) + 0.5)));
  }
  OWN[name] = Buffer.from(s);
  if (not) for (let i = 0; i < s.length; i++) if (not.some((r) => far(r, (i % w) + x0, ((i / w) | 0) + y0) === 0)) OWN[name][i] = 0;
}
/* without the wood's grain: what is left is shadow and shine (spread a little, so it does not break where light turns to shadow) */
const bare = desk.even ? calm(b.data, 3) : null;
const spread = bare && soften(bare, W, H, 2);
const shade = bare?.map((v, i) => Math.max(v, spread[i]));
const pieces = {};
for (const piece of desk.pieces) {
  const { name, box: [x0, y0, x1, y1], not, front, under, ramp = shade ? 2 : 8 } = piece;   // ramp: how softly it ends where a neighbour's place begins
  const w = x1 - x0, h = y1 - y0;
  const soft = SOFT[name], solid = SOLID[name];
  const hit = Buffer.alloc(w * h);
  for (let i = 0; i < hit.length; i++) hit[i] = (shade ? shade[((i / w | 0) + y0) * W + (i % w) + x0] > 4 || soft[i] > 24 : soft[i] > 9) ? 255 : 0;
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
  const wide = await blur(mask, w, h, 5);
  /* how far a shadow has faded: its alpha follows it down to the noise, so it never ends in an edge */
  const faint = shade ? null : await blur(difference(piece), w, h, 5);
  const alpha = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / 8;             // the box's own rim always fades out
    const t = Math.min(1, Math.max(0, (wide[i] - 40) / 88));
    const apart = Math.max(piece.ramp ? OWN[name][i] / 255 : 0, Math.min(1, ...(not ?? []).map((r) => far(r, x + x0, y + y0) / ramp)));
    const f = Math.min(1, Math.max(0, shade ? (shade[(y + y0) * W + x + x0] - 2.5) / 6 : (faint[i] - 4) / 14));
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
  }
  /* the shadow goes on under the thing before it and fades there */
  if (front) {
    const other = desk.pieces.find((p) => p.name === front), [ox, oy, ox1, oy1] = other.box;
    const covers = (px, py) => (px >= ox && py >= oy && px < ox1 && py < oy1 && OWN[front][(py - oy) * (ox1 - ox) + px - ox] > 8) || (!!under && far(under, px, py) === 0);
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w && !covers(x + x0, y + y0)) x++;
      if (x >= w || x < 12) continue;
      const dim = [0, 0, 0];
      for (let k = 5; k < 11; k++) for (let c = 0; c < 3; c++) { const s = ((y + y0) * W + x + x0 - k) * 3 + c; dim[c] += a.data[s] / Math.max(1, b.data[s]) / 6; }
      const start = Math.max(...[5, 6, 7, 8].map((k) => alpha[y * w + x - k]));
      for (let k = -4; x + k < w; k++) {
        const i = y * w + x + k, s = ((y + y0) * W + x + x0 + k) * 3, fade = Math.min(1, Math.max(0, 1 - k / 26));
        for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.min(255, Math.round(b.data[s + c] * Math.min(1, dim[c])));
        rgba[i * 4 + 3] = Math.round(start * fade * fade * (3 - 2 * fade));
      }
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 2) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const crop = { left: bx0, top: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(crop).png().toFile(file(`${name}.png`));
  pieces[name] = { x: x0 + bx0, y: y0 + by0, w: crop.width, h: crop.height };
  console.log(name, pieces[name], `mean difference when laid back: ${(sum / (w * h * 3)).toFixed(2)} of 255`);
}

/* ---------- the part that turns ---------- */
let disc = null;
if (desk.disc) {
  const { of, x: cx, y: cy, r, hole } = desk.disc, x0 = Math.floor(cx - r - 1), y0 = Math.floor(cy - r - 1), n = 2 * Math.ceil(r + 1) + 1;
  const px = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = ((y + y0) * W + x + x0) * 3, o = (y * n + x) * 4, q = Math.hypot(x + x0 - cx, y + y0 - cy);
    for (let c = 0; c < 3; c++) px[o + c] = a.data[s + c];
    px[o + 3] = Math.round(255 * Math.min(1, Math.max(0, r + 0.5 - q)) * Math.min(1, Math.max(0, (q - hole) / 2)));   // the knob in the middle stays still
  }
  await sharp(px, { raw: { width: n, height: n, channels: 4 } }).png().toFile(file('disc.png'));
  disc = { of, x: x0, y: y0, w: n, h: n, cx: Math.round((cx - x0) * 100) / 100, cy: Math.round((cy - y0) * 100) / 100 };
}
const { x, y, w, h } = desk.light;
await writeFile(file('meta.json'), JSON.stringify({ canvas: CANVAS, phone: desk.phone, light: { x, y, w, h }, pieces, ...desk.faces, ...(disc ? { disc } : {}) }, null, 1) + '\n');
