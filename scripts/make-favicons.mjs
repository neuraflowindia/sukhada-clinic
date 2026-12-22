// make-favicons.mjs — makes the raster icons from the clinic's mark (public/favicon.svg). Run from the project folder
// after the mark changes:  node scripts/make-favicons.mjs
// Writes public/favicon.ico (16, 32 and 48 px, PNG inside the icon file), public/apple-touch-icon.png (180 px) and
// public/assets/mail/mark-96.png (96 px), the mark at the top of every booking email: the booking system always asks
// for it at that address, so the name and the place stay.
// The raster icons sit on a chart-white tile, because a browser tab or a phone's home screen may be light or dark
// and a .ico or .png cannot follow the device's dark setting the way the SVG does.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.resolve(here, '..', 'public');
const svg = (await readFile(path.join(pub, 'favicon.svg'), 'utf8'))
  .replace(/@media \(prefers-color-scheme: dark\)[^}]*\{[^}]*\}[^}]*\}/, ''); // the day colours only

/** The mark on a chart-white rounded tile; `inset` is the share of the tile left round the mark. */
async function tile(size, inset, radius) {
  const inner = Math.round(size * (1 - 2 * inset));
  const mark = await sharp(Buffer.from(svg), { density: Math.max(72, (inner / 28) * 72 * 2) }).resize(inner, inner).png().toBuffer();
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#EBEFF0"/></svg>`);
  const off = Math.round((size - inner) / 2);
  return sharp(bg).composite([{ input: mark, left: off, top: off }]).png({ compressionLevel: 9 }).toBuffer();
}

/* favicon.ico: PNG images inside the ICO container (every current browser reads them) */
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((s) => tile(s, s <= 16 ? 0.02 : 0.06, Math.round(s * 0.22))));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
await writeFile(path.join(pub, 'favicon.ico'), Buffer.concat([header, ...pngs]));

/* apple-touch-icon: full bleed (the phone rounds the corners itself), the mark at about 62% */
await writeFile(path.join(pub, 'apple-touch-icon.png'), await tile(180, 0.19, 0));

/* the emails' mark: shown at 40 px on the email's own light page, so it needs its tile in a dark mail app too */
await mkdir(path.join(pub, 'assets', 'mail'), { recursive: true });
await writeFile(path.join(pub, 'assets', 'mail', 'mark-96.png'), await tile(96, 0.14, 22));
console.log('favicon.ico (16, 32, 48), apple-touch-icon.png (180) and assets/mail/mark-96.png (96) written');
