/* make-care-plates.mjs — five plates for the doctors' own lists of problems (DoctorCare.astro), made from pictures the
   site already has, so that no new picture had to be drawn (the second round of 27 December 2026). Run it by hand when
   one of its sources changes; what it writes is kept in git:  node scripts/make-care-plates.mjs
     womb-pink    the porcelain womb (uterus-bisque) glazed in Dr. Parul's rose instead of the pale blue of the other set
     cover-pink   the folded cloth of the first-period kit, in her rose: what lies over you while she examines you
     spectacles, sample-cup, vaccine-vials   things of the check-ups tray, as plates of their own
   A glaze is a ramp: each pixel's lightness picks its colour between the stops, and its own fine light and shade stays. */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const rel = (p) => fileURLToPath(new URL(`../src/assets/${p}`, import.meta.url));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** @param {[number, string][]} stops lightness 0 to 1 → colour; `from`, `to`: the lightness range of the source that fills the ramp */
async function glaze(source, target, stops, from, to) {
  const { data, info } = await sharp(rel(source)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ramp = stops.map(([at, c]) => [at, hex(c)]);
  for (let i = 0; i < data.length; i += 4) {
    const light = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    const v = Math.min(1, Math.max(0, (light - from) / (to - from)));
    let k = 1;
    while (k < ramp.length - 1 && v > ramp[k][0]) k += 1;
    const [a, ca] = ramp[k - 1], [b, cb] = ramp[k];
    const t = (v - a) / (b - a);
    for (let c = 0; c < 3; c += 1) data[i + c] = Math.round(ca[c] + (cb[c] - ca[c]) * t);
  }
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(rel(target));
}

await glaze('plates/uterus-bisque.png', 'plates/womb-pink.png', [[0, '#7C3340'], [0.3, '#B5636B'], [0.62, '#E2A09E'], [0.86, '#F6CFC8'], [1, '#FFF3EE']], 0.42, 1);
await glaze('articles/kit-dupatta.webp', 'plates/cover-pink.png', [[0, '#6E2F3C'], [0.35, '#A9596A'], [0.7, '#CC8088'], [1, '#EDB4B2']], 0.03, 0.42);
/* `air`: clear space round a thing that is nearly as wide as it is high, so that it stands inside its tray and not up to its edges */
for (const [from, to, air] of [['glasses', 'spectacles', 0], ['cup', 'sample-cup', 48], ['vials', 'vaccine-vials', 0]]) {
  await sharp(rel(`checkup/${from}.webp`)).extend({ top: Math.round(air * 0.6), bottom: Math.round(air * 0.6), left: air, right: air, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: true, quality: 95 }).toFile(rel(`plates/${to}.png`));
}
