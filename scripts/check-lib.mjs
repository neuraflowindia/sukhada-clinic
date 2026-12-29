/* check-lib.mjs — proves the site's data, words and logic on the real files, and prints tables.
   Run from the website folder:  node scripts/check-lib.mjs
   (Node 22.18 or later loads the TypeScript modules of src/lib directly.) Exits with code 1 if any check fails.
     1. words: every heading and button exists in English, Hinglish and Hindi; English fallbacks counted per file
     2. clock: the right line for a weekday morning and evening, Saturday evening, Sunday, a holiday and a leave day
     3. routes: /, /hinglish, /hi and every site-map address in three languages resolve to the right page type and
        language; shortcuts forward; an unknown address is a 404; switched-off pages and languages behave
     4. library: every article has its address, its layout, its words, its picture and its figure in three languages */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { articlesFor, articlesOf, curveOf, linesOf, partsOf, wordsOf } from '../src/lib/articles.ts';
import { barStatus, computeClock, fromIndiaLocal } from '../src/lib/clock.ts';
import { Words } from '../src/lib/i18n.ts';
import { resolve } from '../src/lib/routes.ts';
import { toCare, toPractice, toSwitchCatalogue } from '../src/lib/source/convert.ts';
import { deriveSwitches } from '../src/lib/switches.ts';
import { LANGS } from '../src/lib/types.ts';
import { compareLanguage, flatten, REQUIRED_EVERYWHERE, splitWordsId } from '../src/lib/words-check.ts';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => parse(readFileSync(join(root, p), 'utf8'));
let failures = 0;
const fail = (msg) => {
    failures++;
    console.log(`  FAIL ${msg}`);
};
const nb = (s) => s.replace(/ /g, ' ');
function table(rows) {
    const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length)));
    for (const r of rows)
        console.log(`  ${r.map((c, i) => c.padEnd(widths[i])).join(' | ')}`);
}
/* ---------- data ---------- */
const practice = toPractice(read('src/data/practice.yaml'));
const care = toCare(read('src/data/care.yaml'));
const catalogue = toSwitchCatalogue(read('src/data/switches.yaml'));
const defaults = deriveSwitches(catalogue.defaults);
console.log(`Data: ${practice.doctors.length} doctors, ${care.pages.length} care pages, ${catalogue.defs.length} switches (off by default: ${catalogue.defs.filter((d) => !d.default).map((d) => d.key).join(', ')})`);
if (care.pages.length !== 19)
    fail(`care.yaml has ${care.pages.length} care pages, expected 19`);
/* D-043: two doors, one doctor each; "Care we share" is retired and its five pages are filed under a door each */
const doorIds = care.doors.map((d) => d.id).join(',');
if (doorIds !== 'general,women')
    fail(`care.yaml doors are "${doorIds}", expected "general,women"`);
const FILED = { general: ['diabetes', 'heart-and-blood-pressure', 'thyroid', 'fever-and-infections', 'cough-and-breathing', 'kidney-and-urine', 'acidity-and-stomach', 'tiredness', 'older-parents'], women: ['periods', 'pcos', 'infections-and-discharge', 'trying-for-a-baby', 'pregnancy', 'pregnancy-with-diabetes-or-bp', 'contraception', 'screening', 'menopause', 'pregnancy-loss'] };
for (const [door, ids] of Object.entries(FILED)) {
    const got = care.pages.filter((p) => p.door === door).map((p) => p.id).join(',');
    if (got !== ids.join(','))
        fail(`${door} door holds "${got}", expected "${ids.join(',')}"`);
    for (const p of care.pages.filter((x) => x.door === door))
        if (p.lead !== care.doors.find((d) => d.id === door).lead)
            fail(`care page ${p.id} is led by ${p.lead}, not by its door's doctor`);
}
for (const d of practice.doctors)
    if (care.doors.find((x) => x.id === d.door)?.lead !== d.role)
        fail(`practice.yaml: ${d.role} sits at door "${d.door}", which another doctor leads`);
for (const p of care.pages)
    if (!(`care.${p.id}` in catalogue.defaults))
        fail(`switches.yaml has no care.${p.id}`);
/* off: what the clinic does not do or does not show (video, home visits, ultrasound, packages, prices …), and what the
   booking system itself cannot do yet (it takes no payment online and writes by email only) */
const OFF = ['booking.note', 'deliveries', 'homeCollection', 'homeVisits', 'msg.sms', 'msg.whatsapp', 'packages', 'payment', 'pregnancyCosts', 'sound', 'testPrices', 'ultrasound', 'unplanned', 'video', 'video.gynaecologist', 'video.physician'];
const startOff = catalogue.defs.filter((d) => !d.default).map((d) => d.key).sort().join(',');
if (startOff !== OFF.join(','))
    fail(`switches that start off: "${startOff}", expected "${OFF.join(',')}"`);
/* ---------- 1. words ---------- */
console.log('\n1. Words');
const bundles = {};
function walk(dir) {
    return readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : p.endsWith('.yaml') ? [p] : [];
    });
}
for (const file of walk(join(root, 'src/content'))) {
    const id = relative(join(root, 'src/content'), file).replace(/\\/g, '/').replace(/\.yaml$/, '');
    const key = splitWordsId(id);
    if (!key) {
        fail(`src/content/${id}.yaml is not named en, hinglish or hi`);
        continue;
    }
    (bundles[key.namespace] ??= {})[key.lang] = parse(readFileSync(file, 'utf8')) ?? {};
}
const reqRows = [['file', 'required keys', 'en', 'hinglish', 'hi']];
for (const [ns, keys] of Object.entries(REQUIRED_EVERYWHERE)) {
    const flat = Object.fromEntries(LANGS.map((l) => [l, flatten(bundles[ns]?.[l] ?? {})]));
    const counts = LANGS.map((l) => {
        const missing = keys.filter((k) => !flat[l][k]);
        for (const k of missing)
            fail(`${ns} (${l}) is missing the heading or button "${k}"`);
        return `${keys.length - missing.length}/${keys.length}`;
    });
    reqRows.push([ns, String(keys.length), ...counts]);
}
table(reqRows);
const fbRows = [['file', 'language', 'English fallbacks (dev only; the build fails on these)']];
for (const [ns, files] of Object.entries(bundles)) {
    const en = flatten(files.en ?? {});
    for (const l of LANGS.filter((x) => x !== 'en')) {
        const r = compareLanguage(ns, l, en, flatten(files[l] ?? {}));
        fbRows.push([ns, l, String(r.missing.length)]);
        if (r.extra.length)
            fail(`${ns} (${l}) has keys English does not: ${r.extra.join(', ')}`);
    }
}
table(fbRows);
/* ---------- 2. clock ---------- */
console.log('\n2. Clock (India time)');
const CLOCK_KEYS = {
    openNow: 'status.openNow', bothTill: 'status.bothTill', closedNow: 'status.closedNow', doctorTill: 'status.doctorTill', doctorFrom: 'status.doctorFrom',
    doctorAway: 'status.doctorAway', opensToday: 'status.opensToday', opensTomorrow: 'status.opensTomorrow', opensOn: 'status.opensOn',
    hereTill: 'status.hereTill', hereToday: 'status.hereToday', hereTomorrow: 'status.hereTomorrow', hereOn: 'status.hereOn', hereAway: 'status.hereAway',
    row: 'status.row', line: 'status.line', weekly: 'status.weekly',
    emergencyWithAmbulance: 'emergency.withAmbulance',
    noticeClosedOn: 'notice.closedOn', noticeMorningOnly: 'notice.morningOnly', noticeAway: 'notice.away', noticeAwayDay: 'notice.awayDay', noticeOtherAsUsual: 'notice.otherAsUsual',
};
/* two doctors with hours of their own (he from 9:30, she from 11 and three evenings), so that every line about one of them is proved;
   the clinic's own hours (`real`) and both doctors at the same hours (`same`) have cases of their own */
const HOURS = {
    physician: [{ days: [1, 2, 3, 4, 5, 6], from: '09:30', to: '13:30' }, { days: [1, 2, 3, 4, 5, 6], from: '18:00', to: '21:00' }],
    gynaecologist: [{ days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00' }, { days: [1, 3, 5], from: '17:30', to: '20:00' }],
};
function clockInput(lang, holidays, leaveParul = [], hours = 'apart') {
    const words = new Words({ lang, bundles, allowFallback: true });
    const vars = { emergency: practice.emergency.general, ambulance: practice.emergency.ambulance };
    const templates = Object.fromEntries(Object.entries(CLOCK_KEYS).map(([k, key]) => [k, words.raw(key).replace(/\{(\w+)\}/g, (w, n) => (n in vars ? String(vars[n]) : w))]));
    return {
        lang,
        holidays,
        templates,
        live: true,
        doctors: practice.doctors.map((d) => ({ role: d.role, name: d.name.short[lang], sessions: hours === 'real' ? d.sessions : HOURS[hours === 'same' ? 'physician' : d.role], leave: d.role === 'gynaecologist' ? leaveParul : d.leave })),
    };
}
/* the phone bar's words, as ActionBar.astro hands them over */
function barTemplates(lang) {
    const words = new Words({ lang, bundles, allowFallback: true });
    const keys = ['openNow', 'bothTill', 'doctorTill', 'opensToday', 'opensOn', 'hereTill', 'hereToday', 'hereTomorrow', 'hereOn', 'hereAway'];
    return { ...Object.fromEntries(keys.map((k) => [k, words.raw(`bar.${k}`)])), days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => words.raw(`days.short.${d}`)) };
}
/* fixed dates: Mon 23 Nov 2026 … Sun 29 Nov 2026; holiday Thu 24 Dec 2026 */
const cases = [
    { name: 'both at the same hours, a morning', hours: 'same', at: '2026-11-23T10:30', expect: { top: 'Open now · till 1:30 pm', bars: { '': 'Open now / till 1:30 pm' } } },
    { name: 'the clinic, before she comes', hours: 'real', at: '2026-11-23T10:15', expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 10:30 am' } },
    { name: 'the clinic, a morning', hours: 'real', at: '2026-11-23T10:30', expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 1 pm', bars: { '': 'Dr. Sanjay till 1:30 pm / Dr. Parul till 1 pm' } } },
    { name: 'the clinic, an evening', hours: 'real', at: '2026-11-23T18:30', expect: { top: 'Open now · Dr. Sanjay till 9 pm · Dr. Parul till 8:30 pm' } },
    { name: 'the clinic, Sunday noon', hours: 'real', at: '2026-11-29T12:00', expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 1 pm' } },
    { name: 'the clinic, Sunday evening', hours: 'real', at: '2026-11-29T19:00', expect: { top: 'Closed now · opens 10 am tomorrow' } },
    { name: 'weekday morning', at: '2026-11-23T10:00', expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am', rows: { physician: 'Dr. Sanjay · here till 1:30 pm', gynaecologist: 'Dr. Parul · today from 11 am' } } },
    { name: 'weekday mid-morning', at: '2026-11-23T11:30', expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 2 pm' } },
    { name: 'between sessions', at: '2026-11-24T15:00', expect: { top: 'Closed now · opens 6 pm', lines: { physician: 'Dr. Sanjay: today from 6 pm' }, bars: { '': 'Opens 6 pm', physician: 'Dr. Sanjay / today from 6 pm' } } },
    { name: 'weekday evening', at: '2026-11-23T19:00', expect: { top: 'Open now · Dr. Sanjay till 9 pm · Dr. Parul till 8 pm' } },
    { name: 'weekday night', at: '2026-11-24T21:30', expect: { top: 'Closed now · opens 9:30 am tomorrow', rows: { gynaecologist: 'Dr. Parul · tomorrow from 11 am' }, lines: { gynaecologist: 'Dr. Parul: tomorrow from 11 am' }, bars: { '': 'Opens Wed 9:30 am', gynaecologist: 'Dr. Parul / tomorrow 11 am' } } },
    { name: 'Saturday evening', at: '2026-11-28T21:30', expect: { top: 'Closed now · opens 9:30 am Monday' } },
    { name: 'Sunday', at: '2026-11-29T11:00', expect: { top: 'Closed now · opens 9:30 am tomorrow' } },
    { name: 'holiday (Thu 24 Dec)', at: '2026-12-24T10:00', holidays: [{ date: '2026-12-24', kind: 'closed' }], expect: { top: 'Closed now · opens 9:30 am tomorrow', notice: 'Closed on Thursday 24 December.' } },
    { name: 'evening before a holiday', at: '2026-12-23T21:30', holidays: [{ date: '2026-12-24', kind: 'closed' }], expect: { top: 'Closed now · opens 9:30 am Friday' } },
    { name: 'leave day (Dr. Parul)', at: '2026-11-23T11:30', leave: [{ from: '2026-11-23', to: '2026-11-28' }], expect: { top: 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul is away today', rows: { gynaecologist: 'Dr. Parul · away today' }, notice: 'Dr. Parul is away from Monday 23 to Saturday 28 November. Dr. Sanjay is at the clinic as usual.' } },
    { name: 'Hinglish, weekday morning', lang: 'hinglish', at: '2026-11-23T10:00', expect: { top: 'Abhi khula hai · Dr. Sanjay 1:30 baje tak · Dr. Parul subah 11 baje se', lines: { physician: 'Dr. Sanjay: 1:30 baje tak hain' } } },
    { name: 'Hinglish, weekday night', lang: 'hinglish', at: '2026-11-24T21:30', expect: { top: 'Abhi band hai · kal subah 9:30 baje khulega', lines: { gynaecologist: 'Dr. Parul: kal subah 11 baje se' } } },
    { name: 'Hindi, weekday morning', lang: 'hi', at: '2026-11-23T10:00', expect: { top: 'अभी खुला है · डॉ. संजय 1:30 बजे तक · डॉ. पारुल सुबह 11 बजे से', lines: { physician: 'डॉ. संजय: 1:30 बजे तक हैं', gynaecologist: 'डॉ. पारुल: आज सुबह 11 बजे से' } } },
    { name: 'Hindi, between sessions', lang: 'hi', at: '2026-11-24T15:00', expect: { top: 'अभी बंद है · शाम 6 बजे खुलेगा', lines: { gynaecologist: 'डॉ. पारुल: कल सुबह 11 बजे से' }, bars: { '': 'शाम 6 बजे खुलेगा', gynaecologist: 'डॉ. पारुल / कल सुबह 11 बजे से' } } },
    { name: 'Hinglish, between sessions', lang: 'hinglish', at: '2026-11-24T15:00', expect: { top: 'Abhi band hai · shaam 6 baje khulega', bars: { '': 'shaam 6 baje khulega', physician: 'Dr. Sanjay / aaj shaam 6 baje se' } } },
    { name: 'Hindi, Saturday evening', lang: 'hi', at: '2026-11-28T21:30', expect: { top: 'अभी बंद है · सोमवार सुबह 9:30 बजे खुलेगा' } },
];
const clockRows = [['case', 'India time', 'top line']];
for (const c of cases) {
    const lang = c.lang ?? 'en';
    const view = computeClock(clockInput(lang, c.holidays ?? [], c.leave ?? [], c.hours), fromIndiaLocal(c.at));
    clockRows.push([c.name, c.at.replace('T', ' '), nb(view.topLine)]);
    if (nb(view.topLine) !== c.expect.top)
        fail(`${c.name}: top line "${nb(view.topLine)}", expected "${c.expect.top}"`);
    for (const [role, text] of Object.entries(c.expect.rows ?? {})) {
        const got = nb(view.rows[role] ?? '');
        if (got !== text)
            fail(`${c.name}: row ${role} "${got}", expected "${text}"`);
    }
    for (const [role, text] of Object.entries(c.expect.lines ?? {})) {
        if (nb(view.lines[role] ?? '') !== text)
            fail(`${c.name}: line ${role} "${nb(view.lines[role] ?? '')}", expected "${text}"`);
    }
    for (const [role, text] of Object.entries(c.expect.bars ?? {})) {
        const b = barStatus(clockInput(lang, c.holidays ?? [], c.leave ?? [], c.hours), barTemplates(lang), fromIndiaLocal(c.at), role || undefined);
        const got = nb(b.who ? `${b.who} / ${b.text}` : b.text);
        if (got !== text)
            fail(`${c.name}: bar ${role || 'clinic'} "${got}", expected "${text}"`);
    }
    if (c.expect.notice && !view.notices.map(nb).includes(c.expect.notice))
        fail(`${c.name}: notices ${JSON.stringify(view.notices.map(nb))}, expected "${c.expect.notice}"`);
}
table(clockRows);
const closedHero = computeClock(clockInput('en', []), fromIndiaLocal('2026-11-29T11:00')).heroLine;
console.log(`  hero line while closed: ${nb(closedHero)}`);
if (nb(closedHero) !== 'Closed now · opens 9:30 am tomorrow · Emergency? Call 112 or the ambulance on 108')
    fail('closed hero line');
const plain = computeClock({ ...clockInput('en', []), live: false }, fromIndiaLocal('2026-11-23T10:00'));
console.log(`  openNow off: ${nb(plain.topLine)}`);
if (nb(plain.rows.gynaecologist ?? '') !== 'Dr. Parul: Mon–Sat, 11 am–2 pm; Mon, Wed and Fri, 5:30–8 pm')
    fail(`weekly timings: ${plain.rows.gynaecologist}`);
if (nb(plain.rows.physician ?? '') !== 'Dr. Sanjay: Mon–Sat, 9:30 am–1:30 pm and 6–9 pm')
    fail(`weekly timings: ${plain.rows.physician}`);
/* ---------- 3. routes ---------- */
console.log('\n3. Routes');
const ctx = { care, practice };
const show = (r) => r.kind === 'page' ? `${r.template} ${r.page} (${r.lang})` : r.kind === 'redirect' ? `→ ${r.to} (${r.status})` : r.kind === 'notFound' ? `404 ${r.reason.kind} (${r.lang})` : `dev ${r.name}`;
const expectRoute = (path, want, switches = defaults, dev = false) => {
    const got = show(resolve(path, ctx, switches, { dev }));
    if (got !== want)
        fail(`${path}: ${got}, expected ${want}`);
    return [path, got];
};
const routeRows = [['address', 'resolves to']];
const sitemap = [
    ['/', 'T1', 'home'],
    ['/doctors', 'T3', 'doctors'],
    ['/doctors/physician', 'T2', 'doctor:physician'],
    ['/doctors/gynaecologist', 'T2', 'doctor:gynaecologist'],
    ['/internal-medicine', 'T4', 'door:general'],
    ['/womens-health', 'T4', 'door:women'],
    ['/check-ups', 'T6', 'checkUps'],
    ['/visit', 'T6', 'visit'],
    ['/emergency', 'T6', 'emergency'],
    ['/questions', 'T7', 'questions'],
    ['/health-library', 'T8', 'library'],
    ['/book', 'T9', 'book'],
    ['/book/confirmed', 'T9', 'bookConfirmed'],
    ['/my-booking', 'T9', 'myBooking'],
    ['/privacy', 'T10', 'privacy'],
    ['/terms', 'T10', 'terms'],
    ['/cancellations-and-refunds', 'T10', 'cancellations'],
];
let resolved = 0;
for (const [p, t, key] of sitemap) {
    for (const [lang, prefix] of [['en', ''], ['hinglish', '/hinglish'], ['hi', '/hi']]) {
        const path = p === '/' ? prefix || '/' : `${prefix}${p}`;
        const row = expectRoute(path, `${t} ${key} (${lang})`);
        if (p === '/' || p === '/womens-health' || p === '/book')
            routeRows.push(row);
        resolved++;
    }
}
routeRows.push(['…', `${resolved} addresses (${sitemap.length} pages × 3 languages) checked`]);
routeRows.push(expectRoute('/contact', '→ /visit#contact (301)'));
routeRows.push(expectRoute('/hi/fees', '→ /hi/visit#fees (301)'));
routeRows.push(expectRoute('/about', '→ /doctors (301)'));
routeRows.push(expectRoute('/appointments', '→ /book (301)'));
routeRows.push(expectRoute('/dr-sanjay', '→ /doctors/physician (301)'));
routeRows.push(expectRoute('/hinglish/dr-parul', '→ /hinglish/doctors/gynaecologist (301)'));
routeRows.push(expectRoute('/womens-health/pcos', '→ /womens-health#pcos (301)'));
routeRows.push(expectRoute('/hi/internal-medicine/thyroid', '→ /hi/internal-medicine#thyroid (301)'));
routeRows.push(expectRoute('/general-medicine', '404 unknown (en)'));
routeRows.push(expectRoute('/care-we-share', '404 unknown (en)'));
routeRows.push(expectRoute('/together', '404 unknown (en)'));
routeRows.push(expectRoute('/family-medicine', '404 unknown (en)'));
routeRows.push(expectRoute('/Visit/', '→ /visit (301)'));
routeRows.push(expectRoute('/no-such-page', '404 unknown (en)'));
routeRows.push(expectRoute('/hi/no-such-page', '404 unknown (hi)'));
routeRows.push(expectRoute('/womens-health/no-such-problem', '404 unknown (en)'));
routeRows.push(expectRoute('/care/pcos', '404 unknown (en)'));
routeRows.push(expectRoute('/en', '404 unknown (en)'));
routeRows.push(expectRoute('/_review', 'dev review', defaults, true));
routeRows.push(expectRoute('/_review', '404 unknown (en)', defaults, false));
const off = (k) => deriveSwitches({ ...catalogue.defaults, ...k });
routeRows.push(expectRoute('/book', '404 bookingOff (en)', off({ booking: false })));
routeRows.push(expectRoute('/doctors/gynaecologist', '404 doctorOff (en)', off({ 'show.gynaecologist': false })));
routeRows.push(expectRoute('/womens-health', '404 doctorOff (en)', off({ 'show.gynaecologist': false })));
routeRows.push(expectRoute('/womens-health', 'T4 door:women (en)', off({ 'show.physician': false })));
routeRows.push(expectRoute('/internal-medicine', '404 doctorOff (en)', off({ 'show.physician': false })));
routeRows.push(expectRoute('/hi/visit', '→ /visit (302)', off({ 'lang.hindi': false })));
routeRows.push(expectRoute('/health-library', '404 sectionOff (en)', off({ library: false })));
routeRows.push(expectRoute('/check-ups', '404 sectionOff (en)', off({ packages: false, vaccines: false, homeCollection: false })));
table(routeRows);
/* ---------- 4. the health library ---------- */
console.log('\n4. Health library');
const articles = read('src/data/articles.yaml').articles;
const libCtx = { ...ctx, articles };
const libRows = [['article', 'doctor', 'parts', 'notes', 'short / come / now', 'addresses']];
const library = (lang, switches = defaults) => {
    const words = new Words({ lang, bundles, allowFallback: false });
    return { lang, switches, articles, bundles, has: (k) => words.has(k), t: (k) => words.raw(k) };
};
const wantRoute = (path, want, switches = defaults) => {
    const got = show(resolve(path, libCtx, switches, {}));
    if (got !== want)
        fail(`${path}: ${got}, expected ${want}`);
};
for (const a of articles) {
    const p = `/health-library/${a.slug}`;
    for (const [lang, prefix] of [['en', ''], ['hinglish', '/hinglish'], ['hi', '/hi']]) {
        wantRoute(`${prefix}${p}`, `T8 article:${a.slug} (${lang})`);
        if (!library(lang).has(`${wordsOf(a.slug)}:card`))
            fail(`article ${a.slug} (${lang}) has no words`);
    }
    wantRoute(p, '404 sectionOff (en)', off({ library: false }));
    wantRoute(p, '404 doctorOff (en)', off({ [`show.${a.author}`]: false }));
    if (articlesOf(library('en', off({ [`show.${a.author}`]: false }))).some((x) => x.slug === a.slug))
        fail(`article ${a.slug} is still listed while ${a.author} is hidden`);
    if (!statSync(join(root, `src/assets/articles/${a.picture}.webp`), { throwIfNoEntry: false }))
        fail(`article ${a.slug}: no picture src/assets/articles/${a.picture}.webp`);
    for (const k of a.problems)
        if (!articlesFor(library('en'), k).includes(a))
            fail(`article ${a.slug} is not found by its problem ${k}`);
    try {
        const site = library('en');
        const parts = partsOf(site, a.slug);
        libRows.push([a.slug, a.author, String(parts.length), String(parts.filter((x) => x.note).length), ['short', 'come', 'now'].map((g) => linesOf(site, a.slug, g).length).join(' / '), '3']);
        if (a.figure === 'dengueDays' && Object.values(curveOf(site, a.slug)).some((v) => v.length !== 10))
            fail(`article ${a.slug}: a line of the chart does not have ten days`);
    } catch (e) {
        fail(e.message);
    }
}
if (articlesOf(library('en', off({ library: false }))).length)
    fail('the library is off and still lists articles');
table(libRows);
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
if (failures)
    globalThis.process.exitCode = 1;
