/* The page of tests and vaccines: what scripts/check-checkups.mjs leaves out: what it shows as the clinic is, every sum against the
   file by hand, the way to the booking in each state of the switches, and the page's name and description. The check-ups, the
   prices and the booking's note are off in the control room (switches.yaml); what they do is proved with them switched on (ON). */
import { beforeAll, describe, expect, test } from 'vitest';
import { bookingNotes, bookWay, checkups, counted, kinds, meta, report, sums, testBands, testGroups, testsTray, titleKey, vaccines } from '../../src/lib/checkups.ts';
import { formatRupees } from '../../src/lib/i18n.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { lettersOf } from './letters.ts';
import { inLang, LANGS, off, read, siteAt, siteWith } from './helpers.ts';

const ON = { packages: true, testPrices: true, 'booking.note': true };
const on = (switches: Record<string, boolean> = {}, lang?: (typeof LANGS)[number]) => siteWith({ ...ON, ...switches }, lang);
let site: SiteState;
beforeAll(async () => { site = await siteAt('/check-ups', { switches: ON }); });
const one = (s: SiteState, id: string) => checkups(s).find((c) => c.id === id)!;

describe('as the clinic is', () => {
  test('no check-up, no price and no sample at home, in any language', async () => {
    for (const lang of LANGS) {
      const s = await siteWith({}, lang), said = JSON.stringify([testBands(s), kinds(s), vaccines(s), meta(s), s.t(titleKey(s))]);
      expect(checkups(s), lang).toEqual([]);
      expect(said, lang).not.toMatch(/₹|\bRs\b|at home|ghar se|घर से|undefined|[{}]\w+[}]/);
    }
  });
  test('every kind of test the partner centres do is there, with what to do or say before it', async () => {
    const groups = testGroups(await siteWith({}));
    expect(groups.map((g) => g.id)).toEqual(['blood', 'scan', 'cervix']);
    expect(groups[1]!.tests.map((t) => t.id)).toEqual(['ecg', 'ultrasound', 'xray', 'ct', 'mri']);
    for (const g of groups) for (const t of g.tests) expect(t.tag.text, t.id).toBeTruthy();
    /* a test as it is read on the page: the heading it stands under, what stands beside that, its name and its own line */
    const parts = testBands(await siteWith({})).flatMap((b) => b.parts);
    const said = (id: string) => { const p = parts.find((x) => x.tests.some((t) => t.id === id))!, t = p.tests.find((x) => x.id === id)!; return read(`${p.title}. ${p.more ?? ''} ${t.name}: ${t.line ?? ''}`); };
    expect(said('fastingSugar')).toMatch(/come without eating.*no food for 8–10 hours.*water is fine.*fasting sugar:.*insulin.*ask us first/i);
    expect(said('afterSugar')).toMatch(/at a set time.*2 hours after a meal.*sugar after food:.*first bite/i);
    for (const id of ['hba1c', 'bloodCount', 'kidneyBlood', 'kidneyUrine', 'thyroid', 'urine', 'pregnancy', 'ecg']) expect(said(id), id).toMatch(/eat as usual/i);
    expect(said('cholesterol')).toMatch(/come without eating.*cholesterol: only if the doctor wrote .fasting.*if not, eat as usual/i);
    expect(said('kidneyBlood')).toMatch(/no meat for 12 hours/i);
    expect(said('thyroid')).toMatch(/tablet.*after the sample/i);
    for (const id of ['xray', 'ct']) expect(said(id), id).toMatch(/tell us first.*pregnan/i);
    expect(said('mri')).toMatch(/tell us first.*pacemaker.*metal/i);
    for (const id of ['pap', 'hpv']) expect(said(id), id).toMatch(/not during a period/i);
  });
  test('the page sorts them by what is given, and inside it by what the patient must do, what asks most first; each test stands once', async () => {
    for (const lang of LANGS) {
      const s = await siteWith({}, lang), bands = testBands(s);
      expect(bands.map((b) => [b.id, b.parts.map((p) => `${p.tag}: ${p.tests.map((t) => t.id).join(' ')}`)]), lang).toEqual([
        ['blood', ['noFood: fastingSugar cholesterol', 'afterMeal: afterSugar', 'eat: hba1c bloodCount kidneyBlood thyroid']],
        ['urine', ['eat: urine kidneyUrine pregnancy']],
        ['scans', ['tellUs: xray ct mri', 'askCentre: ultrasound', 'eat: ecg']],
        ['cervix', ['noPeriod: pap hpv']],
      ]);
      const laid = bands.flatMap((b) => b.parts.flatMap((p) => p.tests.map((t) => t.id)));
      expect(laid.toSorted(), lang).toEqual(testGroups(s).flatMap((g) => g.tests.map((t) => t.id)).toSorted());
      expect(bands.flatMap((b) => b.parts.map((p) => p.note)).filter(Boolean), lang).toHaveLength(3);
      expect(bands.flatMap((b) => b.parts.flatMap((p) => p.tests.filter((t) => t.short).map((t) => t.id))), lang).toEqual(['kidneyBlood', 'thyroid', 'kidneyUrine', 'pregnancy']);
    }
  });
  test('the tray names every part of the page and leads to it; without the vaccines or her tests, those are not on it', async () => {
    const s = await siteWith({}), ids = (x: SiteState) => kinds(x).map((k) => k.id);
    expect(ids(s)).toEqual([...testBands(s).map((b) => b.id), 'vaccines']);
    expect(kinds(s).map((k) => k.name)).toEqual(['Blood', 'Urine', 'ECG and scans', 'Pap test', 'Vaccines']);
    expect(ids(await siteWith({ vaccines: false }))).toEqual(['blood', 'urine', 'scans', 'cervix']);
    const his = await siteWith({ 'show.gynaecologist': false });
    expect(ids(his)).toEqual(['blood', 'urine', 'scans', 'vaccines']);
    expect(testBands(his).map((b) => b.id)).toEqual(['blood', 'urine', 'scans']);
  });
  test('a line never repeats the heading it stands under; the two tests without a line need nothing more than it, the same in every language', async () => {
    for (const lang of LANGS) {
      const tests = testGroups(await siteWith({}, lang)).flatMap((g) => g.tests);
      expect(tests.filter((t) => t.line === null).map((t) => t.id), lang).toEqual(['hba1c', 'bloodCount']);
      for (const p of testBands(await siteWith({}, lang)).flatMap((b) => b.parts)) for (const t of p.tests) if (t.line) expect(read(t.line).toLowerCase(), `${lang} ${t.id}`).not.toContain(read(p.title).toLowerCase());
      expect(new Set(tests.map((t) => t.tag.text)).size, lang).toBe(6);
    }
  });
  test('the tests are done at a partner centre and the vaccines given at the clinic, in the page’s first words', async () => {
    const s = await siteWith({});
    expect(read(s.t('checkups:head.toTests')).replace(/\*/g, '')).toBe('Before your test at a partner centre');
    expect(read(s.t('checkups:head.toVaccines')).replace(/\*/g, '')).toBe('Vaccines at the clinic');
  });
  test('every test of the file is on the page', () => expect(testGroups(site).flatMap((g) => g.tests.map((t) => t.id))).toEqual(expect.arrayContaining(Object.keys(site.checkups!.tests))));
});

describe('sums', () => {
  test('a check-up costs what the page says: the visit and the tests it lists, each at the price of the page’s own list', () => {
    const list = Object.fromEntries(testGroups(site).flatMap((b) => b.tests.map((t) => [t.id, Number((t.price ?? '').replace(/\D/g, ''))])));
    for (const c of site.checkups!.checkups) {
      const fee = site.practice.doctors.find((d) => d.role === c.doctor)!.fee, tests = c.tests.reduce((n, t) => n + list[t]!, 0);
      expect(sums(site, c), c.id).toEqual({ visit: fee, tests, all: fee + tests });
      expect(one(site, c.id).price, c.id).toBe(formatRupees(fee + tests));
      expect(read(one(site, c.id).split), c.id).toContain(formatRupees(tests));
    }
  });
  test('a course of a vaccine is its doses added up; a dose is never said to be the course', () => {
    for (const v of vaccines(site).rows) {
      const file = site.checkups!.vaccines[v.id]!;
      expect(v.dose.map((x) => x.text).join(''), v.id).toContain(formatRupees(file.price));
      if (file.doses) expect(v.extra, v.id).toContain(formatRupees(file.doses * file.price));
      else if (file.booster) expect(v.extra, v.id).toContain(formatRupees(file.booster));
      else expect(v.extra, v.id).toBeNull();
    }
  });
  test('the lines of the three reports', () => { const c = counted(site); expect(c.all).toBe(c.groups.reduce((n, g) => n + g.n, 0)); });
  test.each(['fees', 'testPrices'])('without %s no price is left, in any language', async (key) => {
    for (const lang of LANGS) {
      const s = await on(off(key), lang);
      expect(JSON.stringify([checkups(s), testGroups(s), vaccines(s), bookingNotes(s), meta(s)]), lang).not.toMatch(/₹|\bRs\b/);
    }
  });
});

describe('the report beside "After the check-up"', () => {
  test('one value is ringed in every report, and it is the one that is not as it should be', async () => {
    for (const lang of LANGS) {
      const s = await on({}, lang), normal = s.t('checkups:sheet.report.says.normal');
      for (const c of checkups(s)) {
        const { lines, notes } = report(s, c.id), ringed = lines.filter((l) => l.ring);
        expect(ringed, `${lang} ${c.id}`).toHaveLength(1);
        expect(ringed[0]!.says, `${lang} ${c.id}`).not.toBe(normal);
        expect(notes.filter(Boolean), `${lang} ${c.id}`).toHaveLength(2);
      }
    }
  });
  test('the next date lies in the future of the day the page is read, also over the end of a year', () => {
    const on = (day: string, id: string) => report({ ...site, now: new Date(`${day}T10:00:00+05:30`) }, id).month;
    expect(on('2026-12-27', 'well')).toBe('December 2027');
    expect(on('2026-12-27', 'diabetes')).toBe('March 2027');
    expect(on('2026-01-31', 'women')).toBe('February 2026');
  });
  test('the pen holds every letter the doctor writes (if not: run scripts/make-report-font.py again)', async () => {
    const latin = lettersOf('report-latin.woff2'), deva = lettersOf('report-deva.woff2');
    for (const lang of LANGS) {
      const s = await on({}, lang), months = Array.from({ length: 12 }, (_, m) => report({ ...s, now: new Date(Date.UTC(2026, m, 15, 6)) }, 'well').month);
      const written = [...checkups(s).flatMap((c) => report(s, c.id).notes), ...months, '0123456789'].join('');
      expect([...new Set(written)].filter((x) => !/\s|\u2060/.test(x) && !(/[\u0900-\u097f\u200c\u200d]/.test(x) ? deva(x) : latin(x))), lang).toEqual([]);
    }
  });
});

describe('the way to the booking', () => {
  const way = async (switches: Record<string, boolean>, id = 'diabetes') => { const s = await on(switches); return bookWay(s, one(s, id)); };

  test('opens the panel on this check-up, with its doctor; the parents’ one for somebody else', async () => {
    expect(await way({})).toMatchObject({ kind: 'book', href: '/book?doctor=physician&checkup=diabetes', say: null });
    expect(await way({}, 'women')).toMatchObject({ href: '/book?doctor=gynaecologist&checkup=women' });
    expect(await way({}, 'older-parent')).toMatchObject({ href: '/book?doctor=physician&checkup=older-parent&for=other' });
  });
  test('where the booking takes no note, the page says what to ask for', async () => {
    const w = (await way(off('booking.note')))!;
    expect(w.href).toBe('/book?doctor=physician');
    expect(read(w.say)).toContain('Diabetes check-up');
  });
  test('nobody books for somebody else while that is off', async () => expect((await way(off('booking.forOther'), 'older-parent'))!.href).not.toContain('for=other'));
  test('booking off: a call, with what to say; calls off too: a message that names the check-up and the doctor; nothing on: no button', async () => {
    const call = (await way(off('booking')))!;
    expect([call.kind, call.href]).toEqual(['call', `tel:${site.practice.doctors.find((d) => d.role === 'physician')!.phone.tel}`]);
    expect(read(call.say)).toContain('Diabetes check-up');
    const message = (await way(off('booking', 'call')))!, text = new URL(message.href).searchParams.get('text')!;
    expect([message.kind, message.say]).toEqual(['whatsapp', null]);
    expect(text).toMatch(/Diabetes check-up/);
    expect(text.replace(/\u00a0/g, ' ')).toContain(read(site.practice.doctors.find((d) => d.role === 'physician')!.name.short.en));
    expect(text).not.toMatch(/\u2060/);
    expect(await way(off('booking', 'call', 'whatsapp'))).toBeNull();
  });
});

describe('what is off', () => {
  test('no check-ups: none on the page, none in the booking’s note', async () => {
    const s = await on(off('packages'));
    expect([checkups(s), bookingNotes(s)]).toEqual([[], {}]);
  });
  test('no vaccines: a row that is left speaks of none', async () => {
    for (const lang of LANGS) expect(JSON.stringify(checkups(await on(off('vaccines'), lang))), lang).not.toMatch(/vaccin|टीक|वैक्सीन/i);
  });
  test('no prices: the note names the check-up only', async () => expect(bookingNotes(await on(off('testPrices'))).diabetes!.note).toBe('Diabetes check-up'));
});

describe('the name of the page', () => {
  test.each([[[], /vaccin/i, /check-ups/i], [['packages'], /vaccin/i, null], [['vaccines'], null, /check-ups/i], [['packages', 'vaccines'], null, null]] as [string[], RegExp | null, RegExp | null][])('%o off: its title names what is there, and only that', async (keys, vaccine, checkUp) => {
    const s = await on(off(...keys)), title = read(s.t(titleKey(s)));
    if (vaccine) expect(title).toMatch(vaccine); else expect(title).not.toMatch(/vaccin/i);
    if (checkUp) expect(title).toMatch(checkUp); else expect(title).not.toMatch(/check-up/i);
  });
  test.each(LANGS)('%s: every state has its own true title and description', async (lang) => {
    const states = [[], ['fees'], ['packages'], ['vaccines'], ['packages', 'vaccines']];
    const said = [];
    for (const s of states) said.push(meta(await siteAt(inLang('/check-ups', lang), { switches: { ...ON, ...off(...s) } })));
    for (const m of said) expect(m.title + m.description).not.toMatch(/[{}*]|undefined|false|\u2060/);
    expect(new Set(said.map((m) => m.description)).size).toBe(states.length);
    if (lang === 'en') {
      expect(said[3]!.title + said[3]!.description).not.toMatch(/vaccin/i);
    }
  });
});

test('without its data the page stops the build', () => {
  const none = { ...site, checkups: null };
  for (const part of [testGroups, testBands, testsTray, kinds, vaccines, counted, checkups]) expect(() => part(none)).toThrow('src/data/checkups.yaml is missing');
});
test('a vaccine that costs from a price says so', () => expect(read(vaccines(site).hpv)).toBe('from ₹2,000'));
