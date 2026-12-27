/* make-checkup-prints.mjs — a one-off tool (not part of dev or build): prints on the blank papers of the check-up tray, so that no
   card on the page looks unfinished. Run from the website folder:
     node scripts/make-checkup-prints.mjs <folder with the blank card.webp, vials.webp and case.webp>
   (the blank ones are in git's history of src/assets/checkup, before 27 December 2026).
   Writes src/assets/checkup/:
     risk.webp    the card with a dial of heart risk, its needle on low
     clock.webp   the card with a clock face drawn in pencil, ten past eleven: one of the simple tasks of a memory test
     vials.webp   the tent card behind the vials, with a syringe on it
     case.webp    the bag for home samples, with the clinic's mark on its label (components/ui/Mark.astro)
   The ink takes the paper's own light and grain (multiply), and what lies over the paper (the pencil) stays above it.
   After it: node scripts/make-checkup-shadows.mjs. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'src/assets/checkup');
const blank = process.argv[2];
if (!blank) throw new Error('the folder with the blank pictures is missing');

const NAVY = '#2B3D70', PENCIL = '#3C4C7E';
const arc = (r, from, to) => {
  const at = (deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(' ');
  return `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`;
};

/* the card lies turned by 8 degrees; both drawings stand clear of the pencil */
const risk = `<g transform="translate(330 342) rotate(-8)" fill="none" stroke-width="54">
  <path d="${arc(186, 180, 236)}" stroke="#6F9B7E"/><path d="${arc(186, 241, 299)}" stroke="#DDB457"/><path d="${arc(186, 304, 360)}" stroke="#BF5058"/>
  <path d="M0 0L-128 -86" stroke="${NAVY}" stroke-width="15" stroke-linecap="round"/><circle r="25" fill="${NAVY}" stroke="none"/><circle r="8" fill="#F2E4D6" stroke="none"/></g>`;
const clock = `<g transform="translate(318 278) rotate(-8)" fill="none" stroke="${PENCIL}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
  <path d="M20 -168C-62 -178 -146 -118 -160 -34C-176 66 -108 156 -8 164C92 172 166 100 168 6C170 -88 104 -160 4 -166"/>
  <path d="M-23 -132L-13 -140V-104M4 -132C6 -144 28 -144 27 -129C26 -119 12 -113 5 -104H30" stroke-width="8"/>
  <path d="M116 -20C122 -28 140 -26 138 -14C137 -6 129 -4 123 -4C131 -4 141 0 140 10C138 22 120 23 114 14" stroke-width="8"/>
  <path d="M10 102C-6 106 -13 122 -9 133C-4 145 15 142 15 129C15 118 0 116 -8 126" stroke-width="8"/>
  <path d="M-117 -6C-124 5 -141 1 -140 -10C-139 -22 -119 -23 -117 -9C-116 4 -121 16 -128 21" stroke-width="8"/>
  <path d="M62 -128L70 -112M112 -76L99 -67M112 74L99 66M68 122L60 109M-64 124L-57 110M-112 78L-99 69M-112 -74L-99 -66M-66 -122L-58 -109" stroke-width="7"/>
  <path d="M2 2L-46 -66" stroke-width="12"/><path d="M2 2L82 -52" stroke-width="10"/><circle cx="2" cy="2" r="9" fill="${PENCIL}" stroke="none"/></g>`;
const syringe = `<g transform="translate(400 108) rotate(2)" fill="none" stroke="${NAVY}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-116 0H-182M-182 -30V30" /><rect x="-116" y="-33" width="196" height="66" rx="10"/><path d="M-116 -52V52M80 -15H100V15H80M100 0H176"/>
  <rect x="-100" y="-17" width="92" height="34" rx="3" fill="#C5535A" stroke="none"/><path d="M22 -30V-10M50 -30V-10" stroke-width="9"/></g>`;
const mark = `<g transform="translate(289 762) skewY(10) scale(3.5) translate(-10.2 -15)" fill="none" stroke="${NAVY}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
  <path d="M10.2 22.8C5 19.6 2 16.1 2 12.1 2 9.3 4 7.2 6.6 7.2c1.6 0 2.9.8 3.6 2.1.7-1.3 2-2.1 3.6-2.1 2.6 0 4.6 2.1 4.6 4.9 0 4-3 7.5-8.2 10.7z"/><path d="M10.2 11.9v6.2M7.1 15h6.2"/></g>`;

for (const [from, to, drawing] of [['card', 'risk', risk], ['card', 'clock', clock], ['vials', 'vials', syringe], ['case', 'case', mark]]) {
  const base = sharp(path.join(blank, `${from}.webp`));
  const { width, height } = await base.metadata();
  const ink = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${drawing}</svg>`);
  const picture = await base.composite([{ input: await sharp(ink).blur(0.6).png().toBuffer(), blend: 'multiply' }]).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toBuffer();
  await sharp(picture).toFile(path.join(OUT, `${to}.webp`));
  console.log(`${to}.webp`, width, '×', height, Math.round(picture.length / 1024), 'KB');
}
