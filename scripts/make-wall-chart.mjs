/* make-wall-chart.mjs: a one-off tool (not part of dev or build). The framed chart on the wall behind Dr. Sanjay's desk
   (components/doctor/DoctorHead): the porcelain body of Home, as one small picture on the chart's own cream paper. It lays
   the figure's layers (src/assets/body: the bare figure, the organs from their atlas, the arteries, the veins) over each
   other, head to hips with both arms, on a sheet wider than it is tall, as a clinic's chart hangs, and writes
   src/assets/desk/wall-chart.webp. The frame and its glass are CSS.
   Run from the website folder when the figure's layers change:  node scripts/make-wall-chart.mjs */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (p) => fileURLToPath(new URL(`../src/assets/${p}`, import.meta.url));
const map = JSON.parse(readFileSync(at('body/body-organs.json'), 'utf8'));
const { w: W, h: H } = map.figure;
/** his wall: the organs he treats, without the womb and the ovaries */
const organs = map.organs.filter((o) => !/^(womb|uterus|ovary)/.test(o.name));
const pieces = await Promise.all(organs.map(async (o) => ({
  input: await sharp(at('body/body-organs.png')).extract({ left: o.atlas.x, top: o.atlas.y, width: o.atlas.w, height: o.atlas.h })
    .resize(Math.round(o.rect.w * W), Math.round(o.rect.h * H), { fit: 'fill' }).toBuffer(),
  left: Math.round(o.rect.x * W), top: Math.round(o.rect.y * H),
})));
const figure = await sharp(at('body/body-bare.png')).composite([...pieces, { input: at('body/body-arteries.png') }, { input: at('body/body-veins.png') }]).png().toBuffer();

/* the part that hangs on the wall: head to hips, on paper, with the figure's own soft shadow */
const SHEET = { width: 1270, height: 1012 }, TOP = 46, LEFT = Math.round((SHEET.width - W) / 2);
const part = await sharp(figure).extract({ left: 0, top: 0, width: W, height: SHEET.height - TOP }).png().toBuffer();
const shade = await sharp(part).extractChannel('alpha').blur(16).toBuffer();
const shadow = await sharp({ create: { width: W, height: SHEET.height - TOP, channels: 3, background: '#4A3A22' } }).joinChannel(await sharp(shade).linear(0.3, 0).toBuffer())
  .extract({ left: 0, top: 0, width: W, height: SHEET.height - TOP - 12 }).png().toBuffer();
const paper = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}" height="${SHEET.height}"><defs><radialGradient id="p" cx="0.32" cy="0.16" r="1.1"><stop offset="0" stop-color="#FFFCF4"/><stop offset="0.55" stop-color="#F7EFDE"/><stop offset="1" stop-color="#E9DCC2"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`);
const whole = await sharp(paper).composite([{ input: shadow, left: LEFT + 8, top: TOP + 12 }, { input: part, left: LEFT, top: TOP }]).png().toBuffer();
await sharp(whole).resize(920).webp({ quality: 88 }).toFile(at('desk/wall-chart.webp'));
console.log('desk/wall-chart.webp', (await sharp(at('desk/wall-chart.webp')).metadata()).height);
