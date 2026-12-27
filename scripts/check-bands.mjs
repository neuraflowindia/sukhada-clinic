/* check-bands.mjs — proves the number charts of the condition pages (src/data/number-bands.ts, and for pregnancy src/data/women-bands.ts): every edge of every row,
   mixed BP pairs, impossible numbers, and that the printed rows leave no gap and never overlap.
   Run from the website folder:  node scripts/check-bands.mjs   (exits with code 1 if anything is wrong) */
import { BP_PREGNANCY } from '../src/data/women-bands.ts';
import { BP, BP_BANDS, BP_HOME, SUGAR, SUGAR_BANDS, SUGAR_KINDS, bpAnyway, bpBand, depth, sugarAnyway, sugarBand } from '../src/data/number-bands.ts';

let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (got !== want) { bad++; console.log(`  FAIL ${what}: ${got}, expected ${want}`); } };

const SUGARS = {
  fasting: [[20, 'low'], [69, 'low'], [70, 'inRange'], [99, 'inRange'], [100, 'borderline'], [125, 'borderline'], [126, 'diabetes'], [249, 'diabetes'], [250, 'veryHigh'], [900, 'veryHigh'], [19, null], [901, null], [1620, null], [NaN, null]],
  after: [[69, 'low'], [70, 'inRange'], [139, 'inRange'], [140, 'borderline'], [199, 'borderline'], [200, 'diabetes'], [299, 'diabetes'], [300, 'veryHigh'], [5, null]],
  hba1c: [[3, 'inRange'], [5.6, 'inRange'], [5.7, 'borderline'], [6.4, 'borderline'], [6.5, 'diabetes'], [14, 'diabetes'], [2.9, null], [162, null]],
};
for (const [kind, rows] of Object.entries(SUGARS)) for (const [v, want] of rows) is(`${kind} ${v}`, sugarBand(kind, v), want);

const PAIRS = [
  /* the upper number's edges, the lower one in range */
  [89, 60, 'low', 'upper'], [90, 60, 'inRange', 'upper'], [119, 79, 'inRange', 'upper'], [120, 79, 'raised', 'upper'], [139, 79, 'raised', 'upper'],
  [140, 79, 'high', 'upper'], [179, 79, 'high', 'upper'], [180, 79, 'veryHigh', 'upper'],
  /* the lower number's edges, the upper one in range */
  [118, 80, 'raised', 'lower'], [118, 89, 'raised', 'lower'], [118, 90, 'high', 'lower'], [118, 109, 'high', 'lower'], [118, 110, 'veryHigh', 'lower'],
  /* mixed: the worse decides */
  [134, 112, 'veryHigh', 'lower'], [118, 92, 'high', 'lower'], [88, 60, 'low', 'upper'], [88, 84, 'raised', 'lower'], [150, 85, 'high', 'upper'], [185, 95, 'veryHigh', 'upper'], [116, 74, 'inRange', 'upper'],
];
for (const [u, l, band, by] of PAIRS) { const r = bpBand(u, l); is(`${u}/${l}`, r?.band, band); is(`${u}/${l} decided by`, r?.by, by); }
for (const [u, l] of [[80, 120], [100, 100], [12, 8], [1200, 80], [120, 200], [NaN, 80]]) is(`${u}/${l}`, bpBand(u, l), null);

/* at home the line is lower: 135/85 already counts as high; before the place is known, only what both say */
for (const [u, l, home, any = home] of [[119, 79, 'inRange'], [120, 79, 'raised'], [134, 84, 'raised'], [135, 84, 'high', null], [134, 85, 'high', null], [139, 89, 'high', null], [140, 80, 'high'], [130, 90, 'high'], [179, 109, 'high'], [180, 90, 'veryHigh'], [150, 110, 'veryHigh'], [89, 60, 'low']]) {
  is(`at home ${u}/${l}`, bpBand(u, l, BP_HOME)?.band, home);
  is(`${u}/${l}, place unknown`, bpAnyway(u, l)?.band ?? null, any);
}
/* sugar before the test is known: under 70 and from 300 both blood sugars say the same; up to 20 it may be a HbA1c */
for (const [v, want] of [[6.8, null], [20, null], [21, 'low'], [69, 'low'], [70, null], [250, null], [299, null], [300, 'veryHigh'], [900, 'veryHigh'], [901, null], [NaN, null]]) is(`sugar ${v}, test unknown`, sugarAnyway(v), want);

/* BP in pregnancy: three rows, other limits (src/data/women-bands.ts) */
const PREGNANT = [
  [118, 76, 'inRange'], [139, 89, 'inRange'], [80, 50, 'inRange'],
  [140, 89, 'high', 'upper'], [139, 90, 'high', 'lower'], [159, 109, 'high', 'upper'], [120, 95, 'high', 'lower'],
  [160, 90, 'veryHigh', 'upper'], [150, 110, 'veryHigh', 'lower'], [159, 110, 'veryHigh', 'lower'], [160, 110, 'veryHigh', 'upper'], [200, 80, 'veryHigh', 'upper'],
];
for (const [u, l, band, by = 'upper'] of PREGNANT) { const r = bpBand(u, l, BP_PREGNANCY); is(`pregnant ${u}/${l}`, r?.band, band); is(`pregnant ${u}/${l} decided by`, r?.by, by); }
for (const [u, l] of [[80, 120], [100, 100], [12, 8], [1200, 80], [NaN, 80]]) is(`pregnant ${u}/${l}`, bpBand(u, l, BP_PREGNANCY), null);

/* the printed rows: each begins where the one before ends */
const chain = (what, ranges) => ranges.slice(1).forEach((r, i) => is(`${what}: row ${i + 2} begins where row ${i + 1} ends`, r[0], ranges[i][1]));
for (const kind of SUGAR_KINDS) chain(`sugar, ${kind}`, SUGAR_BANDS.map((b) => SUGAR[b][kind]).filter(Boolean));
chain('BP, lower', BP_BANDS.map((b) => BP[b].lower).filter(Boolean));
chain('BP, upper', BP_BANDS.filter((b) => b !== 'low').map((b) => BP[b].upper));
chain('BP at home, lower', BP_BANDS.map((b) => BP_HOME[b].lower).filter(Boolean));
chain('BP at home, upper', BP_BANDS.filter((b) => b !== 'low').map((b) => BP_HOME[b].upper));
const pregnant = BP_BANDS.map((b) => BP_PREGNANCY[b]).filter(Boolean);
chain('BP in pregnancy, lower', pregnant.map((r) => r.lower));
chain('BP in pregnancy, upper', pregnant.map((r) => r.upper));
is('depth, middle', depth(113, [100, 126], [20, 900]), 0.5);
is('depth, beyond', depth(2000, [250, null], [20, 900]), 1);

console.log(bad ? `${bad} of ${n} checks failed` : `number charts: ${n} checks passed`);
process.exit(bad ? 1 : 0);
