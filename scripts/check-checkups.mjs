/* check-checkups.mjs — proves the sums, rows and switches of the page of tests and vaccines, with the check-ups and the prices
   switched on (both are off in the control room): src/lib/checkups.ts on the real files, in the three languages. Run from the website folder:  node scripts/check-checkups.mjs   Exits with code 1 if any check fails.
     1. the file: its shape, and every test, row, thing and vaccine has its words
     2. sums: each check-up's price is the doctor's fee and its tests added up, and follows a changed fee; every test has the tag
        that says what to do about food, or whom to ask or tell
     3. switches: each one of plan §8, and every pair of them, leaves no price, name or thing of what is off
     4. the note that the booking writes */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { bookingNotes, checkups, counted, meta, sums, testGroups, testsTray, titleKey, vaccines } from '../src/lib/checkups.ts';
import { Words } from '../src/lib/i18n.ts';
import { checkupsSchema } from '../src/lib/source/checkups.ts';
import { toPractice, toSwitchCatalogue } from '../src/lib/source/convert.ts';
import { deriveSwitches } from '../src/lib/switches.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => parse(readFileSync(join(root, p), 'utf8'));
let failures = 0, checks = 0;
const ok = (what, good) => { checks++; if (!good) { failures++; console.log(`  FAIL ${what}`); } };
/* a hyphen's joiner and a hard space are not what is being checked */
const read1 = (x) => JSON.stringify(x).replace(/\u2060/g, '').replace(/\u00a0/g, ' ');
const same = (what, got, want) => ok(`${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`, read1(got) === read1(want));

const practice = toPractice(read('src/data/practice.yaml'));
const defaults = { ...toSwitchCatalogue(read('src/data/switches.yaml')).defaults, packages: true, testPrices: true, 'booking.note': true };
const file = checkupsSchema.parse(read('src/data/checkups.yaml'));
const bundles = { checkups: {}, words: {} };
for (const lang of ['en', 'hinglish', 'hi']) {
  bundles.checkups[lang] = read(`src/content/pages/checkups/${lang}.yaml`);
  bundles.words[lang] = read(`src/content/words/${lang}.yaml`);
}
function site(lang = 'en', off = {}, over = {}) {
  const words = new Words({ lang, bundles, allowFallback: false });
  words.addVars({ gynaecologist: practice.doctors[1].name.short[lang], physician: practice.doctors[0].name.short[lang], contactUs: 'Call us', messageChannels: 'by email', area: practice.clinic.area?.[lang] ?? 'Lucknow', city: 'Lucknow', clinic: practice.clinic.name[lang] });
  return { lang, practice, checkups: file, words, t: (k, v) => words.t(k, v), rich: (k, v) => words.rich(k, v), ...over, switches: deriveSwitches({ ...defaults, ...Object.fromEntries(Object.entries(off).map(([k, v]) => [k, v])) }) };
}
/** everything the page would say, as one text */
const all = (s) => JSON.stringify([checkups(s), testGroups(s), vaccines(s), bookingNotes(s)]);

console.log('1. The file and its words');
for (const lang of ['en', 'hinglish', 'hi']) {
  const s = site(lang);
  ok(`${lang}: every row, test and vaccine has its words`, all(s).length > 5000);
  ok(`${lang}: no brace is left open`, !/[{][a-zA-Z.]+[}]/.test(all(s)));
}
const pictures = new Set(readdirSync(join(root, 'src/assets/checkup')).map((f) => f.replace(/\.\w+$/, '')));
const shadows = read('src/data/checkup-shadows.json').order;
for (const t of new Set([...file.checkups.flatMap((c) => c.rows.map((r) => r.thing)), ...file.testsTray.map((x) => x.thing)])) {
  ok(`there is a picture of "${t}"`, pictures.has(t));
  ok(`there is a shadow of "${t}"`, shadows.includes(t));
}

console.log('2. Sums');
const PRICES = { well: [1000, 850, 1850], diabetes: [1000, 1850, 2850], women: [1000, 2050, 3050], 'older-parent': [1000, 1200, 2200] };
for (const c of file.checkups) {
  const x = sums(site(), c);
  same(c.id, [x.visit, x.tests, x.all], PRICES[c.id]);
}
same('the prices as written', checkups(site()).map((c) => c.price), ['₹1,850', '₹2,850', '₹3,050', '₹2,200']);
same('its two parts', checkups(site())[1].split, '₹1,000 visit + ₹1,850 tests');
const dearer = { ...practice, doctors: practice.doctors.map((d) => (d.role === 'physician' ? { ...d, fee: 1100 } : d)) };
same('a changed fee', checkups(site('en', {}, { practice: dearer })).map((c) => c.price), ['₹1,950', '₹2,950', '₹3,050', '₹2,300']);
same('three tests, counted', [counted(site()).all, counted(site()).groups.map((g) => g.n)], [58, [24, 24, 10]]);
same('an HPV test instead of the Pap test', checkups(site())[2].prepare.find((l) => l.id === 'hpv').text, 'An HPV test instead of the Pap test adds ₹1,300.');
same('vaccines of more than one dose, added up', vaccines(site()).rows.map((v) => v.extra), [null, null, null, 'booster ₹150', '3 doses: ₹900', '2 doses: ₹21,000', null, null]);
same('vaccines due at each age', vaccines(site()).due.map((d) => d.rows.map((r) => r.id).join(' ')), ['flu pneumonia tdap hepatitisB typhoid', 'flu pneumonia tdap hepatitisB shingles typhoid', 'flu td tdap']);
same('rows of each check-up', checkups(site()).map((c) => c.rows.length), [8, 10, 8, 9]);
same('tests of each kind', testGroups(site()).map((g) => g.tests.length), [10, 5, 2]);
const TAGS = {
  noFood: ['fastingSugar'], afterMeal: ['afterSugar'], askCentre: ['ultrasound'], tellUs: ['xray', 'ct', 'mri'], noPeriod: ['pap', 'hpv'],
  eat: ['hba1c', 'cholesterol', 'bloodCount', 'kidneyBlood', 'kidneyUrine', 'thyroid', 'urine', 'pregnancy', 'ecg'],
};
for (const lang of ['en', 'hinglish', 'hi']) {
  const tests = testGroups(site(lang)).flatMap((g) => g.tests);
  for (const [tag, ids] of Object.entries(TAGS)) same(`${lang}: tests with the tag "${tag}"`, tests.filter((t) => t.tag.id === tag).map((t) => t.id), ids);
  ok(`${lang}: one tag says one thing, and no two say the same`, new Set(tests.map((t) => t.tag.text)).size === Object.keys(TAGS).length && tests.every((t) => t.tag.text.trim()));
  same(`${lang}: tests whose tag says it all`, tests.filter((t) => !t.line).map((t) => t.id), ['hba1c', 'bloodCount']);
}

console.log('3. Switches');
const RULES = {
  packages: (s) => checkups(s).length === 0 && Object.keys(bookingNotes(s)).length === 0 && testsTray(s).length >= 4,
  vaccines: (s) => checkups(s).every((c) => !c.rows.some((r) => r.id === 'vaccines') && !c.rows.some((r) => r.thing === 'vials') && !JSON.stringify(c).includes('vaccine')) && !testsTray(s).includes('vials'),
  fees: (s) => !all(s).includes('₹'),
  testPrices: (s) => !all(s).includes('₹'),
  'booking.note': (s) => Object.keys(bookingNotes(s)).length === 0,
  'booking.forOther': (s) => checkups(s).every((c) => !c.forOther),
  'show.physician': (s) => checkups(s).every((c) => c.doctor === 'gynaecologist'),
  'show.gynaecologist': (s) => checkups(s).every((c) => c.doctor === 'physician') && !testGroups(s).some((g) => g.tests.some((t) => ['pregnancy', 'pap', 'hpv'].includes(t.id))) && !testsTray(s).includes('pot'),
};
const NEUTRAL = ['homeCollection', 'whatsapp', 'call', 'booking', 'library'];
const keys = [...Object.keys(RULES), ...NEUTRAL];
for (const k of keys) if (!(k in defaults)) ok(`"${k}" is a switch`, false);
for (const [i, a] of keys.entries()) {
  for (const b of keys.slice(i)) {
    if (a === 'show.physician' && b === 'show.gynaecologist') continue;
    const s = site('en', { [a]: false, [b]: false });
    for (const k of new Set([a, b])) if (RULES[k]) ok(`${a} and ${b} off: nothing of "${k}" is left`, RULES[k](s));
    ok(`${a} and ${b} off: no thing stands twice on a tray`, checkups(s).every((c) => new Set(c.rows.map((r) => r.thing)).size === c.rows.length));
  }
}
const TITLES = [[{}, 'all'], [{ packages: false }, 'noPackages'], [{ vaccines: false }, 'noVaccines'], [{ packages: false, vaccines: false }, 'testsOnly']];
for (const [off, key] of TITLES) same(`title with ${JSON.stringify(off)}`, titleKey(site('en', off)), `checkups:head.title.${key}`);

console.log('4. The booking\'s note');
same('English', bookingNotes(site()).diabetes.note, 'Diabetes check-up (₹2,850)');
same('Hindi', bookingNotes(site('hi'))['older-parent'].note, '60 की उम्र के बाद का चेक-अप (₹2,200)');
same('the age in the name', ['en', 'hinglish', 'hi'].map((l) => checkups(site(l)).at(-1).name), ['Check-up after 60', '60 ki umar ke baad ka check-up', '60 की उम्र के बाद का चेक-अप']);
ok('no invisible sign in the note', !/\u2060/.test(JSON.stringify(bookingNotes(site()))));
for (const lang of ['en', 'hinglish', 'hi']) ok(`${lang}: no invisible sign in the tab's title or the search engine's description`, !/\u2060|[{}]/.test(JSON.stringify(Object.values(meta(site(lang))).join(' '))));
same('fees off', bookingNotes(site('en', { fees: false })).well.note, 'Heart and sugar check-up');

console.log(failures ? `\n${failures} of ${checks} check(s) failed.` : `\nAll ${checks} checks passed.`);
process.exit(failures ? 1 : 0);
