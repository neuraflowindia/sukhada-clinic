/* The check-ups page: what scripts/check-checkups.mjs leaves out: every sum against the file by hand, the way to the booking
   in each state of the switches, home samples, and the page's name and description. */
import { beforeAll, describe, expect, test } from 'vitest';
import { bookingNotes, bookWay, checkups, counted, homeFacts, meta, report, sums, testBands, testsTray, titleKey, vaccines } from '../../src/lib/checkups.ts';
import { formatRupees } from '../../src/lib/i18n.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { lettersOf } from './letters.ts';
import { inLang, LANGS, off, read, siteAt, siteWith } from './helpers.ts';

let site: SiteState;
beforeAll(async () => { site = await siteAt('/check-ups'); });
const one = (s: SiteState, id: string) => checkups(s).find((c) => c.id === id)!;

describe('sums', () => {
  test('a check-up costs what the page says: the visit and the tests it lists, each at the price of the page’s own list', () => {
    const list = Object.fromEntries(testBands(site).flatMap((b) => b.tests.map((t) => [t.id, Number(t.price!.replace(/\D/g, ''))])));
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
  test('without fees no price is left, in any language', async () => {
    for (const lang of LANGS) {
      const s = await siteWith(off('fees'), lang);
      expect(JSON.stringify([checkups(s), testBands(s), vaccines(s), homeFacts(s), meta(s)]), lang).not.toMatch(/₹|\bRs\b/);
    }
  });
});

describe('the report beside "After the check-up"', () => {
  test('one value is ringed in every report, and it is the one that is not as it should be', async () => {
    for (const lang of LANGS) {
      const s = await siteWith({}, lang), normal = s.t('checkups:sheet.report.says.normal');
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
      const s = await siteWith({}, lang), months = Array.from({ length: 12 }, (_, m) => report({ ...s, now: new Date(Date.UTC(2026, m, 15, 6)) }, 'well').month);
      const written = [...checkups(s).flatMap((c) => report(s, c.id).notes), ...months, '0123456789'].join('');
      expect([...new Set(written)].filter((x) => !/\s|\u2060/.test(x) && !(/[\u0900-\u097f\u200c\u200d]/.test(x) ? deva(x) : latin(x))), lang).toEqual([]);
    }
  });
});

describe('the way to the booking', () => {
  const way = async (switches: Record<string, boolean>, id = 'diabetes') => { const s = await siteWith(switches); return bookWay(s, one(s, id)); };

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
    expect([call.kind, call.href]).toEqual(['call', `tel:${site.practice.clinic.phone.tel}`]);
    expect(read(call.say)).toContain('Diabetes check-up');
    const message = (await way(off('booking', 'call')))!, text = new URL(message.href).searchParams.get('text')!;
    expect([message.kind, message.say]).toEqual(['whatsapp', null]);
    expect(text).toMatch(/Diabetes check-up/);
    expect(text.replace(/\u00a0/g, ' ')).toContain('Dr. Arjun');
    expect(text).not.toMatch(/\u2060/);
    expect(await way(off('booking', 'call', 'whatsapp'))).toBeNull();
  });
});

describe('what is off', () => {
  test('no check-ups: none on the page, none in the booking’s note', async () => {
    const s = await siteWith(off('packages'));
    expect([checkups(s), bookingNotes(s)]).toEqual([[], {}]);
  });
  test('no vaccines: a row that is left speaks of none', async () => {
    for (const lang of LANGS) expect(JSON.stringify(checkups(await siteWith(off('vaccines'), lang))), lang).not.toMatch(/vaccin|टीक|वैक्सीन/i);
  });
  test('no fees: the note names the check-up only', async () => expect(bookingNotes(await siteWith(off('fees'))).diabetes!.note).toBe('Diabetes check-up'));
});

describe('a sample at home', () => {
  test.each([['en', '6 pm'], ['hinglish', '6 pm'], ['hi', 'शाम 6 बजे']] as const)('%s: by when to ask', async (lang, time) => {
    const facts = homeFacts(await siteWith({}, lang));
    expect(facts.map((f) => f.id)).toEqual(['where', 'when', 'ask', 'who', 'fee']);
    expect(read(facts[2]!.line)).toContain(time);
  });
  test.each([[9, 'सुबह 9 बजे'], [12, 'दोपहर 12 बजे'], [15, 'दोपहर 3 बजे'], [16, 'शाम 4 बजे']])('in Hindi %d:00 is %s', async (askBy, said) => {
    const s = await siteWith({}, 'hi');
    expect(read(homeFacts({ ...s, checkups: { ...s.checkups!, homeSamples: { ...s.checkups!.homeSamples, askBy } } })[2]!.line)).toContain(said);
  });
  test('no WhatsApp named while it is off', async () => {
    for (const lang of LANGS) expect(JSON.stringify(homeFacts(await siteWith(off('whatsapp'), lang))), lang).not.toMatch(/whatsapp|व्हाट्सऐप/i);
  });
});

describe('the name of the page', () => {
  test.each([[[], /vaccin/i, /check-ups/i], [['packages'], /vaccin/i, null], [['vaccines'], null, /check-ups/i], [['packages', 'vaccines'], null, null]] as [string[], RegExp | null, RegExp | null][])('%o off: its title names what is there, and only that', async (keys, vaccine, checkUp) => {
    const s = await siteWith(off(...keys)), title = read(s.t(titleKey(s)));
    if (vaccine) expect(title).toMatch(vaccine); else expect(title).not.toMatch(/vaccin/i);
    if (checkUp) expect(title).toMatch(checkUp); else expect(title).not.toMatch(/check-up/i);
  });
  test.each(LANGS)('%s: every state has its own true title and description', async (lang) => {
    const home = 'homeCollection', states = [[], ['fees'], ['packages'], ['vaccines'], [home], ['packages', 'vaccines'], ['fees', 'packages', 'vaccines', home]];
    const said = [];
    for (const s of states) said.push(meta(await siteAt(inLang('/check-ups', lang), { switches: off(...s) })));
    for (const m of said) expect(m.title + m.description).not.toMatch(/[{}*]|undefined|false|\u2060/);
    expect(new Set(said.map((m) => m.description)).size).toBe(states.length);
    if (lang === 'en') {
      expect(said[3]!.title + said[3]!.description).not.toMatch(/vaccin/i);
      expect(said[4]!.description.toLowerCase()).not.toContain('home');
    }
  });
});

test('without its data the page stops the build', () => {
  const none = { ...site, checkups: null };
  for (const part of [testBands, testsTray, vaccines, counted, homeFacts, checkups]) expect(() => part(none)).toThrow('src/data/checkups.yaml is missing');
});
test('a test that costs from a price says so', () => expect(read(testBands(site).flatMap((b) => b.tests).find((t) => t.id === 'scan')!.price)).toBe('from ₹1,000'));
