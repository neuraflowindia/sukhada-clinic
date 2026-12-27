// make-question-things.mjs — three of the small things on the page /questions (src/assets/reception/):
//   bubble.webp        "Most asked": a navy enamel speech bubble with a gold question mark
//   phone-112.webp     "Emergencies": a phone, upright, its screen red, calling 112
//   curtain-half.webp  "Your privacy": the curtain of src/assets/promises/curtain.webp, drawn half way along its rail
// The first two are drawn here (SVG, the site's own letters) in the light of the other things: from the upper left, satin faces,
// a thin gold edge. The third is made from the picture that Our doctors shows closed.
//
//   node scripts/make-question-things.mjs          then: node scripts/make-images.mjs
// It needs `playwright-core` and a Chromium, as make-og.mjs does (PLAYWRIGHT_CORE, CHROME_PATH). Nothing here runs in the build.
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = (name) => path.join(root, 'src/assets/reception', name);
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ? new URL(`file://${path.resolve(process.env.PLAYWRIGHT_CORE)}`).href : 'playwright-core');
const font = async (name) => `data:font/woff2;base64,${(await readFile(path.join(root, 'public/fonts', name))).toString('base64')}`;

const defs = `<defs>
  <linearGradient id="navy" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#4C64A8"/><stop offset="0.42" stop-color="#2C4080"/><stop offset="1" stop-color="#1A2950"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3D9A0"/><stop offset="0.35" stop-color="#C9954A"/><stop offset="0.62" stop-color="#EBC680"/><stop offset="1" stop-color="#9C6B2A"/></linearGradient>
  <linearGradient id="letter" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#FBEBC6"/><stop offset="0.55" stop-color="#E6BF78"/><stop offset="1" stop-color="#C08E43"/></linearGradient>
  <linearGradient id="red" x1="0.1" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#D24750"/><stop offset="0.45" stop-color="#B02934"/><stop offset="1" stop-color="#7E1620"/></linearGradient>
  <radialGradient id="sheen" cx="0.28" cy="0.16" r="0.62"><stop offset="0" stop-color="#fff" stop-opacity="0.42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="fine" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
</defs>`;

/* the bubble: its body and its tail are one shape */
const bubbleShape = 'M150 60 H450 A104 104 0 0 1 554 164 V306 A104 104 0 0 1 450 410 H302 L176 528 Q160 542 160 518 V410 H150 A104 104 0 0 1 46 306 V164 A104 104 0 0 1 150 60 Z';
const bubble = `<svg viewBox="0 0 600 600">${defs}<clipPath id="b"><path d="${bubbleShape}"/></clipPath>
  <path d="${bubbleShape}" fill="#121D3B" transform="translate(9 14)"/>
  <path d="${bubbleShape}" fill="url(#navy)"/>
  <g clip-path="url(#b)"><rect width="600" height="600" fill="url(#sheen)"/><path d="${bubbleShape}" fill="none" stroke="#0C1530" stroke-opacity="0.5" stroke-width="26" filter="url(#soft)" transform="translate(-8 -10)"/><path d="${bubbleShape}" fill="none" stroke="#9FB2E6" stroke-opacity="0.75" stroke-width="7" filter="url(#fine)" transform="translate(4 5)"/></g>
  <path d="${bubbleShape}" fill="none" stroke="url(#gold)" stroke-width="6"/>
  <g font-family="Q" font-weight="700" font-size="350" text-anchor="middle"><text x="303" y="357" fill="#0B1430" fill-opacity="0.55" filter="url(#fine)">?</text><text x="299" y="351" fill="url(#letter)">?</text></g></svg>`;

const phone = `<svg viewBox="0 0 600 600">${defs}<g transform="rotate(-7 300 300)"><clipPath id="s"><rect x="160" y="50" width="280" height="488" rx="36"/></clipPath>
  <rect x="140" y="30" width="332" height="544" rx="66" fill="#101A36"/>
  <rect x="132" y="22" width="332" height="544" rx="66" fill="url(#navy)"/>
  <rect x="146" y="36" width="304" height="516" rx="52" fill="#0B1228" stroke="url(#gold)" stroke-width="8"/>
  <g transform="translate(-2 0)"><rect x="160" y="50" width="280" height="488" rx="36" fill="url(#red)"/><g clip-path="url(#s)"><path d="M150 40 H400 L200 330 L150 350 Z" fill="#fff" fill-opacity="0.10"/><rect x="160" y="50" width="280" height="488" fill="url(#sheen)" opacity="0.6"/></g>
  <text x="300" y="272" text-anchor="middle" font-family="N" font-weight="800" font-size="172" letter-spacing="-5" fill="#fff">112</text>
  <circle cx="300" cy="410" r="66" fill="#5C0E17" fill-opacity="0.45" filter="url(#soft)" transform="translate(4 9)"/><circle cx="300" cy="410" r="66" fill="#FFFDF8"/>
  <g transform="translate(262 372) scale(3.16)"><path d="M7.2 3.2 9.3 8 7 9.9c1.2 2.9 3.6 5.300 6.700 6.800l2-2.200 4.900 2.100c-.1 2.700-2 4.600-4.700 4.500C9.300 20.700 3.300 14.700 3 8.100 2.900 5.400 4.700 3.400 7.200 3.200Z" fill="#A8242F"/></g></g></g></svg>`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
const fonts = `@font-face{font-family:Q;src:url(${await font('source-serif-4-roman-latin.woff2')});font-weight:200 900}@font-face{font-family:N;src:url(${await font('atkinson-hyperlegible-next-latin.woff2')});font-weight:200 800}`;
for (const [name, svg] of [['bubble', bubble], ['phone-112', phone]]) {
  await page.setContent(`<style>${fonts}html,body{margin:0;background:transparent}svg{display:block;width:600px;height:600px}</style>${svg}`);
  await page.evaluate(() => Promise.all([document.fonts.load('700 100px Q', '?'), document.fonts.load('800 100px N', '112')]));
  const shot = await page.screenshot({ omitBackground: true });
  await sharp(await sharp(shot).trim({ threshold: 1 }).png().toBuffer()).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(out(`${name}.webp`));
}
await browser.close();

/* the curtain, half drawn: its rings and folds move together to the left, a little wider at the hem; the rail and the posts stay */
{
  const { data, info } = await sharp(path.join(root, 'src/assets/promises/curtain.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, L = 58, R = 782, TOP = 28, HEM = 792;   // the cloth's sides, the rings' top and the hem
  const made = Buffer.from(data), px = (buf, x, y) => buf.subarray((y * W + x) * 4, (y * W + x) * 4 + 4);
  const railAt = 74;                                                       // a column of the rail between two rings
  for (let y = TOP; y < HEM; y++) {
    const down = Math.max(0, (y - 70) / (HEM - 70)), share = 0.47 + 0.05 * down * down, k = 3;
    for (let x = L; x < R; x++) {
      const to = px(made, x, y), at = (x - L) / share;
      const rail = y < 66 ? px(data, railAt, y) : [0, 0, 0, 0];
      let r = 0, g = 0, b = 0, a = 0;
      if (at < R - L) for (let i = 0; i < k; i++) { const p = px(data, Math.min(R, Math.round(L + at + (i / k) / share)), y), w = p[3] / 255 / k; r += p[0] * w; g += p[1] * w; b += p[2] * w; a += w; }
      const free = 1 - a, ra = rail[3] / 255, total = a + ra * free;
      to[0] = total ? (r + rail[0] * ra * free) / total : 0; to[1] = total ? (g + rail[1] * ra * free) / total : 0; to[2] = total ? (b + rail[2] * ra * free) / total : 0; to[3] = total * 255;
    }
  }
  /* deeper folds: gathered cloth holds more shade; the free edge turns away from the light */
  for (let y = 66; y < HEM; y++) for (let x = L; x < R; x++) {
    const p = px(made, x, y); if (!p[3]) continue;
    const down = Math.max(0, (y - 70) / (HEM - 70)), width = (R - L) * (0.47 + 0.05 * down * down), t = (x - L) / width;
    const shade = 1 - 0.16 * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 5)) - 0.18 * Math.max(0, (t - 0.9) / 0.1);
    for (let c = 0; c < 3; c++) p[c] *= shade;
  }
  await sharp(made, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(out('curtain-half.webp'));
}
console.log('make-question-things: bubble, phone-112, curtain-half');
