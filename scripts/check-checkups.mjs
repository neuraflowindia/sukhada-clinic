/* check-checkups.mjs — proves the check-ups page's sums, rows and switches (src/lib/checkups.ts) on the real files, in the
   three languages. Run from the website folder:  node scripts/check-checkups.mjs   Exits with code 1 if any check fails.
     1. the file: its shape, and every test, row, thing and vaccine has its words
     2. sums: each check-up's price is the doctor's fee and its tests added up, and follows a changed fee
     3. switches: each one of plan §8, and every pair of them, leaves no price, name or thing of what is off
     4. the note that the booking writes */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { bookingNotes, checkups, counted, homeFacts, meta, sums, testBands, testsTray, titleKey, vaccines } from '../src/lib/checkups.ts';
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
const defaults = toSwitchCatalogue(read('src/data/switches.yaml')).defaults;
const file = checkupsSchema.parse(read('src/data/checkups.yaml'));
const bundles = { checkups: {}, words: {} };
for (const lang of ['en', 'hinglish', 'hi']) {
  bundles.checkups[lang] = read(`src/content/pages/checkups/${lang}.yaml`);
  bundles.words[lang] = read(`src/content/words/${lang}.yaml`);
}
function site(lang = 'en', off = {}, over = {}) {
  const words = new Words({ lang, bundles, allowFallback: false });
  words.addVars({ gynaecologist: 'Dr. Meera', physician: 'Dr. Arjun', contactUs: 'Call us', messageChannels: 'by email', followUpDays: 7, area: 'Gomti Nagar', city: 'Lucknow', clinic: 'Sukhada Clinic' });
  return { lang, practice, checkups: file, words, t: (k, v) => words.t(k, v), rich: (k, v) => words.rich(k, v), ...over, switches: deriveSwitches({ ...defaults, ...Object.fromEntries(Object.entries(off).map(([k, v]) => [k, v])) }) };
}
/** everything the page would say, as one text */
const all = (s) => JSON.stringify([checkups(s), testBands(s), vaccines(s), homeFacts(s), bookingNotes(s)]);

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
for (const lang of ['hinglish', 'hi']) same(`${lang}: as many areas as in English`, file.homeSamples.areas[lang].length, file.homeSamples.areas.en.length);

console.log('2. Sums');
const PRICES = { well: [700, 850, 1550], diabetes: [700, 1900, 2600], women: [900, 2050, 2950], 'older-parent': [700, 1200, 1900] };
for (const c of file.checkups) {
  const x = sums(site(), c);
  same(c.id, [x.visit, x.tests, x.all], PRICES[c.id]);
}
same('the prices as written', checkups(site()).map((c) => c.price), ['₹1,550', '₹2,600', '₹2,950', '₹1,900']);
same('its two parts', checkups(site())[1].split, '₹700 visit + ₹1,900 tests');
const dearer = { ...practice, doctors: practice.doctors.map((d) => (d.role === 'physician' ? { ...d, fee: 800 } : d)) };
same('a changed fee', checkups(site('en', {}, { practice: dearer })).map((c) => c.price), ['₹1,650', '₹2,700', '₹2,950', '₹2,000']);
same('three tests, counted', [counted(site()).all, counted(site()).groups.map((g) => g.n)], [58, [24, 24, 10]]);
same('an HPV test instead of the Pap test', checkups(site())[2].prepare.find((l) => l.id === 'hpv').text, 'An HPV test instead of the Pap test adds ₹1,300.');
same('vaccines of more than one dose, added up', vaccines(site()).rows.map((v) => v.extra), [null, null, 'booster ₹150', '3 doses: ₹900', '2 doses: ₹21,000', null, null]);
same('vaccines due at each age', vaccines(site()).due.map((d) => d.rows.map((r) => r.id).join(' ')), ['flu pneumonia tdap hepatitisB typhoid', 'flu pneumonia tdap hepatitisB shingles typhoid', 'flu tdap']);
same('rows of each check-up', checkups(site()).map((c) => c.rows.length), [8, 10, 8, 9]);
same('tests in each band', testBands(site()).map((b) => b.tests.length), [4, 8, 2]);
same('six o\'clock', ['en', 'hinglish', 'hi'].map((l) => homeFacts(site(l)).find((f) => f.id === 'ask').line.replace(/\u00a0/g, ' ').includes({ en: '6 pm', hinglish: '6 pm', hi: 'शाम 6 बजे' }[l])), [true, true, true]);

console.log('3. Switches');
const RULES = {
  packages: (s) => checkups(s).length === 0 && Object.keys(bookingNotes(s)).length === 0 && testsTray(s).length >= 4,
  vaccines: (s) => checkups(s).every((c) => !c.rows.some((r) => r.id === 'vaccines') && !c.rows.some((r) => r.thing === 'vials') && !JSON.stringify(c).includes('vaccine')) && !testsTray(s).includes('vials'),
  fees: (s) => !all(s).includes('₹'),
  ultrasound: (s) => !testBands(s).some((b) => b.tests.some((t) => t.id === 'scan')),
  'booking.note': (s) => Object.keys(bookingNotes(s)).length === 0,
  'booking.forOther': (s) => checkups(s).every((c) => !c.forOther),
  'show.physician': (s) => checkups(s).every((c) => c.doctor === 'gynaecologist') && !testBands(s).some((b) => b.tests.some((t) => t.id === 'ecg')) && !testsTray(s).includes('ecg'),
  'show.gynaecologist': (s) => checkups(s).every((c) => c.doctor === 'physician') && !testBands(s).some((b) => b.tests.some((t) => ['pregnancy', 'scan', 'pap', 'hpv'].includes(t.id))) && !testsTray(s).includes('pot'),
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
same('English', bookingNotes(site()).diabetes.note, 'Diabetes check-up (₹2,600)');
same('Hindi', bookingNotes(site('hi'))['older-parent'].note, '60 की उम्र के बाद का चेक-अप (₹1,900)');
same('the age in the name', ['en', 'hinglish', 'hi'].map((l) => checkups(site(l)).at(-1).name), ['Check-up from 60', '60 ki umar ke baad ka check-up', '60 की उम्र के बाद का चेक-अप']);
ok('no invisible sign in the note', !/\u2060/.test(JSON.stringify(bookingNotes(site()))));
for (const lang of ['en', 'hinglish', 'hi']) ok(`${lang}: no invisible sign in the tab's title or the search engine's description`, !/\u2060|[{}]/.test(JSON.stringify(Object.values(meta(site(lang))).join(' '))));
same('fees off', bookingNotes(site('en', { fees: false })).well.note, 'Heart and sugar check-up');

console.log(failures ? `\n${failures} of ${checks} check(s) failed.` : `\nAll ${checks} checks passed.`);
process.exit(failures ? 1 : 0);
