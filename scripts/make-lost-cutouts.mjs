// make-lost-cutouts.mjs — the "wrong address" page's scene (templates/NotFound.astro), cut out of one picture: a porcelain figure
// before an empty picture frame on a navy wall. The page builds the wall itself, so the frame can be as wide as its words and the
// figure can stand where a phone or a laptop has room for it. Run by hand after the picture changes:
//   node scripts/make-lost-cutouts.mjs
// Reads the project's 0003-generated-assets/00000-ai-images/lost-frame-v1.webp; writes src/assets/lost/ (kept in git), which
// make-images.mjs then serves like any other folder:
//   gold-frame.webp  the frame alone, cut to its outer edge: the page lays it as a border image, its corners EDGE px
//   hook.webp        one of the two hooks the missing picture hung on
//   onlooker.webp    the figure, from the crown of the head to above the waist, its grey warmed to the cream of the first-aid figures
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const SOURCE = at('../../../0003-generated-assets/00000-ai-images/lost-frame-v1.webp');
const OUT = at('../src/assets/lost/');
const EDGE = 24;   // how thick the frame's gold is, with its rim (NotFound.astro slices the picture there)
/** left, top, width, height in the source */
const CUTS = { 'gold-frame': [194, 207, 616, 829], hook: [330, 276, 28, 50], onlooker: [904, 208, 480, 722] };

/** the figure's porcelain, lifted out of the grey and a touch warmer: a curve, then red, green, blue */
const TONE = { onlooker: { curve: 0.78, tint: [1.025, 1, 0.965] } };
const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

for (const [name, [left, top, w, h]] of Object.entries(CUTS)) {
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((top + y) * info.width + left + x) * 3, o = (y * w + x) * 4;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    /* the wall is blue (red far under blue), the porcelain and the gold are warm: how warm a point is says how much of it is wall */
    let a = smooth((r - b + 34) / 44);
    if (name === 'gold-frame' && x >= EDGE && x < w - EDGE && y >= EDGE && y < h - EDGE) a = 0;
    /* take the wall's blue out of the half-covered edge */
    const wall = [30, 42, 80], tone = TONE[name];
    const clean = (c, k) => {
      const own = Math.min(255, a > 0.02 ? Math.max(0, (c - (1 - a) * wall[k]) / a) : c);
      return tone ? Math.min(255, 255 * (own / 255) ** tone.curve * tone.tint[k]) : own;
    };
    out[o] = clean(r, 0); out[o + 1] = clean(g, 1); out[o + 2] = clean(b, 2); out[o + 3] = Math.round(a * 255);
  }
  const file = `${OUT}${name}.webp`;
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 92, alphaQuality: 96, effort: 6 }).toFile(file);
  console.log('make-lost-cutouts:', name, `${w} × ${h}`);
}
