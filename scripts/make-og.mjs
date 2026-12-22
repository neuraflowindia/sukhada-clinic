// make-og.mjs — the link-preview images (WhatsApp and every other link preview): public/og/{home,emergency}-{en,hinglish,hi}.png,
// 1200 × 630, photographed from the dev-only page /_og?lang=… (src/dev/og.astro), which draws them in the site's own
// look, saved as 256-colour PNGs (sharp). Run again whenever the hero's art, the headline or the clinic's details change.
//
// How: start `npm run dev` in the project folder, then, in a second window in the same folder:
//   node scripts/make-og.mjs                       (the dev server at http://localhost:4321)
//   OG_BASE=http://127.0.0.1:4402 node scripts/make-og.mjs   (another address)
//   node scripts/make-og.mjs emergency             (only the page named: home or emergency)
// It needs `playwright-core` (npm i --no-save playwright-core, or PLAYWRIGHT_CORE=<path to its index.mjs> to use a copy
// elsewhere) and a Chromium: Playwright's own download, or the program named in CHROME_PATH. Nothing here runs in the build; the PNGs are ordinary files in public/og/.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, '..', 'public', 'og');
const base = (process.env.OG_BASE || 'http://localhost:4321').replace(/\/$/, '');

let chromium;
try {
  ({ chromium } = await import(process.env.PLAYWRIGHT_CORE ? new URL(`file://${path.resolve(process.env.PLAYWRIGHT_CORE)}`).href : 'playwright-core'));
} catch {
  console.error('make-og: playwright-core is not installed here. Run "npm i --no-save playwright-core" first.');
  process.exit(1);
}
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'light' });
await mkdir(outDir, { recursive: true });
const only = process.argv.slice(2);
for (const [slug, lang] of ['home', 'emergency'].filter((s) => !only.length || only.includes(s)).flatMap((s) => ['en', 'hinglish', 'hi'].map((l) => [s, l]))) {
  await page.goto(`${base}/_og?page=${slug}&lang=${lang}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('vite-error-overlay')?.remove());
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))); });
  await page.waitForTimeout(400);
  const file = path.join(outDir, `${slug}-${lang}.png`);
  // a 256-colour PNG (about 160 KB instead of 740 KB): WhatsApp shows previews reliably only for small images
  const shot = await page.locator('[data-og-ready]').screenshot();
  await writeFile(file, await sharp(shot).png({ palette: true, quality: 90, effort: 10, dither: 0.8 }).toBuffer());
  console.log('make-og:', path.relative(path.join(here, '..'), file));
}
await browser.close();
