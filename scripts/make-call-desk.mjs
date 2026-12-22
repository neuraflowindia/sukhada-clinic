/* make-call-desk.mjs — a one-off tool (not part of dev or build): what the phone shows in "When a video visit may be enough" on
   Visit us (components/visit/VideoVisits): the doctor's own desk as her phone's upright screen would frame it.
   Run from the website folder, then `npm run images`:
     node scripts/make-call-desk.mjs [folder with the pictures]
   Default folder: the project folder's 0003-generated-assets/00000-ai-images/. Reads desk-physician-v2 and desk-gynaecologist-v1,
   takes the upright piece with the nameplate, and carries the plain wall above it further up (its own top rows, stretched).
   Writes src/assets/visit/call-<role>.webp and call-meta.json (the nameplate's face, in shares of the picture). */
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pics = path.resolve(process.argv[2] ?? path.join(site, '../../0003-generated-assets/00000-ai-images'));
const out = path.join(site, 'src/assets/visit');
await mkdir(out, { recursive: true });

/* x, w: the piece; wall: how many rows from the top are only wall; face: the nameplate's face (desk-meta.json, gynaecologist-meta.json) */
const DESKS = {
  physician: { file: 'desk-physician-v2.png', x: 440, w: 760, wall: 380, face: { x: 496, y: 452, w: 484, h: 108 } },
  gynaecologist: { file: 'desk-gynaecologist-v1.webp', x: 664, w: 760, wall: 380, face: { x: 728, y: 456, w: 606, h: 122 } },
};
const FOOT = 1010, TALL = 2.06;   // the picture ends just under the desk's front edge; the screen is 2.06 times as tall as wide
const meta = {};
for (const [role, d] of Object.entries(DESKS)) {
  const src = path.join(pics, d.file), H = Math.round(d.w * TALL), more = H - FOOT;
  const wall = await sharp(src).removeAlpha().extract({ left: d.x, top: 0, width: d.w, height: d.wall }).resize(d.w, d.wall + more, { fit: 'fill', kernel: 'cubic' }).toBuffer();
  const rest = await sharp(src).removeAlpha().extract({ left: d.x, top: d.wall, width: d.w, height: FOOT - d.wall }).toBuffer();
  await sharp({ create: { width: d.w, height: H, channels: 3, background: '#ccc' } })
    .composite([{ input: wall, left: 0, top: 0 }, { input: rest, left: 0, top: d.wall + more }])
    .webp({ quality: 93, effort: 5 }).toFile(path.join(out, `call-${role}.webp`));
  const pct = (n, of) => +((n / of) * 100).toFixed(2);
  meta[role] = { w: d.w, h: H, face: { x: pct(d.face.x - d.x, d.w), y: pct(d.face.y + more, H), w: pct(d.face.w, d.w), h: pct(d.face.h, H) } };
  console.log(`call-${role}`, d.w, '×', H);
}
await writeFile(path.join(out, 'call-meta.json'), JSON.stringify(meta, null, 1) + '\n');
