/* make-body-layers.mjs — a one-off tool (not part of dev or build): cuts the porcelain body
   picture (body-v3-a since chunk 05, D-049; the built-in outlines also cover the older band-figure-v2b) into the layers the hero's assembly and the body band
   draw (chunk 05 §7.2, §8 H, §10.1).
   The liver is not in this painting: run scripts/make-body-liver.mjs straight after this tool.
   Run from the website folder:
     node scripts/make-body-layers.mjs [source.png] [outdir] [outlines.json]
   Defaults: the project folder's 0003-generated-assets/00000-ai-images/body-v3-a.png → src/assets/body/.
   outlines.json (optional) holds the organ outlines for another picture, in the shape of OUTLINES below (pixels of the
   source); without it the built-in outlines of the source's file name are used.
   Writes, at the source's size (transparent PNG, the deep-indigo ground cut away):
     body-bare.png      the porcelain figure with every organ and vessel lifted out, the holes filled from the
                        surrounding porcelain (a coarse-to-fine smooth fill), so it looks clean on its own
     body-arteries.png  the crimson vessels, found by colour against the local porcelain
     body-veins.png     the indigo vessels, likewise
     body-organs.png    one tight atlas of every organ piece, with body-organs.json (each organ's rectangle in the
                        atlas in pixels, and its rectangle and centre in the figure as fractions)
     body-meta.json     the figure's size and content box, the heart centre, the pelvis point (breath origin), the head
                        top, and per organ a label anchor on each side, as fractions of the figure
   The stack bare + organs + arteries + veins is checked against the source (the difference is printed). With
   PROOF_DIR=<folder> set, it also writes there the bare figure on the day and night grounds, the stacked picture and
   the AVIF sizes at 1536, 1024 and 768 px tall. The faint warm haze between the finest branches is left out of the
   vessel layers on purpose (lighter files, quieter vessels), so the stack is a touch calmer than the source.
   Every layer pixel is unmixed against the filled porcelain beneath it (alpha × colour + (1 − alpha) × bare = source),
   so the layers can be drawn again with a blend mode (the brighter copies) and still line up exactly. */
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..');
const src = path.resolve(process.argv[2] ?? path.resolve(site, '../../0003-generated-assets/00000-ai-images/body-v3-a.png'));
const outDir = path.resolve(process.argv[3] ?? path.join(site, 'src/assets/body'));
const proofDir = process.env.PROOF_DIR ? path.resolve(process.env.PROOF_DIR) : null;

/* Organ outlines, in source pixels, set by hand at each organ's known place. Polygons are [x, y] lists; ellipses
   are { cx, cy, rx, ry }. `doctor` says which side its labels sit on (a = Dr. Sanjay, left; m = Dr. Parul, right).
   Earlier entries win where two outlines overlap (the ovaries before the womb and its tubes). */
const OUTLINES = {
  /* body v3-a (chosen 16 Dec 2026): adds the lungs, stomach and kidneys. Names keep chunk 05's keys; "-l"/"-r" are
     the viewer's left and right, as for the ovaries. The lungs come last, so the heart and stomach in front win. */
  'body-v3-a': [
    { name: 'thyroid', doctor: 'a', poly: [[490, 350], [497, 344], [505, 347], [509, 358], [512, 363], [516, 363], [520, 357], [525, 346], [532, 344], [537, 352], [538, 365], [534, 378], [526, 384], [518, 380], [512, 378], [505, 381], [497, 385], [490, 380], [487, 368]] },
    { name: 'heart', doctor: 'a', poly: [[510, 525], [512, 512], [522, 507], [535, 506], [545, 510], [544, 527], [550, 542], [560, 547], [570, 550], [572, 565], [567, 570], [575, 590], [577, 620], [572, 650], [560, 670], [545, 672], [532, 660], [515, 645], [490, 630], [476, 612], [472, 590], [480, 570], [492, 560], [505, 555], [507, 540]] },
    { name: 'pancreas', doctor: 'a', poly: [[411, 825], [412, 815], [425, 812], [460, 811], [500, 815], [540, 820], [580, 825], [610, 826], [620, 829], [617, 834], [590, 839], [550, 845], [515, 852], [480, 859], [450, 859], [425, 852], [412, 840]] },
    { name: 'stomach', doctor: 'a', poly: [[550, 680], [565, 690], [575, 702], [595, 702], [625, 712], [640, 730], [643, 760], [635, 787], [615, 807], [585, 818], [550, 815], [530, 802], [515, 782], [500, 775], [490, 782], [486, 800], [484, 812], [472, 812], [471, 790], [477, 772], [492, 762], [515, 762], [535, 763], [550, 760], [558, 745], [562, 720], [556, 705], [548, 690]] },
    { name: 'kidney-l', doctor: 'a', poly: [[410, 865], [435, 865], [450, 875], [455, 890], [447, 907], [440, 915], [442, 930], [445, 945], [437, 962], [420, 972], [400, 967], [387, 945], [385, 915], [390, 885], [397, 870]] },
    { name: 'kidney-r', doctor: 'a', poly: [[590, 865], [615, 864], [632, 877], [640, 905], [639, 940], [630, 962], [610, 972], [590, 967], [575, 950], [580, 930], [585, 917], [572, 905], [570, 887], [577, 872]] },
    { name: 'ovary-l', doctor: 'm', ellipse: { cx: 434, cy: 1109, rx: 21, ry: 16 } },
    { name: 'ovary-r', doctor: 'm', ellipse: { cx: 590, cy: 1109, rx: 20, ry: 16 } },
    { name: 'womb', doctor: 'm', poly: [[402, 1062], [413, 1058], [430, 1062], [450, 1070], [467, 1072], [480, 1058], [500, 1052], [520, 1052], [540, 1058], [553, 1072], [573, 1067], [593, 1058], [613, 1058], [625, 1067], [625, 1080], [618, 1095], [613, 1100], [610, 1093], [613, 1077], [607, 1068], [593, 1068], [577, 1075], [560, 1083], [553, 1093], [557, 1102], [570, 1108], [568, 1113], [553, 1110], [545, 1120], [533, 1140], [528, 1153], [528, 1170], [527, 1187], [520, 1193], [503, 1193], [497, 1187], [495, 1170], [495, 1153], [487, 1137], [477, 1120], [468, 1112], [455, 1113], [455, 1108], [468, 1102], [467, 1093], [457, 1085], [440, 1080], [420, 1078], [412, 1080], [412, 1088], [417, 1095], [408, 1097], [403, 1087], [400, 1073]] },
    { name: 'lung-l', doctor: 'a', poly: [[445, 447], [430, 452], [405, 470], [388, 490], [373, 520], [363, 555], [357, 600], [357, 640], [360, 675], [372, 700], [395, 712], [425, 710], [450, 700], [468, 683], [478, 660], [480, 600], [478, 540], [476, 490], [463, 460]] },
    { name: 'lung-r', doctor: 'a', poly: [[553, 452], [575, 452], [600, 465], [625, 495], [645, 540], [658, 600], [665, 650], [667, 685], [655, 707], [630, 712], [600, 702], [582, 685], [573, 660], [570, 600], [560, 560], [552, 520], [548, 480]] },
  ],
  'band-figure-v2b': [
    { name: 'thyroid', doctor: 'a', poly: [[477, 362], [484, 355], [490, 354], [496, 359], [500, 367], [504, 380], [506, 383], [511, 383], [515, 377], [520, 365], [526, 356], [532, 355], [539, 360], [541, 372], [543, 388], [540, 403], [534, 410], [525, 411], [520, 405], [515, 400], [506, 400], [500, 405], [494, 410], [484, 411], [477, 406], [475, 393], [475, 375]] },
    { name: 'heart', doctor: 'a', poly: [[512, 513], [513, 502], [520, 493], [537, 489], [557, 493], [567, 503], [570, 520], [580, 533], [590, 541], [600, 552], [606, 568], [611, 587], [613, 610], [612, 630], [607, 650], [603, 663], [597, 672], [583, 670], [567, 657], [547, 643], [523, 630], [507, 620], [495, 603], [492, 583], [497, 567], [502, 553], [508, 543], [510, 530]] },
    { name: 'pancreas', doctor: 'a', poly: [[623, 723], [610, 720], [590, 725], [560, 735], [537, 740], [510, 743], [493, 747], [477, 750], [460, 757], [447, 767], [437, 783], [432, 800], [432, 817], [438, 832], [450, 840], [470, 843], [483, 837], [490, 823], [488, 812], [500, 807], [523, 800], [550, 790], [577, 778], [597, 767], [613, 750], [623, 737]] },
    { name: 'ovary-l', doctor: 'm', ellipse: { cx: 434.5, cy: 1111.5, rx: 18, ry: 17 } },
    { name: 'ovary-r', doctor: 'm', ellipse: { cx: 583.5, cy: 1111.5, rx: 19, ry: 17 } },
    { name: 'womb', doctor: 'm', poly: [[412, 1117], [408, 1100], [407, 1083], [410, 1074], [418, 1069], [433, 1070], [447, 1075], [460, 1080], [472, 1078], [480, 1072], [493, 1068], [513, 1066], [530, 1068], [543, 1075], [553, 1080], [567, 1077], [583, 1071], [598, 1070], [608, 1075], [612, 1087], [611, 1103], [607, 1112], [603, 1107], [603, 1093], [600, 1083], [588, 1082], [573, 1087], [557, 1091], [552, 1102], [565, 1110], [565, 1117], [550, 1112], [545, 1127], [537, 1143], [528, 1157], [527, 1180], [523, 1203], [517, 1210], [503, 1210], [498, 1200], [497, 1177], [495, 1157], [483, 1140], [473, 1127], [470, 1113], [455, 1117], [452, 1112], [453, 1105], [468, 1102], [467, 1090], [460, 1087], [447, 1083], [433, 1080], [422, 1079], [415, 1083], [413, 1097], [417, 1113]] },
  ],
};

/* ---------- read the source ---------- */
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;
const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N);
for (let i = 0; i < N; i++) {
  R[i] = data[i * 3]; G[i] = data[i * 3 + 1]; B[i] = data[i * 3 + 2];
  L[i] = 0.2126 * R[i] + 0.7152 * G[i] + 0.0722 * B[i];
}
const key = path.basename(src).replace(/\.png$/i, '');
const outlines = process.argv[4] ? JSON.parse(await readFile(process.argv[4], 'utf8')) : OUTLINES[key];
if (!outlines) throw new Error(`No organ outlines for ${key}: pass an outlines.json as the third argument.`);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function boxBlur(srcA, r) {
  const tmp = new Float32Array(N), dst = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    let acc = 0; const row = y * W;
    for (let x = -r; x <= r; x++) acc += srcA[row + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      tmp[row + x] = acc / (2 * r + 1);
      acc += srcA[row + Math.min(W - 1, x + r + 1)] - srcA[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, H - 1) * W + x];
    for (let y = 0; y < H; y++) {
      dst[y * W + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return dst;
}
/** Grows a mask by r pixels (square). */
function dilate(mask, r) {
  const tmp = new Uint8Array(N), out = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0; for (let d = -r; d <= r && !v; d++) { const xx = x + d; if (xx >= 0 && xx < W && mask[y * W + xx]) v = 1; }
    tmp[y * W + x] = v;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0; for (let d = -r; d <= r && !v; d++) { const yy = y + d; if (yy >= 0 && yy < H && tmp[yy * W + x]) v = 1; }
    out[y * W + x] = v;
  }
  return out;
}

/* ---------- 1. the ground: dark and blue, filled in from the edges; a soft outline ---------- */
const groundLike = (i) => L[i] < 78 && B[i] > R[i] + 24 && B[i] > G[i] + 16;
const bg = new Uint8Array(N);
{
  const stack = [];
  for (let x = 0; x < W; x++) stack.push(x, x + (H - 1) * W);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const i = stack.pop();
    if (bg[i] || !groundLike(i)) continue;
    bg[i] = 1;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - W); if (y < H - 1) stack.push(i + W);
  }
}
const gm = new Float32Array(N), gr0 = new Float32Array(N), gg0 = new Float32Array(N), gb0 = new Float32Array(N);
for (let i = 0; i < N; i++) if (bg[i]) { gm[i] = 1; gr0[i] = R[i]; gg0[i] = G[i]; gb0[i] = B[i]; }
const bm = boxBlur(gm, 24), bgr = boxBlur(gr0, 24), bgg = boxBlur(gg0, 24), bgb = boxBlur(gb0, 24);
const GR = new Float32Array(N), GG = new Float32Array(N), GB = new Float32Array(N);   // the local ground colour
for (let i = 0; i < N; i++) {
  const ok = bm[i] > 0.001;
  GR[i] = ok ? bgr[i] / bm[i] : 18; GG[i] = ok ? bgg[i] / bm[i] : 29; GB[i] = ok ? bgb[i] / bm[i] : 64;
}
const edgeDist = new Uint8Array(N).fill(255);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; let d = 255;
  for (let dy = -3; dy <= 3 && d > 0; dy++) for (let dx = -3; dx <= 3; dx++) {
    const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    if (bg[yy * W + xx] !== bg[i]) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
  }
  edgeDist[i] = d;
}
const A = new Float32Array(N);   // the figure's alpha
for (let i = 0; i < N; i++) {
  if (edgeDist[i] > 3) { A[i] = bg[i] ? 0 : 1; continue; }
  const gl = 0.2126 * GR[i] + 0.7152 * GG[i] + 0.0722 * GB[i];
  let a = clamp((L[i] - (gl + 4)) / 120, 0, 1);
  if (!bg[i]) a = Math.max(a, 0.35 + 0.65 * Math.min(1, (edgeDist[i] - 1) / 2));
  if (bg[i] && edgeDist[i] >= 2) a = Math.min(a, 0.5);
  A[i] = a;
}
const inner = new Uint8Array(N);   // solid porcelain, at least 4 px inside the outline
for (let i = 0; i < N; i++) inner[i] = !bg[i] && edgeDist[i] > 3 ? 1 : 0;

/* ---------- 2. the organs' outlines: coverage per pixel (4 × 4 samples at the boundary) ---------- */
function inPoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const organs = outlines.map((o) => {
  const test = o.poly ? (x, y) => inPoly(o.poly, x, y)
    : (x, y) => ((x - o.ellipse.cx) / o.ellipse.rx) ** 2 + ((y - o.ellipse.cy) / o.ellipse.ry) ** 2 <= 1;
  const pts = o.poly ?? [[o.ellipse.cx - o.ellipse.rx, o.ellipse.cy - o.ellipse.ry], [o.ellipse.cx + o.ellipse.rx, o.ellipse.cy + o.ellipse.ry]];
  const x0 = Math.floor(Math.min(...pts.map((p) => p[0]))) - 1, x1 = Math.ceil(Math.max(...pts.map((p) => p[0]))) + 1;
  const y0 = Math.floor(Math.min(...pts.map((p) => p[1]))) - 1, y1 = Math.ceil(Math.max(...pts.map((p) => p[1]))) + 1;
  const cov = new Float32Array(N);
  let sx = 0, sy = 0, sw = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let n = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (test(x + (a + 0.5) / 4, y + (b + 0.5) / 4)) n++;
    if (n) { cov[y * W + x] = n / 16; sx += (x + 0.5) * n; sy += (y + 0.5) * n; sw += n; }
  }
  return { ...o, cov, box: [x0, y0, x1, y1], centroid: [sx / sw, sy / sw] };
});
const organIdx = new Int8Array(N).fill(-1);   // which organ owns a pixel (the first outline that covers it)
for (let k = organs.length - 1; k >= 0; k--) { const c = organs[k].cov; for (let i = 0; i < N; i++) if (c[i] > 0) organIdx[i] = k; }
const organAny = new Uint8Array(N);
for (let i = 0; i < N; i++) organAny[i] = organIdx[i] >= 0 ? 1 : 0;
const RING = 12;   // the organ's own shading around its outline, lifted with it
const organNear = dilate(organAny, RING);

/* ---------- 3. the local porcelain colour: a masked blur over pixels that look like porcelain, refined ---------- */
const chroma = (r, g, b) => { const s = r + g + b + 1e-3; return [r / s, g / s]; };
let gcR = 0, gcG = 0, gcn = 0;
for (let i = 0; i < N; i += 7) if (inner[i] && !organNear[i]) { const [cr, cg] = chroma(R[i], G[i], B[i]); gcR += cr; gcG += cg; gcn++; }
gcR /= gcn; gcG /= gcn;
let Q = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  if (!inner[i] || organNear[i]) continue;
  const [cr, cg] = chroma(R[i], G[i], B[i]);
  Q[i] = Math.hypot(cr - gcR, cg - gcG) < 0.02 ? 1 : 0;
}
let PR, PG, PB;
for (let it = 0; it < 3; it++) {
  const m = new Float32Array(N), mr = new Float32Array(N), mg = new Float32Array(N), mb = new Float32Array(N);
  for (let i = 0; i < N; i++) if (Q[i]) { m[i] = 1; mr[i] = R[i]; mg[i] = G[i]; mb[i] = B[i]; }
  const r = it === 0 ? 16 : 9;
  const bmm = boxBlur(m, r), br = boxBlur(mr, r), bgc = boxBlur(mg, r), bb = boxBlur(mb, r);
  PR = new Float32Array(N); PG = new Float32Array(N); PB = new Float32Array(N);
  for (let i = 0; i < N; i++) { const w = bmm[i] > 1e-3 ? bmm[i] : 1; PR[i] = br[i] / w; PG[i] = bgc[i] / w; PB[i] = bb[i] / w; }
  const nq = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!inner[i] || organNear[i] || bmm[i] < 1e-3) continue;
    const [cr, cg] = chroma(R[i], G[i], B[i]), [pr, pg] = chroma(PR[i], PG[i], PB[i]);
    nq[i] = Math.hypot(cr - pr, cg - pg) < 0.010 && L[i] > 0.8 * (0.2126 * PR[i] + 0.7152 * PG[i] + 0.0722 * PB[i]) ? 1 : 0;
  }
  Q = nq;
}

/* ---------- 4. the vessels: colour away from the local porcelain (hysteresis: strong cores grown into weak edges) ---------- */
const score = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (!inner[i]) continue;
  const [cr, cg] = chroma(R[i], G[i], B[i]), [pr, pg] = chroma(PR[i], PG[i], PB[i]);
  const pl = 0.2126 * PR[i] + 0.7152 * PG[i] + 0.0722 * PB[i];
  score[i] = Math.hypot(cr - pr, cg - pg) * 1000 + Math.max(0, pl - L[i]) * 0.25;   // chroma ×1000, darkening /4
}
const T_HI = Number(process.env.T_HI ?? 22), T_LO = Number(process.env.T_LO ?? 9);
const CROOK = Number(process.env.CROOK ?? 3.5);   // second pass: darker than the smooth glaze by this much
const SHADE = Number(process.env.SHADE ?? 6);   // darker than the local porcelain by this much, near a vessel
const VESSEL_TOP = Number(process.env.VESSEL_TOP ?? 0.19);   // fraction of the height: the chin
const vessel = new Uint8Array(N);
{
  const stack = [];
  /* grown at most GROW px from a strong core, so a vessel's edge is kept but the porcelain's own warm shading is not */
  const GROW = 3, depth = new Uint8Array(N);
  const top = Math.round(H * VESSEL_TOP) * W;   // no vessels on the face (lips and eyelids are warm too)
  for (let i = top; i < N; i++) if (score[i] > T_HI) { vessel[i] = 1; stack.push(i); }
  let head = 0;
  while (head < stack.length) {
    const i = stack[head++]; const x = i % W, y = (i / W) | 0;
    if (depth[i] >= GROW) continue;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= top && !vessel[j] && score[j] > T_LO) { vessel[j] = 1; depth[j] = depth[i] + 1; stack.push(j); }
    }
  }
}
/* each vessel pixel's kind (1 artery: redder than the porcelain; 2 vein: bluer), spread up to 6 px around, so the
   soft shadow a thick vessel casts on the glaze (darker, but no colour of its own) is lifted with its own vessel */
const vtype = new Uint8Array(N), vdist = new Uint8Array(N).fill(255);
{
  const q = [];
  for (let i = 0; i < N; i++) if (vessel[i]) {
    vtype[i] = (R[i] - PR[i]) - (B[i] - PB[i]) > 0 ? 1 : 2; vdist[i] = 0; q.push(i);
  }
  let h = 0;
  while (h < q.length) {
    const i = q[h++]; const x = i % W, y = (i / W) | 0; if (vdist[i] >= 12) continue;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= 0 && vdist[j] === 255) { vdist[j] = vdist[i] + 1; vtype[j] = vtype[i]; q.push(j); }
    }
  }
  let shade = 0;
  for (let i = 0; i < N; i++) {
    if (vessel[i] || vdist[i] > 6 || !inner[i]) continue;
    const pl = 0.2126 * PR[i] + 0.7152 * PG[i] + 0.0722 * PB[i];
    if (pl - L[i] > SHADE) { vessel[i] = 1; shade++; }
  }
  console.log(`vessel shadow pixels lifted ${shade}`);
}
let vesselNear = dilate(vessel, 2);

/* ---------- 5. the bare figure: lift organs and vessels, fill the holes coarse to fine from the porcelain around ---------- */
const hole = new Uint8Array(N);
const DENSE = Number(process.env.DENSE ?? 0.08);
/* where the vessels branch densely, the porcelain between the branches carries their warm haze: it is filled too,
   so the bare torso reads as one clean glaze (the layers still take only the vessels themselves) */
const density = boxBlur(Float32Array.from(vessel), 10);
for (let i = 0; i < N; i++) hole[i] = inner[i] && (vesselNear[i] || organNear[i] || density[i] > DENSE) ? 1 : 0;
const known = new Float32Array(N);
for (let i = 0; i < N; i++) known[i] = !bg[i] && A[i] >= 0.999 && !hole[i] ? 1 : 0;
function fill(chan) {
  /* a pyramid of masked averages (push), then back down: each level's holes take the coarser level's values and are
     relaxed toward their neighbours (pull with a few smoothing passes), so a large hole gets a smooth, shaded fill */
  const levels = [{ w: W, h: H, v: Float32Array.from(chan, (c, i) => c * known[i]), k: Float32Array.from(known) }];
  while (levels.at(-1).w > 4 && levels.at(-1).h > 4) {
    const p = levels.at(-1); const w = Math.ceil(p.w / 2), h = Math.ceil(p.h / 2);
    const v = new Float32Array(w * h), k = new Float32Array(w * h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const j = (y >> 1) * w + (x >> 1), i = y * p.w + x; v[j] += p.v[i] * p.k[i]; k[j] += p.k[i];
    }
    for (let j = 0; j < w * h; j++) { if (k[j] > 0) { v[j] /= k[j]; k[j] = Math.min(1, k[j]); } }
    levels.push({ w, h, v, k, avg: true });
  }
  // levels[0].v is premultiplied; normalise it
  const l0 = levels[0]; for (let i = 0; i < N; i++) l0.v[i] = l0.k[i] > 0 ? chan[i] : 0;
  let coarse = levels.at(-1);
  { // the coarsest level: fill any gap with the mean
    let s = 0, n = 0; for (let j = 0; j < coarse.v.length; j++) if (coarse.k[j] > 0) { s += coarse.v[j]; n++; }
    for (let j = 0; j < coarse.v.length; j++) if (!(coarse.k[j] > 0)) coarse.v[j] = s / n;
  }
  for (let li = levels.length - 2; li >= 0; li--) {
    const p = levels[li], c = levels[li + 1];
    const out = new Float32Array(p.w * p.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x;
      // bilinear sample of the coarse level
      const fx = clamp((x + 0.5) / 2 - 0.5, 0, c.w - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, c.h - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(c.w - 1, x0 + 1), y1 = Math.min(c.h - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const up = (c.v[y0 * c.w + x0] * (1 - tx) + c.v[y0 * c.w + x1] * tx) * (1 - ty) + (c.v[y1 * c.w + x0] * (1 - tx) + c.v[y1 * c.w + x1] * tx) * ty;
      const k = li === 0 ? p.k[i] : Math.min(1, p.k[i]);
      out[i] = li === 0 ? (k > 0 ? p.v[i] : up) : (k > 0 ? p.v[i] * k + up * (1 - k) : up);
    }
    // relax the unknown pixels toward their neighbours (more passes on the finer levels)
    const passes = li === 0 ? 400 : 60;
    const free = []; for (let i = 0; i < p.w * p.h; i++) if (!(li === 0 ? p.k[i] > 0 : p.k[i] >= 1)) free.push(i);
    const isFree = new Uint8Array(p.w * p.h); for (const i of free) isFree[i] = 1;
    if (li === 0) { for (let i = 0; i < N; i++) if (!inner[i] && !known[i]) isFree[i] = 0; }
    const fl = li === 0 ? free.filter((i) => isFree[i]) : free;
    for (let it = 0; it < passes; it++) {
      for (const i of fl) {
        const x = i % p.w, y = (i / p.w) | 0;
        let s = 0, n = 0;
        if (x > 0) { s += out[i - 1]; n++; } if (x < p.w - 1) { s += out[i + 1]; n++; }
        if (y > 0) { s += out[i - p.w]; n++; } if (y < p.h - 1) { s += out[i + p.w]; n++; }
        out[i] = s / n;
      }
    }
    p.v = out; p.k = li === 0 ? p.k : Float32Array.from(p.k, () => 1);
  }
  return levels[0].v;
}
let FR = fill(R), FG = fill(G), FB = fill(B);
/* second pass: porcelain left between close vessels (the crook of a fork) sits in their shadow; where a kept pixel
   near a vessel is still darker than the smooth glaze around it, it is lifted with the vessels and the fill redone
   (twice: each fill shows the next ring of shade) */
for (let pass = 0; pass < 2; pass++) {
  const fl = new Float32Array(N), fm = new Float32Array(N);
  for (let i = 0; i < N; i++) if (inner[i]) { fm[i] = 1; fl[i] = 0.2126 * (hole[i] ? FR[i] : R[i]) + 0.7152 * (hole[i] ? FG[i] : G[i]) + 0.0722 * (hole[i] ? FB[i] : B[i]); }
  const bl = boxBlur(fl, 10), bmk = boxBlur(fm, 10);
  let extra = 0;
  for (let i = 0; i < N; i++) {
    if (!inner[i] || hole[i] || vdist[i] > 12 || bmk[i] < 1e-3) continue;
    if (bl[i] / bmk[i] - fl[i] > CROOK) { vessel[i] = 1; extra++; }
  }
  vesselNear = dilate(vessel, 2);
  for (let i = 0; i < N; i++) { hole[i] = inner[i] && (vesselNear[i] || organNear[i] || density[i] > DENSE) ? 1 : 0; known[i] = !bg[i] && A[i] >= 0.999 && !hole[i] ? 1 : 0; }
  FR = fill(R); FG = fill(G); FB = fill(B);
  console.log(`second pass: ${extra} shaded pixels near vessels lifted`);
}
const BR = new Float32Array(N), BG = new Float32Array(N), BB = new Float32Array(N);
for (let i = 0; i < N; i++) {
  if (hole[i]) { BR[i] = FR[i]; BG[i] = FG[i]; BB[i] = FB[i]; } else { BR[i] = R[i]; BG[i] = G[i]; BB[i] = B[i]; }
}
const SR = Float32Array.from(BR), SG = Float32Array.from(BG), SB = Float32Array.from(BB);   // the fill before its grain
/* a faint grain in the filled porcelain, matched to the porcelain's own fine variation, so a fill never reads as a
   smoother patch (deterministic: the same source always gives the same file) */
{
  let s = 0, n = 0;
  for (let y = 1; y < H - 1; y += 3) for (let x = 1; x < W - 1; x += 3) {
    const i = y * W + x; if (!Q[i] || !Q[i + 1] || !Q[i + W]) continue;
    s += (L[i] - (L[i - 1] + L[i + 1] + L[i - W] + L[i + W]) / 4) ** 2; n++;
  }
  const sigma = Math.sqrt(s / Math.max(1, n)) * 0.9;
  let seed = 20261216;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < N; i++) {
    if (!hole[i]) continue;
    const g = (rnd() + rnd() + rnd() - 1.5) * 2 * sigma;
    BR[i] += g; BG[i] += g; BB[i] += g;
  }
  console.log(`porcelain grain sigma ${sigma.toFixed(2)}`);
}

/* ---------- 6. the layers: each lifted pixel unmixed against the bare porcelain beneath it ---------- */
const K_VESSEL = 46, K_RING = 40;
const ALPHA_FLOOR = Number(process.env.ALPHA_FLOOR ?? 0.2);   // colour distance at which a lifted pixel is fully opaque
const bare = Buffer.alloc(N * 4), art = Buffer.alloc(N * 4), vein = Buffer.alloc(N * 4);
const organBufs = organs.map(() => Buffer.alloc(N * 4));
function put(buf, i, r, g, b, a) {
  buf[i * 4] = Math.round(clamp(r, 0, 255)); buf[i * 4 + 1] = Math.round(clamp(g, 0, 255));
  buf[i * 4 + 2] = Math.round(clamp(b, 0, 255)); buf[i * 4 + 3] = Math.round(clamp(a, 0, 1) * 255);
}
let nArt = 0, nVein = 0;
for (let i = 0; i < N; i++) {
  /* bare: the filled porcelain; at the soft outline the ground's colour is taken back out */
  const a = A[i];
  if (a <= 0) { put(bare, i, 0, 0, 0, 0); } else if (a < 1) {
    put(bare, i, (R[i] - (1 - a) * GR[i]) / a, (G[i] - (1 - a) * GG[i]) / a, (B[i] - (1 - a) * GB[i]) / a, a);
  } else put(bare, i, BR[i], BG[i], BB[i], 1);
  if (!hole[i]) continue;
  const bR = SR[i], bG = SG[i], bB = SB[i];   // unmixed against the smooth fill, so the grain never enters a layer
  const dR = R[i] - bR, dG = G[i] - bG, dB = B[i] - bB, mag = Math.hypot(dR, dG, dB);
  const k = organIdx[i];
  let target = null, al;
  if (k >= 0) {   // inside an outline: the organ, fully, softened only along its edge
    target = organBufs[k]; const cov = organs[k].cov[i];
    al = cov >= 1 ? 1 : Math.max(cov, Math.min(1, mag / K_RING));
  } else if (organNear[i] && !vessel[i] && vdist[i] > 3) {   // the organ's own shading just outside its outline
    let best = -1, bd = 1e9; const x = i % W, y = (i / W) | 0;
    organs.forEach((o, kk) => { const d = Math.hypot(x - o.centroid[0], y - o.centroid[1]); if (x >= o.box[0] - RING && x <= o.box[2] + RING && y >= o.box[1] - RING && y <= o.box[3] + RING && d < bd) { bd = d; best = kk; } });
    if (best < 0) continue;
    target = organBufs[best]; al = Math.min(1, mag / K_RING);
  } else {
    if (!vesselNear[i]) continue;   // haze between branches: the bare porcelain shows there
    target = (vtype[i] || (dR - dB > 0 ? 1 : 2)) === 1 ? art : vein; al = Math.min(1, mag / K_VESSEL);
    if (target === art) nArt++; else nVein++;
  }
  if (al < ALPHA_FLOOR) continue;   // the faintest tint stays in nothing: the bare porcelain shows there
  put(target, i, bR + dR / al, bG + dG / al, bB + dB / al, al);
}

/* ---------- 7. the organ atlas (shelf-packed, tight) ---------- */
const PAD = 2;
const pieces = organs.map((o, k) => {
  const buf = organBufs[k]; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (buf[(y * W + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { k, name: o.name, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
});
const order = [...pieces].sort((p, q) => q.h - p.h);
const ATLAS_W = 512;
let cx = 0, cy = 0, rowH = 0;
for (const p of order) {
  if (cx + p.w + PAD > ATLAS_W) { cx = 0; cy += rowH + PAD; rowH = 0; }
  p.ax = cx; p.ay = cy; cx += p.w + PAD; rowH = Math.max(rowH, p.h);
}
const atlasH = cy + rowH;
const atlas = Buffer.alloc(ATLAS_W * atlasH * 4);
for (const p of pieces) {
  const buf = organBufs[p.k];
  for (let y = 0; y < p.h; y++) buf.copy(atlas, ((p.ay + y) * ATLAS_W + p.ax) * 4, ((p.y + y) * W + p.x) * 4, ((p.y + y) * W + p.x + p.w) * 4);
}

/* ---------- 8. write ---------- */
/* Where a layer is fully see-through its colour is never seen, so it is filled with a smooth spread of the nearby
   colours (a weighted pyramid); a smooth colour plane costs far less to encode than sharp colour edges against black. */
function bleed(buf, w, h) {
  const n = w * h;
  let lv = { w, h, c: [new Float32Array(n), new Float32Array(n), new Float32Array(n)], k: new Float32Array(n) };
  for (let i = 0; i < n; i++) { const a = buf[i * 4 + 3] / 255; lv.k[i] = a; for (let c = 0; c < 3; c++) lv.c[c][i] = buf[i * 4 + c] * a; }
  const levels = [lv];
  while (lv.w > 1 || lv.h > 1) {
    const nw = Math.ceil(lv.w / 2), nh = Math.ceil(lv.h / 2);
    const nx = { w: nw, h: nh, c: [new Float32Array(nw * nh), new Float32Array(nw * nh), new Float32Array(nw * nh)], k: new Float32Array(nw * nh) };
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const i = y * lv.w + x, j = (y >> 1) * nw + (x >> 1);
      nx.k[j] += lv.k[i]; for (let c = 0; c < 3; c++) nx.c[c][j] += lv.c[c][i];
    }
    levels.push(nx); lv = nx;
  }
  /* back down: each level's colour = its own (where it has weight) blended with the coarser level's, bilinear */
  const col = levels.map((l) => [new Float32Array(l.w * l.h), new Float32Array(l.w * l.h), new Float32Array(l.w * l.h)]);
  { const t = levels.at(-1); for (let c = 0; c < 3; c++) col.at(-1)[c][0] = t.k[0] > 0 ? t.c[c][0] / t.k[0] : 128; }
  for (let li = levels.length - 2; li >= 0; li--) {
    const l = levels[li], cl = levels[li + 1], cc = col[li + 1];
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const i = y * l.w + x;
      const fx = clamp((x + 0.5) / 2 - 0.5, 0, cl.w - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, cl.h - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(cl.w - 1, x0 + 1), y1 = Math.min(cl.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
      const wgt = Math.min(1, l.k[i]);
      for (let c = 0; c < 3; c++) {
        const C = cc[c];
        const up = (C[y0 * cl.w + x0] * (1 - tx) + C[y0 * cl.w + x1] * tx) * (1 - ty) + (C[y1 * cl.w + x0] * (1 - tx) + C[y1 * cl.w + x1] * tx) * ty;
        const own = l.k[i] > 0 ? l.c[c][i] / l.k[i] : up;
        col[li][c][i] = own * wgt + up * (1 - wgt);
      }
    }
  }
  for (let i = 0; i < n; i++) if (buf[i * 4 + 3] === 0) for (let c = 0; c < 3; c++) buf[i * 4 + c] = Math.round(clamp(col[0][c][i], 0, 255));
}
bleed(bare, W, H); bleed(art, W, H); bleed(vein, W, H); bleed(atlas, ATLAS_W, atlasH);
await mkdir(outDir, { recursive: true });
const png = (buf, w, h, file) => sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(outDir, file));
await png(bare, W, H, 'body-bare.png');
await png(art, W, H, 'body-arteries.png');
await png(vein, W, H, 'body-veins.png');
await png(atlas, ATLAS_W, atlasH, 'body-organs.png');

let cx0 = W, cy0 = H, cx1 = 0, cy1 = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (A[y * W + x] > 0.5) { if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y; }
const fx = (x) => +(x / W).toFixed(4), fy = (y) => +(y / H).toFixed(4);
const organsJson = {
  atlas: { file: 'body-organs.png', w: ATLAS_W, h: atlasH },
  figure: { w: W, h: H },
  organs: pieces.map((p) => ({
    name: p.name,
    atlas: { x: p.ax, y: p.ay, w: p.w, h: p.h },
    rect: { x: fx(p.x), y: fy(p.y), w: fx(p.w), h: fy(p.h) },
    centre: { x: fx(organs[p.k].centroid[0]), y: fy(organs[p.k].centroid[1]) },
  })),
};
/* label anchors: the organ's left-most and right-most solid point at its centre height, 4 px inside the outline */
function anchors(o) {
  const yc = Math.round(o.centroid[1]); let xl = -1, xr = -1;
  for (let x = 0; x < W; x++) if (o.cov[yc * W + x] >= 1) { if (xl < 0) xl = x; xr = x; }
  return { left: { x: fx(xl + 4), y: fy(yc) }, right: { x: fx(xr - 4), y: fy(yc) } };
}
const heart = organs.find((o) => o.name === 'heart');
const womb = organs.find((o) => o.name === 'womb');
let headTop = H; for (let y = 0; y < H && headTop === H; y++) for (let x = Math.round(W * 0.4); x < W * 0.6; x++) if (A[y * W + x] > 0.5) { headTop = y; break; }
const meta = {
  source: path.basename(src),
  figure: { w: W, h: H },
  content: { x: fx(cx0), y: fy(cy0), w: fx(cx1 - cx0 + 1), h: fy(cy1 - cy0 + 1) },
  heart: heart ? { x: fx(heart.centroid[0]), y: fy(heart.centroid[1]) } : null,
  pelvis: womb ? { x: 0.5, y: fy(womb.centroid[1]) } : { x: 0.5, y: 0.72 },
  headTop: { x: 0.5, y: fy(headTop) },
  /* the phone crop of chunk 04 (head to just below the womb, most of the hands cut), as fractions of this figure:
     drawn by clipping the same files (nothing downloads twice) */
  /* where the picture cuts the figure (body v3 runs off the bottom edge at mid-thigh): fade it to the ground from
     fadeStart (fraction of the height) to the bottom, so the straight cut never shows. It starts just below the lowest
     hand and organ, so nothing of either fades. 1 = the figure has its own finished base (v2b). */
  fadeStart: (() => {
    if (cy1 < H - 3) return 1;
    const cw = cx1 - cx0 + 1; let low = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if ((x < cx0 + 0.18 * cw || x > cx1 - 0.18 * cw) && A[y * W + x] > 0.5) low = Math.max(low, y);
    }
    for (const o of organs) low = Math.max(low, o.box[3]);
    return +Math.min(0.97, (low + 0.012 * H) / H).toFixed(3);
  })(),
  phoneCrop: { x: fx((cx0 + cx1 + 1) / 2 - 0.4 * W), y: 0, w: 0.8, h: 0.97 },   // the whole figure with its arms and hands, less the empty sides
  labels: Object.fromEntries(organs.map((o) => [o.name, { doctor: o.doctor, centre: { x: fx(o.centroid[0]), y: fy(o.centroid[1]) }, ...anchors(o) }])),
  layers: ['body-bare.png', 'body-organs.png', 'body-arteries.png', 'body-veins.png'],
};
await writeFile(path.join(outDir, 'body-organs.json'), JSON.stringify(organsJson, null, 2) + '\n');
await writeFile(path.join(outDir, 'body-meta.json'), JSON.stringify(meta, null, 2) + '\n');

/* ---------- 9. proof: the stack against the source ---------- */
const comp = new Float32Array(N * 3);
function over(buf, i, x, y) {
  const a = buf[i * 4 + 3] / 255; if (!a) return;
  for (let c = 0; c < 3; c++) comp[i * 3 + c] = buf[i * 4 + c] * a + comp[i * 3 + c] * (1 - a);
}
let sumAbs = 0, over2 = 0, nFig = 0;
const organAt = new Int32Array(N).fill(-1);
for (const p of pieces) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) organAt[(p.y + y) * W + p.x + x] = p.k;
for (let i = 0; i < N; i++) {
  comp[i * 3] = GR[i]; comp[i * 3 + 1] = GG[i]; comp[i * 3 + 2] = GB[i];
  over(bare, i);
  for (const p of pieces) { /* organs (pieces may overlap only at soft edges) */
    const x = i % W, y = (i / W) | 0;
    if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) over(organBufs[p.k], i);
  }
  over(art, i); over(vein, i);
  if (A[i] > 0) {
    nFig++;
    let worst = 0;
    for (let c = 0; c < 3; c++) { const d = Math.abs(comp[i * 3 + c] - data[i * 3 + c]); sumAbs += d; worst = Math.max(worst, d); }
    if (worst > 255 * 0.02) over2++;
  }
}
const meanPct = (sumAbs / (nFig * 3) / 255) * 100;
console.log(`figure ${W}×${H}; arteries ${nArt} px, veins ${nVein} px; organs ${pieces.map((p) => `${p.name} ${p.w}×${p.h}`).join(', ')}`);
console.log(`stack vs source over the figure: mean difference ${meanPct.toFixed(3)}%, pixels off by more than 2% ${((over2 / nFig) * 100).toFixed(3)}%`);

if (proofDir) {
  await mkdir(proofDir, { recursive: true });
  const bareImg = sharp(bare, { raw: { width: W, height: H, channels: 4 } });
  for (const [name, bgc] of [['day', '#FAF7F2'], ['night', '#080B1D']]) {
    await bareImg.clone().flatten({ background: bgc }).jpeg({ quality: 85 }).toFile(path.join(proofDir, `bare-${name}.jpg`));
  }
  const compBuf = Buffer.from(Uint8ClampedArray.from(comp, (v) => Math.round(v)));
  await sharp(compBuf, { raw: { width: W, height: H, channels: 3 } }).png().toFile(path.join(proofDir, 'stack.png'));
  /* sizes as the site would serve them: colour and alpha resized separately (a premultiplied resize would turn the
     smooth colour under the see-through parts back into black edges, about 40% larger), AVIF 4:2:0, effort 6 */
  const sizes = {};
  for (const f of ['body-bare.png', 'body-arteries.png', 'body-veins.png', 'body-organs.png']) {
    sizes[f] = {};
    const file = path.join(outDir, f); const m = await sharp(file).metadata();
    for (const h of [1536, 1024, 768]) {
      const w = Math.round((m.width * h) / H), hh = Math.round((m.height * h) / H);
      const rgb = await sharp(file).removeAlpha().resize(w, hh).raw().toBuffer({ resolveWithObject: true });
      const al = await sharp(file).extractChannel(3).resize(w, hh).raw().toBuffer();
      for (const q of [50, 42]) {
        const buf = await sharp(rgb.data, { raw: rgb.info }).joinChannel(al, { raw: { width: w, height: hh, channels: 1 } })
          .avif({ quality: q, effort: 6, chromaSubsampling: '4:2:0' }).toBuffer();
        sizes[f][`${h}px q${q}`] = +(buf.length / 1024).toFixed(1);
      }
    }
  }
  console.log('AVIF KB by figure height and quality:', JSON.stringify(sizes, null, 1));
  await writeFile(path.join(proofDir, 'sizes.json'), JSON.stringify({ meanPct, over2Pct: (over2 / nFig) * 100, sizes }, null, 2));
}
