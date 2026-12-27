/* make-entrance-layers.mjs — a one-off tool (not part of dev or build): cuts the two pictures of the Visit us page into a room and
   the things that move in it (chunk 11 plan §5; the method of make-desk-layers.mjs).
   Run from the website folder:
     node scripts/make-entrance-layers.mjs [folder with the pictures]
   Default folder: the project folder's 0003-generated-assets/00000-ai-images/. Reads entrance-model-v1 (everything in place, door
   closed), …-empty (no auto, chemist or lift car) and …-open (the door open), and bring-table-v1 with its …-empty; the pregnancy file comes from bring-table-v2.
   The fourth thing to bring, the loose reports, is drawn by scripts/make-report-papers.py.
   The pictures of one scene are the same room and differ by 2 to 5 of 255 levels where nothing stands. So a thing is where they
   differ clearly. A thing is written as two parts laid together: its own pixels inside its outline, and its shadow as pure dark, as
   strong as the room gets darker there, so that it falls rightly on any ground (the auto also stands on the driver's card, the four
   things also on the phone's plain ground).
   Writes src/assets/entrance/:
     entrance-room.webp        the room without its things, carried on to the right (the page lets that side melt into its ground);
                               its lift shaft is made deep all the way down, from the part of the shaft seen above the car, and the
                               narrow ledge under the blue door is a real landing: a floor from the lift to the far wall, with a mat;
                               the gate's two pillars stand out in front of the house, where the auto stops, not in its ground floor;
                               and the ramp rises half as steeply, to the lift's own floor
     entrance-room-phone.webp  the model and a little wall: for phones
     entrance-auto.png · entrance-chemist.png · entrance-lift.png (the lift car)
     entrance-leaf.png         the closed door's leaf: the page swings it open on its hinges
     entrance-door.png         the doorway with the open door; entrance-glow.png: the light that falls out on the landing
     entrance-meta.json        every place, in the source's own pixels
   and src/assets/bring/: bring-<thing>.png and bring-meta.json (each picture's size, and how much of its shadow lies below its foot). Prints how far the pieces, laid back, are from the picture. */
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pics = path.resolve(process.argv[2] ?? path.join(site, '../../0003-generated-assets/00000-ai-images'));
const outE = path.join(site, 'src/assets/entrance'), outB = path.join(site, 'src/assets/bring');
await Promise.all([mkdir(outE, { recursive: true }), mkdir(outB, { recursive: true })]);

const load = async (name) => { const { data, info } = await sharp(path.join(pics, `${name}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, W: info.width, H: info.height }; };
const gray = (data, w, h) => sharp(data, { raw: { width: w, height: h, channels: 1 } });
const blur = (data, w, h, sigma) => gray(data, w, h).blur(sigma).extractChannel(0).raw().toBuffer();
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
/** a drawn outline (an SVG path in source pixels; later parts are its windows) as a mask over a box, its edge smooth */
const drawn = async (d, x0, y0, w, h) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${d}" transform="translate(${-x0} ${-y0})" fill="#fff" fill-rule="evenodd"/></svg>`)).extractChannel(3).raw().toBuffer();
const SHADOW = [58, 38, 28];

/** Cuts one thing out of `a` (with it) and `b` (the same room without it).
    outline: the thing's own edge, drawn (a cream thing on a cream ground cannot be found by its colour)
    left, right: over how many pixels the shadow dies away towards that side of the box */
async function cut(a, b, file, { box: [x0, y0, x1, y1], outline, left = 10, right = 10 }) {
  const w = x1 - x0, h = y1 - y0, n = w * h, { W } = a;
  const dark = Buffer.alloc(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3, o = y * w + x;
    let down = 0;
    for (let c = 0; c < 3; c++) { down += (b.data[i + c] - a.data[i + c]) / Math.max(30, b.data[i + c] - SHADOW[c]); }
    dark[o] = Math.round(255 * clamp01(down / 3 - 0.02));
  }
  const solid = await drawn(outline, x0, y0, w, h);
  /* the shadow: smooth, gone at the box's rim, and never the noise between the two pictures */
  const smooth = await blur(dark, w, h, 1.6), wide = await blur(dark, w, h, 7);
  const rgba = Buffer.alloc(n * 4);
  let sum = 0, bx0 = w, by0 = h, bx1 = 0, by1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = ((y + y0) * W + x + x0) * 3, k = solid[i] / 255;
    const rim = ease(Math.min(x / left, (w - 1 - x) / right, y / 10, (h - 1 - y) / 10));
    const sh = rim * ease((wide[i] / 255 - 0.018) / 0.05) * (smooth[i] / 255);
    const al = k + (1 - k) * sh;
    for (let c = 0; c < 3; c++) {
      rgba[i * 4 + c] = al > 0 ? Math.round((k * a.data[s + c] + (1 - k) * sh * SHADOW[c]) / al) : 0;
      sum += Math.abs(rgba[i * 4 + c] * al + b.data[s + c] * (1 - al) - a.data[s + c]);
    }
    rgba[i * 4 + 3] = Math.round(255 * al);
    if (al > 0.012) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  }
  const crop = { left: bx0, top: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(crop).png().toFile(file);
  console.log(path.basename(file), crop.width, '×', crop.height, `laid back: ${(sum / (n * 3)).toFixed(2)} of 255 from the picture`);
  return { x: x0 + bx0, y: y0 + by0, w: crop.width, h: crop.height };
}

/** A plain rectangle of a picture; its edge fades over `soft` pixels. */
async function patch(p, file, [x0, y0, x1, y1], soft = 0, alphaAt = null) {
  const w = x1 - x0, h = y1 - y0, rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((y + y0) * p.W + x + x0) * 3, o = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) rgba[o + c] = p.data[s + c];
    const rim = soft ? clamp01((Math.min(x, y, w - 1 - x, h - 1 - y) + 0.5) / soft) : 1;
    rgba[o + 3] = Math.round(255 * rim * (alphaAt ? alphaAt(x + x0, y + y0) : 1));
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toFile(file);
  return { x: x0, y: y0, w, h };
}

/** The first floor's landing: the pictures hang the door over a narrow ledge, so a floor is laid from the door's foot (y 533) to
    the storey's front edge (567), from the lift's frame to the far wall, with a blue mat before the door; `open`: the room's light
    falls on it. Drawn in the picture's own colours, with its grain, into all three pictures before anything is cut. */
async function landing(p, open) {
  const x0 = 1100, y0 = 520, w = 320, h = 80;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x0} ${y0} ${w} ${h}">
    <defs>
      <linearGradient id="f" x1="0" y1="533" x2="0" y2="567" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#CDB094"/><stop offset=".16" stop-color="#DFC7AF"/><stop offset=".62" stop-color="#F0DCC9"/><stop offset="1" stop-color="#FDF1E3"/></linearGradient>
      <linearGradient id="l" x1="1113" y1="0" x2="1150" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9A7650" stop-opacity=".42"/><stop offset="1" stop-color="#9A7650" stop-opacity="0"/></linearGradient>
      <linearGradient id="r" x1="1389" y1="0" x2="1403" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F0D8C2"/><stop offset="1" stop-color="#FCEADB"/></linearGradient>
      <linearGradient id="m" x1="0" y1="540" x2="0" y2="558" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#26396C"/><stop offset="1" stop-color="#3A5394"/></linearGradient>
      <linearGradient id="g" x1="0" y1="533" x2="0" y2="567" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFDB92" stop-opacity=".95"/><stop offset="1" stop-color="#FFE9BE" stop-opacity=".62"/></linearGradient>
      <filter id="b" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter>
      <filter id="s" x="-40%" y="-90%" width="180%" height="280%"><feGaussianBlur stdDeviation="7"/></filter>
      <clipPath id="k"><path d="M1202 540H1310L1319.6 558.6H1192.4Z"/></clipPath>
      <clipPath id="c"><path d="M1113 533H1389L1402 567.6H1113Z"/></clipPath>
    </defs>
    <path d="M1389 529H1403.4V568H1386V532H1389Z" fill="url(#r)"/>
    <path d="M1113 533H1389L1402 567.6H1113Z" fill="url(#f)"/>
    <g clip-path="url(#c)">
      <path d="M1159 533L1146 568M1207 533L1202 568M1256 533V568M1304 533L1310 568M1352 533L1366 568M1113 545.4H1394" fill="none" stroke="#8A6440" stroke-opacity=".2" stroke-width="1"/>
      <path d="M1113 533H1150V567.6H1113Z" fill="url(#l)"/>
      <path d="M1113 531H1392V535.4H1113Z" fill="#6E4E30" fill-opacity=".3" filter="url(#b)"/>
      ${open ? '<path d="M1262 531H1317L1360 570H1228Z" fill="url(#g)" filter="url(#b)"/>' : ''}
      <path d="M1199 542.6H1313L1323.4 561.4H1188.6Z" fill="#5A3E26" fill-opacity=".5" filter="url(#b)"/>
      <path d="M1202 540H1310L1319.6 558.6H1192.4Z" fill="url(#m)"/>
      <path d="M1205.6 542H1306.4L1313.6 556.4H1198.4Z" fill="none" stroke="#D9B463" stroke-width="1.1"/>
      ${open ? '<g clip-path="url(#k)"><path d="M1262 534H1322L1340 566H1250Z" fill="#9DB0E2" fill-opacity=".42" filter="url(#s)"/></g>' : ''}
    </g>
  </svg>`;
  const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = data[i + 3] / 255, o = ((y + y0) * p.W + x + x0) * 3;
    if (!k) continue;
    const grain = (((x * 31 + y * 17 + ((x * y) % 7)) % 5) - 2) * 0.7;   // the picture's own grain, about one level
    for (let c = 0; c < 3; c++) p.data[o + c] = Math.round(Math.min(255, Math.max(0, p.data[o + c] * (1 - k) + (data[i + c] + grain) * k)));
  }
}

/** Fills the marked pixels of a box: `base` (what the place would look like, row by row) plus whatever the pixels round the mark
    differ from it, carried evenly across, so no edge shows. */
function fill(p, [x0, y0, x1, y1], marked, base) {
  const w = x1 - x0, h = y1 - y0, n = w * h, hole = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hole[y * w + x] = marked(x + x0, y + y0) ? 1 : 0;
  for (let c = 0; c < 3; c++) {
    const d = new Float64Array(n);
    for (let i = 0; i < n; i++) if (!hole[i]) d[i] = p.data[(((i / w) | 0) + y0) * p.W * 3 + ((i % w) + x0) * 3 + c] - base((i % w) + x0, ((i / w) | 0) + y0, c);
    for (let k = 0; k < 3000; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!hole[i]) continue;
      let sum = 0, m = 0;
      if (x > 0) { sum += d[i - 1]; m++; } if (x < w - 1) { sum += d[i + 1]; m++; } if (y > 0) { sum += d[i - w]; m++; } if (y < h - 1) { sum += d[i + w]; m++; }
      d[i] += 1.85 * (sum / m - d[i]);
    }
    for (let i = 0; i < n; i++) if (hole[i]) {
      const x = (i % w) + x0, y = ((i / w) | 0) + y0, grain = (((x * 31 + y * 17 + ((x * y) % 7)) % 5) - 2) * 0.6;
      p.data[(y * p.W + x) * 3 + c] = Math.round(Math.min(255, Math.max(0, base(x, y, c) + d[i] + grain)));
    }
  }
}
const mean = (p, x0, x1, y0, y1, c) => { let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += p.data[(y * p.W + x) * 3 + c]; return s / ((x1 - x0) * (y1 - y0)); };
/** a line through points [x, y], read at x */
const along = (pts, x) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; return ay + (by - ay) * clamp01((x - ax) / (bx - ax)); };

/** The ramp: the pictures let it end 36 pixels above the lift's floor. Every column of it (its top, the rail and the posts) comes
    down in proportion, so that it ends at the floor; its side is made that much lower and the wall behind it is filled in.
    `b` is the empty room; `a` (the same room with the counter) gets the same ramp, under the shadow it has there. */
async function gentleRamp(a, b) {
  const X0 = 744, X1 = 967, Y0 = 742, Y1 = 900, w = X1 - X0, h = Y1 - Y0, W = b.W, was = Buffer.from(b.data);
  const back = [[767, 889], [780, 879], [800, 869], [819, 861.6], [840, 852], [880, 834.4], [920, 816.6], [935, 810.6], [950, 806.6], [960, 806.6], [967, 811]];
  const front = [[767, 889], [800, 880.4], [840, 865.4], [880, 849.6], [920, 832.6], [967, 812.4]], foot = [[767, 891], [800, 891.6], [840, 889.8], [880, 887.6], [920, 885], [967, 881.6]];
  const drop = (x) => Math.max(0, (36.5 * (x - 768)) / (967 - 768));
  const at = (x, y, c) => { const f = Math.floor(y), t = y - f; return was[(f * W + x) * 3 + c] * (1 - t) + was[((f + 1) * W + x) * 3 + c] * t; };
  /* the brass: far yellower than the wall; its fine light rim goes with it */
  const gold = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + Y0) * W + x + X0) * 3; if (was[i] - was[i + 2] > 64 && y + Y0 < 874) gold[y * w + x] = 255; }
  const near = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (u * u + v * v <= 10 && gold[Math.min(h - 1, Math.max(0, y + v)) * w + Math.min(w - 1, Math.max(0, x + u))]) m = 255; near[y * w + x] = m; }
  const rail = await blur(near, w, h, 0.9);
  const row = Array.from({ length: h }, (_, y) => [0, 1, 2].map((c) => mean(b, 745, 763, y + Y0, y + Y0 + 1, c)));
  fill(b, [X0, Y0, X1, Y1], (x, y) => near[(y - Y0) * w + x - X0] > 0 || (x > 765 && y > along(back, x) - 3 && y < along(foot, x) + 5), (x, y, c) => row[y - Y0][c]);
  for (let y = 804; y < 847; y++) for (let x = 963; x < 971; x++) for (let c = 0; c < 3; c++) b.data[(y * W + x) * 3 + c] = was[((y - 44) * W + x) * 3 + c];
  for (let x = 766; x < X1; x++) {
    const d = drop(x), top = along(back, x) + d, edge = along(front, x), low = along(foot, x) + 3.6;
    for (let y = Y0; y < Y1; y++) {
      let from = y - d, k = from < Y0 ? 0 : rail[Math.round(from - Y0) * w + x - X0] / 255;
      if (y > top - 1) k = Math.max(k, clamp01(y - top + 1));
      k *= clamp01(low - y + 0.5);
      /* the side: its upper 9 pixels as they are, the rest pressed together above the foot */
      const e = edge + 9;
      if (from > e) from = e + ((y - (e + d)) * (low - e)) / Math.max(1, low - (e + d));
      if (k > 0) for (let c = 0; c < 3; c++) { const i = (y * W + x) * 3 + c; b.data[i] = Math.round(b.data[i] * (1 - k) + at(x, from, c) * k); }
    }
  }
  /* the ramp's tip lies before the counter's foot: there it comes down too, and the foot shows above it */
  for (let x = 766; x < 789; x++) for (let y = 868; y < Y1; y++) {
    if (y < along(back, x) - 2) continue;
    const from = y >= along(back, x) + drop(x) - 0.5 ? b : a, fx = from === b ? x : 764;
    for (let c = 0; c < 3; c++) a.data[(y * W + x) * 3 + c] = from.data[(y * W + fx) * 3 + c];
  }
  /* the counter's shadow as it lies there, in its own warm tone, laid on the new ramp */
  for (let c = 0; c < 3; c++) {
    const shade = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + Y0) * W + Math.max(790, x + X0)) * 3 + c; shade[y * w + x] = Math.round(255 * clamp01(a.data[i] / Math.max(1, was[i]) / 1.1)); }
    const soft = await blur(shade, w, h, 5);
    for (let y = 0; y < h; y++) for (let x = 784 - X0; x < w; x++) { const i = ((y + Y0) * W + x + X0) * 3 + c, k = ease(y / 14) * clamp01((x + X0 - 785) / 3); a.data[i] = Math.round(a.data[i] * (1 - k) + Math.min(255, (b.data[i] * soft[y * w + x] * 1.1) / 255) * k); }
  }
}

/** The gate: the pictures set its two pillars inside the ground floor. They are taken out (the wall, the floor and the side wall's
    foot are filled in) and stand in front of the house instead, one at each end of the auto and a little behind it. */
const GATE = { left: 80, right: 358, up: 9 };
async function gateOutside(p) {
  const { W } = p, was = Buffer.from(p.data);
  const rows = (u0, u1) => Array.from({ length: 280 }, (_, i) => [0, 1, 2].map((c) => mean(p, u0, u1, i + 616, i + 617, c)));
  const wall = rows(480, 506), lip = rows(418, 426), right = rows(602, 616);
  const read = (v, y, c) => { const f = Math.floor(y - 616), t = y - 616 - f; return v[f][c] * (1 - t) + v[f + 1][c] * t; };
  const side = Array.from({ length: 24 }, (_, i) => [0, 1, 2].map((c) => mean(p, 412 + i, 413 + i, 604, 644, c)));
  /* the corner's own shade, as it lies on the wall above the pillars */
  const shade = Array.from({ length: 80 }, (_, i) => [0, 1, 2].map((c) => mean(p, 433 + i, 436 + i, 612, 648, c) - mean(p, 480, 506, 612, 648, c)));
  /* the wall's foot runs from y 855 at the corner to y 856.5 where the counter's piece begins, and behind the counter to y 860.5;
     under it the floor's edge, bright at y 867 */
  fill(p, [413, 640, 602, 892], (x, y) => y > 650 && y < 890 && (y < 855 ? (x > 424 && x < 468) || (x > 511 && x < 557) : x > 426 && x < 599), (x, y, c) => {
    const foot = 855 + 1.5 * clamp01((x - 434) / 121) + 4 * ease((x - 566) / 32), line = 856 + ((434 - x) * 10) / 18, far = ease((x - 556) / 40);
    let v;
    if (y >= 867) v = lip[y - 616][c] * (1 - ease((x - 430) / 170)) + right[y - 616][c] * ease((x - 430) / 170);
    else if (y >= 861) v = wall[y - 616][c] * (1 - far) + right[y - 616][c] * far;
    else v = read(wall, y < foot ? y - (foot - 855) : 855 + ((y - foot) * 6) / Math.max(0.5, 861 - foot), c);
    if (y < 861) v += shade[Math.min(79, Math.max(0, x - 434))][c] * (x < 480 ? 1 : 1 - ease((x - 480) / 30));
    if (x >= 434 || y > 867) return v;
    const k = clamp01(y - line + 0.5);
    return side[Math.min(23, x - 412)][c] * (1 - k) + v * k;
  });
  const x0 = 512, y0 = 650, w = 44, h = 240;
  const post = await drawn('M516.4 679.4Q516.4 677 518.8 677H521.6Q516.2 672.6 516.2 666.2C516.2 659.4 523.6 655.4 532.6 655.4C541.6 655.4 549.2 659.4 549.2 666.2Q549.2 672.6 545.6 677H549.8Q552 677 552 679.4V880.6L547.4 884.6H518.4Q516.4 884.6 516.4 882.6Z', x0, y0, w, h);
  for (const x1 of [GATE.left, GATE.right]) {
    const dx = x1 - 516, dy = -GATE.up, sx = x1 - 40, sy = 820, sw = 150, sh = 90, foot = 884.6 + dy;
    const { data: sh0 } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}" viewBox="${sx} ${sy} ${sw} ${sh}"><defs><filter id="a" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="1.5"/></filter><filter id="b" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="6"/></filter></defs>
      <path d="M${x1 + 4} ${foot - 9}H${x1 + 72}L${x1 + 64} ${foot + 1}H${x1 + 2}Z" fill="#3A261C" fill-opacity=".3" filter="url(#b)"/><path d="M${x1 - 1} ${foot - 3}H${x1 + 38}L${x1 + 34} ${foot + 1.6}H${x1}Z" fill="#3A261C" fill-opacity=".5" filter="url(#a)"/></svg>`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const o = (y * sw + x) * 4, k = sh0[o + 3] / 255; if (!k || x + sx < 0 || (x1 < 400 && x + sx > 398)) continue; for (let c = 0; c < 3; c++) { const i = ((y + sy) * W + x + sx) * 3 + c; p.data[i] = Math.round(p.data[i] * (1 - k) + SHADOW[c] * k); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = post[y * w + x] / 255; if (!k) continue; for (let c = 0; c < 3; c++) { const i = ((y + y0 + dy) * W + x + x0 + dx) * 3 + c; p.data[i] = Math.round(p.data[i] * (1 - k) + was[((y + y0) * W + x + x0) * 3 + c] * k); } }
  }
}

/* ---------- 1. the way in ---------- */
{
  const [a, b, o] = await Promise.all(['entrance-model-v1', 'entrance-model-v1-empty', 'entrance-model-v1-open'].map(load));
  await Promise.all([landing(a, false), landing(b, false), landing(o, true)]);
  await gentleRamp(a, b);
  const { W, H } = a;
  const e = (n) => path.join(outE, `entrance-${n}`);

  /* the shaft, deep from top to bottom. The part above the car is carried on downwards (its rows slowly turned back on themselves,
     so nothing repeats), then the shaft's ceiling turned over as its floor, then the gold frame's own foot */
  const S = { x0: 966, x1: 1114, y0: 320, y1: 872, car: 633, floor: 837, foot: 847 };
  const bare = { ...b, data: Buffer.from(b.data) };
  await gateOutside(bare);
  const room = bare.data;
  for (let y = S.y0; y < S.y1; y++) for (let x = S.x0; x < S.x1; x++) {
    let sy = y, lift = 1;
    if (y >= S.car && y < (x > 986 && x < 1094 ? S.floor : S.foot)) sy = S.car - (y - S.car) * 0.35;
    else if (y >= S.floor && y < S.foot) { sy = 332 + (S.foot - 1 - y); lift = 1.05; }
    const f = Math.floor(sy), t = sy - f;
    const rim = clamp01(Math.min(x - S.x0, S.x1 - 1 - x, y - S.y0, S.y1 - 1 - y) / 5);
    for (let c = 0; c < 3; c++) {
      let v = Math.min(255, lift * (a.data[(f * W + x) * 3 + c] * (1 - t) + a.data[(Math.min(H - 1, f + 1) * W + x) * 3 + c] * t));
      if (y > 796 && (x <= 976 || x >= 1104)) { const own = ease((y - 796) / 40); v = v * (1 - own) + a.data[(y * W + x) * 3 + c] * own; }   // the frame's own foot
      const i = (y * W + x) * 3 + c;
      room[i] = Math.round(b.data[i] * (1 - rim) + v * rim);
    }
  }
  /* the room goes on to the right: the wall and floor as they are at the picture's edge, the model's shadow fading out of them */
  const WIDE = 2000, wide = Buffer.alloc(WIDE * H * 3);
  const rowOf = (y, x0, x1, c) => mean(bare, x0, x1, y, y + 1, c);
  const col = (x0, x1) => { const v = new Float64Array(H * 3); for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { let s = 0, k = 0; for (let d = -3; d <= 3; d++) if (y + d >= 0 && y + d < H) { s += rowOf(y + d, x0, x1, c); k++; } v[y * 3 + c] = s / k; } return v; };
  const edge = col(W - 14, W - 1), clear = col(0, 40);
  /* the shadow lies between y 800 and 905 at the picture's edge: there the clear floor of the left side takes over */
  const off = [0, 1, 2].map((c) => (edge[930 * 3 + c] - clear[930 * 3 + c]));
  for (let y = 0; y < H; y++) for (let x = 0; x < WIDE; x++) for (let c = 0; c < 3; c++) {
    let v;
    if (x < W - 8) v = room[(y * W + x) * 3 + c];
    else {
      const k = y > 780 ? ease((x - W + 8) / 220) : 0;
      v = edge[y * 3 + c] * (1 - k) + (clear[y * 3 + c] + off[c]) * k;
      v += ((x * 7 + y * 13 + ((x * y) % 5)) % 3) - 1;   // a grain of one level: no bands
      if (x < W) { const m = (x - W + 8) / 8; v = room[(y * W + x) * 3 + c] * (1 - m) + v * m; }
    }
    wide[(y * WIDE + x) * 3 + c] = Math.round(Math.min(255, Math.max(0, v)));
  }
  const PHONE = { x: 62, w: 1386 };
  const roomPic = () => sharp(wide, { raw: { width: WIDE, height: H, channels: 3 } });
  await roomPic().webp({ quality: 94, effort: 5 }).toFile(e('room.webp'));
  await roomPic().extract({ left: PHONE.x, top: 0, width: PHONE.w, height: H }).webp({ quality: 94, effort: 5 }).toFile(e('room-phone.webp'));

  const pieces = {};
  const auto = 'M132.6 790.6 L137 733 C141 722 145 714 151 709 C157 704 163 701.4 170 700.2 L210 697.2 L270 699 L330 705.4 C334 706.6 336.4 708 337.6 710.4 L339.4 715 L365.8 768.4 L366.8 771.8 L370.6 780.8 L370.6 784 L370.4 787.6 L372 789.6 L377.4 789.4 C379.4 792 380 794 380 797 L379 806.6 L376.6 810 L369.6 810.2 L368.8 815 L364.4 819.8 C368 819 370 818.9 372.6 819.2 C378 820 382 822 386 825.4 C390 829 393 833 394.6 837.4 L393 839.8 L386 840 C391 845 394 852 394.2 860 C394 874 383 884.8 368.8 884.9 C354 884.6 342.6 874 342.1 860 L342.2 857 C339 860.4 335 862 330 862.8 L310 863.5 L215.4 862.9 L210 863.4 C208 872 202 877 195 879.2 C191 884 186 888 180 889.2 C174 890.2 169 890 163.8 889.4 C154 886 148.6 880 147.7 872.4 L147.1 865 L147 858.4 L143.4 858.4 L142.6 867.2 L138 869.8 L136.7 868.6 L137.2 854.8 L131.2 854.4 C128.6 853.8 127.8 853 127.6 851 L127.3 844 C128 841 129 840 130.8 838.8 L130.8 827.6 L133.2 826.2 L133.5 796 L131.8 792 Z'
    + ' M207.1 768 L207.4 739 C208 735 210 732.4 213.8 731.4 L258.4 728 L258.4 798 C257 795 255.6 793.8 253.6 792.8 C250 791.4 246 790.8 242.4 790.8 L217.2 790.6 L215.8 783.6 C214.8 777 214 773 212.8 770.6 C211.8 769 210.6 768.5 209.4 768.4 Z'
    + ' M269.8 728.2 L322 728.8 L326.4 755 L327.9 773 L327.7 783 L327.2 806.6 L324.6 836.6 L322.2 847.2 L303.7 847.2 L303.5 823 C303.4 820 302.4 818.4 300 817.8 L296.6 817.4 L273.2 817.4 L273.2 806.6 C273 805 272 804.6 270.2 804.4 L269.9 800 Z';
  pieces.auto = await cut(a, b, e('auto.png'), { box: [112, 684, 416, 906], outline: auto });
  /* the counter never moves: it is the picture itself, with its whole shadow on the wall, over the same wall without it */
  pieces.chemist = await patch(a, e('chemist.png'), [555, 598, 964, 908], 8, (x, y) => ease((x - 554) / (y > 850 ? 30 : 20)));
  pieces.lift = await patch(a, e('lift.png'), [985, 637, 1095, 847], 1.6);
  /* the doorway: the frame and everything in it, with the door open; and the closed leaf that lies over it */
  pieces.door = await patch(o, e('door.png'), [1188, 323, 1326, 535], 2.5);
  pieces.leaf = await patch(a, e('leaf.png'), [1197, 330, 1317, 533], 0);
  /* the light on the landing: as much of the open picture as is brighter there */
  {
    const [x0, y0, x1, y1] = [1130, 528, 1404, 600], w = x1 - x0, h = y1 - y0, more = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * W + x + x0) * 3; more[y * w + x] = Math.max(0, Math.min(255, ((o.data[i] + o.data[i + 1]) - (b.data[i] + b.data[i + 1])) * 5)); }
    const m = await blur(more, w, h, 5);
    pieces.glow = await patch(o, e('glow.png'), [x0, y0, x1, y1], 12, (x, y) => ease((m[(y - y0) * w + x - x0] / 255 - 0.12) / 0.5));
  }
  /* what stands where, for the numbers and the lights (source pixels) */
  const meta = { canvas: { w: WIDE, h: H }, picture: { w: W }, phone: PHONE, pieces, rise: 300, wall: { x: 434, y: 336, w: 532, h: 226 }, gate: { x: [GATE.left + 16.7, GATE.right + 16.7], y: 666 - GATE.up }, opening: { x: 1257, y: 331, w: 60, h: 201 } };
  await writeFile(e('meta.json'), JSON.stringify(meta, null, 1) + '\n');
}

/* ---------- 2. what to bring ---------- */
{
  const [a, b, file] = await Promise.all(['bring-table-v1', 'bring-table-v1-empty', 'bring-table-v2'].map(load));
  const f = (n) => path.join(outB, `bring-${n}`);
  const kept = JSON.parse(await readFile(f('meta.json'), 'utf8').catch(() => '{"pieces":{}}')).pieces.reports;
  const pieces = {};
  pieces.medicines = await cut(a, b, f('medicines.png'), { box: [390, 550, 720, 860], left: 22, outline: 'M417.8 584 C420 575 441 569.4 463.4 569.4 C486 569.4 507 575 509.2 584 L509.2 607 C508.8 610.6 507 612.6 504.8 613.8 L505.4 617 C517 620.6 524 628 524.2 638 L524.2 647 L549 642.6 C557 641.6 561.6 645 563.4 651 L593.8 752 L593.8 755.6 L628 749.8 C637 748.6 645 749.8 650 753.6 L688 791.6 C691.4 796 690.6 801.6 685 803.8 L551 830.6 C541 831.8 533 830 529 825 L497.4 784 C495 779.6 497 775.6 502 773.6 L519 769 L513.6 752.6 C503 759 484 763.6 463 763.6 C434 763.4 408 756 402.4 744 C401 741 400.8 738 400.8 734 L400.8 644 C401 631 408 622 421.8 617 L422 613.8 C419.6 612.6 418 610.6 417.8 607 Z' });
  pieces.diary = await cut(a, b, f('diary.png'), { box: [752, 610, 1112, 862], outline: 'M775.2 653 C776 643 782 636 790 634.6 L799 634.9 L806 632.9 L1012 632.9 C1024 633 1031 637 1033.6 646 L1062.6 780 C1063.6 786 1061.6 790.6 1057.6 792.6 L1063 816 C1064.4 824 1061 830 1054 830.8 L790 831.3 C778 830.6 771.4 823 771.4 812 Z' });
  pieces.pregnancy = await cut(file, b, f('pregnancy.png'), { box: [1108, 604, 1526, 868], outline: 'M1131 656 C1131 648 1136 645.6 1141 643.4 C1146 640 1145.6 634 1148 630 C1150 627 1153 625.8 1157 625.8 L1226 625.8 C1232 626 1234 629 1236 633 C1238 637.4 1241 639.8 1246 639.9 L1402 640 C1411 640 1417 644 1418.4 650 L1419.4 653.4 L1426 656 L1433.6 661.4 L1438.8 666 L1443 671 L1445.6 676 L1469.6 821 C1470.4 826 1469 828.6 1465.6 829.4 C1464 832 1461 832.8 1457 832.8 L1448 833.4 C1443 836.6 1436 837 1428 837 L1148 837.4 C1137 837 1130.6 830 1130.6 820 L1130.4 808 Z' });
  const FEET = 835;   // where the things stand on their table
  const out = Object.fromEntries(Object.entries(pieces).map(([n, p]) => [n, { w: p.w, h: p.h, foot: p.y + p.h - FEET }]));
  await writeFile(f('meta.json'), JSON.stringify({ pieces: { ...(kept && { reports: kept }), ...out } }, null, 1) + '\n');
}
