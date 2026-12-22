// make-images.mjs — makes every picture the site serves from its sources, before `astro dev`, `astro build` and
// `astro check` (package.json predev / prebuild / precheck), so no image function runs on the server and no original
// PNG is shipped. Run by hand from the project folder with `npm run images`.
//
// Sources (kept in git):  src/assets/plates/<key>.png          colour plates (transparent)
//                         src/assets/plate-shadows/<key>.webp  baked shadows (scripts/make-plate-shadows.mjs)
//                         src/assets/portraits/<key>.(jpg|png|webp)  real portraits, when they arrive
//                         src/assets/certificates/<key>.(jpg|png|webp)  photographs of the doctors' certificates, when they arrive
//                         src/assets/desk/<key>.(png|webp)     a doctor's desk: the room and its things (scripts/make-desk-layers.mjs)
//                         src/assets/tray/<key>.png            the three instruments and their tray (0003-generated-assets/…/processed/cut-tray.py)
//                         src/assets/body/<key>.png            the body figure's layers and organ atlas (scripts/make-body-layers.mjs)
// Outputs (built, not in git):
//   public/img/plates/<key>.<hash>.<width>.(avif|webp)    widths 128, 256, 512, 1024 (and 1536 for the hero's two signs),
//                                                          never wider than the source
//   public/img/plates/shadows/<key>.<hash>.webp            the shadow (a CSS mask: one file, no srcset)
//   public/img/portraits/<key>.<hash>.<width>.(avif|webp)
//   public/img/certificates/<key>.<hash>.<width>.(avif|webp)   also 1536: the certificate opens large
//   public/img/desk/<key>.<hash>.<width>.(avif|webp)       and public/img/tray/ in the same way
//   public/img/body/<key>.<hash>.<width>.(avif|webp)       the bare figure and the atlas at the 768- and 1024-tall sizes, the
//                                                          vessels at 768 tall only (colour and alpha resized separately)
//   src/generated/images.json                               the manifest the Plate and PortraitFrame components read
// <hash> is taken from the source's bytes and the encoding settings, so a changed source gets new names (safe to cache
// for ever) and an unchanged one is skipped: a file is made only when it is missing or older than its source.
// Files from older sources are removed from the output folders.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (...p) => path.join(root, ...p);
const THUMB = 128;   // a problem's picture in a row (52 to 64 px wide on the page)
const WIDTHS = [256, 512, 1024];
const HERO = new Set(['stethoscope', 'uterus-bisque']);   // the hero's two objects (D-035/D-037: the stethoscope and the bisque womb model): also 1536
const ENC = { avif: { quality: 58, effort: 4 }, webp: { quality: 82, alphaQuality: 90, effort: 5 } };
const VERSION = 'v1';

const exists = async (p) => { try { return await stat(p); } catch { return null; } };
const hashOf = (buf, extra) => createHash('sha1').update(buf).update(VERSION + JSON.stringify(ENC) + extra).digest('hex').slice(0, 10);
async function list(dir, re) { try { return (await readdir(dir)).filter((f) => re.test(f)).sort(); } catch { return []; } }
function widthsFor(srcW, wanted) {
  const ok = wanted.filter((w) => w <= srcW);
  if (!ok.length || ok[ok.length - 1] < Math.min(srcW, wanted[wanted.length - 1])) ok.push(srcW);
  return [...new Set(ok)].sort((a, b) => a - b);
}
let made = 0, kept = 0;
async function ensure(out, srcStat, make) {
  const o = await exists(out);
  if (o && o.mtimeMs >= srcStat.mtimeMs) { kept++; return; }
  await make(out); made++;
}

/** One picture set: AVIF and WebP at each width. Returns its manifest entry. */
async function pictureSet(srcPath, key, outDir, urlDir, wanted) {
  const buf = await readFile(srcPath);
  const s = await stat(srcPath);
  const meta = await sharp(buf).metadata();
  const hash = hashOf(buf, wanted.join(','));
  const widths = widthsFor(meta.width, wanted);
  const entry = { w: meta.width, h: meta.height, widths, avif: {}, webp: {} };
  for (const w of widths) {
    for (const fmt of ['avif', 'webp']) {
      const name = `${key}.${hash}.${w}.${fmt}`;
      entry[fmt][w] = `${urlDir}/${name}`;
      await ensure(path.join(outDir, name), s, (out) => sharp(buf).resize({ width: w })[fmt](ENC[fmt]).toFile(out));
    }
  }
  return { entry, files: widths.flatMap((w) => ['avif', 'webp'].map((f) => `${key}.${hash}.${w}.${f}`)) };
}

/** Removes the files of older sources from an output folder (only files this script makes). */
async function prune(dir, keep) {
  for (const f of await list(dir, /\.[0-9a-f]{10}\.(\d+\.)?(avif|webp)$/)) if (!keep.has(f)) await rm(path.join(dir, f));
}

const manifest = { plates: {}, shadows: {}, portraits: {}, certificates: {}, desk: {}, tray: {}, body: {} };

/* plates */
const plateOut = rel('public/img/plates');
await mkdir(plateOut, { recursive: true });
const plateFiles = new Set();
for (const f of await list(rel('src/assets/plates'), /\.png$/)) {
  const key = f.replace(/\.png$/, '');
  const wanted = [THUMB, ...WIDTHS, ...(HERO.has(key) ? [1536] : [])];
  const { entry, files } = await pictureSet(rel('src/assets/plates', f), key, plateOut, '/img/plates', wanted);
  manifest.plates[key] = entry;
  files.forEach((x) => plateFiles.add(x));
}
await prune(plateOut, plateFiles);

/* shadows: already small WebP files; copied under a content name */
const shadowOut = rel('public/img/plates/shadows');
await mkdir(shadowOut, { recursive: true });
const shadowFiles = new Set();
for (const f of await list(rel('src/assets/plate-shadows'), /\.webp$/)) {
  const key = f.replace(/\.webp$/, '');
  const src = rel('src/assets/plate-shadows', f);
  const buf = await readFile(src);
  const name = `${key}.${hashOf(buf, 'shadow')}.webp`;
  await ensure(path.join(shadowOut, name), await stat(src), (out) => writeFile(out, buf));
  manifest.shadows[key] = `/img/plates/shadows/${name}`;
  shadowFiles.add(name);
}
await prune(shadowOut, shadowFiles);

/* photographs (none yet: designed frames stand until the real ones come): the doctors' portraits and their certificates */
for (const [kind, widths] of [['portraits', WIDTHS], ['certificates', [...WIDTHS, 1536]]]) {
  const from = rel('src/assets', kind);
  const photos = await list(from, /\.(jpe?g|png|webp)$/i);
  if (!photos.length) continue;
  const out = rel('public/img', kind);
  await mkdir(out, { recursive: true });
  const keep = new Set();
  for (const f of photos) {
    const key = f.replace(/\.[^.]+$/, '');
    const { entry, files } = await pictureSet(path.join(from, f), key, out, `/img/${kind}`, widths);
    manifest[kind][key] = entry;
    files.forEach((x) => keep.add(x));
  }
  await prune(out, keep);
}

/* a doctor's desk (chunk 07 §5.1; scripts/make-desk-layers.mjs): the room, wide and with little detail, and the things set down on it */
const DESK_WIDTHS = { 'desk-room': [1400, 2100], 'desk-room-phone': [860], 'desk-light': [420], 'desk-plate': [280, 558], 'desk-meter': [180, 303], 'desk-pad': [220, 384], 'desk-stethoscope': [240, 422] };
/* the condition page's three instruments on their tray (chunk 08 §4.1), cut apart in the same way */
const TRAY_WIDTHS = { tray: [700, 1349], 'tray-gauge': [440, 862], 'tray-meter': [210, 409], 'tray-thermometer': [350, 693] };
for (const [kind, sizes] of [['desk', DESK_WIDTHS], ['tray', TRAY_WIDTHS]]) {
  const out = rel('public/img', kind);
  await mkdir(out, { recursive: true });
  const keep = new Set();
  for (const f of await list(rel('src/assets', kind), /\.(png|webp)$/)) {
    const key = f.replace(/\.[^.]+$/, '');
    const { entry, files } = await pictureSet(rel('src/assets', kind, f), key, out, `/img/${kind}`, sizes[key] ?? WIDTHS);
    manifest[kind][key] = entry;
    files.forEach((x) => keep.add(x));
  }
  await prune(out, keep);
}

/* the body figure's layers (chunk 05 §7.2, §10.1; scripts/make-body-layers.mjs): the bare figure, the two vessel layers
   and the organ atlas. Their colour under the see-through parts is a smooth spread (it encodes far smaller than black
   edges), and sharp's ordinary resize premultiplies alpha, which would undo it: so colour and alpha are resized
   separately and joined again. Widths follow the figure's height: the bare figure and the atlas at the 1024- and
   768-tall sizes; the vessels only at 768 tall on every screen (quieter by design, and inside their 60 KB budget). */
const BODY_ENC = { avif: { quality: 50, effort: 9, chromaSubsampling: '4:2:0' }, webp: { quality: 82, alphaQuality: 90, effort: 5 } };
const VESSEL_QUALITY = 38;   // AVIF, the two vessel layers: thin lines, looked at against 50 side by side, no difference at their size
const BODY_HEIGHTS = { 'body-bare': [768, 1024], 'body-organs': [768, 1024], 'body-arteries': [768], 'body-veins': [768] };
const BODY_FIGURE_H = 1536;   // the layers' canvas height; the atlas scales with the figure
async function bodySet(srcPath, key, outDir, urlDir) {
  const buf = await readFile(srcPath);
  const s = await stat(srcPath);
  const meta = await sharp(buf).metadata();
  const widths = [...new Set((BODY_HEIGHTS[key] ?? [768, 1024]).map((h) => Math.round((meta.width * h) / BODY_FIGURE_H)))].sort((a, b) => a - b);
  const enc = /arteries|veins/.test(key) ? { ...BODY_ENC, avif: { ...BODY_ENC.avif, quality: VESSEL_QUALITY } } : BODY_ENC;
  const hash = createHash('sha1').update(buf).update(VERSION + 'body2' + JSON.stringify(enc) + widths.join(',')).digest('hex').slice(0, 10);
  const entry = { w: meta.width, h: meta.height, widths, avif: {}, webp: {} };
  for (const w of widths) {
    const h = Math.round((meta.height * w) / meta.width);
    for (const fmt of ['avif', 'webp']) {
      const name = `${key}.${hash}.${w}.${fmt}`;
      entry[fmt][w] = `${urlDir}/${name}`;
      await ensure(path.join(outDir, name), s, async (out) => {
        const rgb = await sharp(buf).removeAlpha().resize(w, h).raw().toBuffer({ resolveWithObject: true });
        const alpha = await sharp(buf).extractChannel(3).resize(w, h).raw().toBuffer();
        await sharp(rgb.data, { raw: { width: w, height: h, channels: 3 } }).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })[fmt](enc[fmt]).toFile(out); // not rgb.info: its premultiplied flag would divide the colour by the blue channel
      });
    }
  }
  return { entry, files: widths.flatMap((w) => ['avif', 'webp'].map((f) => `${key}.${hash}.${w}.${f}`)) };
}
const bodyOut = rel('public/img/body');
await mkdir(bodyOut, { recursive: true });
const bodyFiles = new Set();
for (const f of await list(rel('src/assets/body'), /\.png$/)) {
  const key = f.replace(/\.png$/, '');
  const { entry, files } = await bodySet(rel('src/assets/body', f), key, bodyOut, '/img/body');
  manifest.body[key] = entry;
  files.forEach((x) => bodyFiles.add(x));
}
await prune(bodyOut, bodyFiles);

/* the manifest (written only when it changes, so the dev server does not reload for nothing) */
await mkdir(rel('src/generated'), { recursive: true });
const manifestPath = rel('src/generated/images.json');
const text = JSON.stringify(manifest, null, 1) + '\n';
const old = await readFile(manifestPath, 'utf8').catch(() => '');
if (old !== text) await writeFile(manifestPath, text);
console.log(`images: ${made} made, ${kept} up to date (${Object.keys(manifest.plates).length} plates, ${Object.keys(manifest.shadows).length} shadows, ${Object.keys(manifest.portraits).length} portraits)`);
