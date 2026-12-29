/* check-bands.mjs — proves the number charts of the condition pages (src/data/number-bands.ts, and for pregnancy src/data/women-bands.ts): every edge of every row,
   mixed BP pairs, and that the printed rows leave no gap and never overlap.
   Run from the website folder:  node scripts/check-bands.mjs   (exits with code 1 if anything is wrong) */
import { BP_PREGNANCY } from '../src/data/women-bands.ts';
import { BP, BP_BANDS, BP_HOME, SUGAR, SUGAR_BANDS, SUGAR_KINDS } from '../src/data/number-bands.ts';

let bad = 0, n = 0;
const is = (what, got, want) => { n++; if (got !== want) { bad++; console.log(`  FAIL ${what}: ${got}, expected ${want}`); } };
const holds = (v, [from, below]) => (from === null || v >= from) && (below === null || v < below);

/* the rows in which a reader finds a number */
const sugar = (kind, v) => SUGAR_BANDS.filter((b) => SUGAR[b][kind] && holds(v, SUGAR[b][kind])).join(' and ');
const SUGARS = {
  fasting: [[20, 'low'], [69, 'low'], [70, 'inRange'], [99, 'inRange'], [100, 'borderline'], [125, 'borderline'], [126, 'diabetes'], [249, 'diabetes'], [250, 'veryHigh'], [900, 'veryHigh']],
  after: [[69, 'low'], [70, 'inRange'], [139, 'inRange'], [140, 'borderline'], [199, 'borderline'], [200, 'diabetes'], [299, 'diabetes'], [300, 'veryHigh']],
  hba1c: [[3, 'inRange'], [5.6, 'inRange'], [5.7, 'borderline'], [6.4, 'borderline'], [6.5, 'diabetes'], [14, 'diabetes']],
};
for (const [kind, rows] of Object.entries(SUGARS)) for (const [v, want] of rows) is(`${kind} ${v}`, sugar(kind, v), want);

/* the row a reader takes for a pair: where the two numbers stand in two rows, the one for the higher BP */
const bp = (u, l, limits) => BP_BANDS.filter((b) => {
  const r = limits[b];
  if (!r) return false;
  const up = holds(u, r.upper), low = !!r.lower && holds(l, r.lower);
  return r.join === 'and' ? up && low : r.join === 'or' ? up || low : up;
}).at(-1);
const PAIRS = {
  'at a clinic': [BP, [
    /* the upper number's edges, the lower one in range */
    [89, 60, 'low'], [90, 60, 'inRange'], [119, 79, 'inRange'], [120, 79, 'raised'], [139, 79, 'raised'], [140, 79, 'high'], [179, 79, 'high'], [180, 79, 'veryHigh'],
    /* the lower number's edges, the upper one in range */
    [118, 80, 'raised'], [118, 89, 'raised'], [118, 90, 'high'], [118, 109, 'high'], [118, 110, 'veryHigh'],
    /* mixed: the worse decides */
    [134, 112, 'veryHigh'], [118, 92, 'high'], [88, 60, 'low'], [88, 84, 'raised'], [150, 85, 'high'], [185, 95, 'veryHigh'], [116, 74, 'inRange'],
  ]],
  /* at home the line is lower: 135/85 already counts as high */
  'at home': [BP_HOME, [[119, 79, 'inRange'], [120, 79, 'raised'], [134, 84, 'raised'], [135, 84, 'high'], [134, 85, 'high'], [139, 89, 'high'], [140, 80, 'high'], [130, 90, 'high'], [179, 109, 'high'], [180, 90, 'veryHigh'], [150, 110, 'veryHigh'], [89, 60, 'low']]],
  /* in pregnancy: three rows, other limits (src/data/women-bands.ts) */
  'in pregnancy': [BP_PREGNANCY, [
    [118, 76, 'inRange'], [139, 89, 'inRange'], [80, 50, 'inRange'], [140, 89, 'high'], [139, 90, 'high'], [159, 109, 'high'], [120, 95, 'high'],
    [160, 90, 'veryHigh'], [150, 110, 'veryHigh'], [159, 110, 'veryHigh'], [160, 110, 'veryHigh'], [200, 80, 'veryHigh'],
  ]],
};
for (const [where, [limits, pairs]] of Object.entries(PAIRS)) for (const [u, l, band] of pairs) is(`${where} ${u}/${l}`, bp(u, l, limits), band);

/* the printed rows: each begins where the one before ends */
const chain = (what, ranges) => ranges.slice(1).forEach((r, i) => is(`${what}: row ${i + 2} begins where row ${i + 1} ends`, r[0], ranges[i][1]));
for (const kind of SUGAR_KINDS) chain(`sugar, ${kind}`, SUGAR_BANDS.map((b) => SUGAR[b][kind]).filter(Boolean));
for (const [where, [limits]] of Object.entries(PAIRS)) {
  const rows = BP_BANDS.map((b) => limits[b]).filter(Boolean);
  chain(`BP ${where}, upper`, rows.map((r) => r.upper));
  chain(`BP ${where}, lower`, rows.map((r) => r.lower).filter(Boolean));
}

console.log(bad ? `${bad} of ${n} checks failed` : `number charts: ${n} checks passed`);
process.exit(bad ? 1 : 0);
