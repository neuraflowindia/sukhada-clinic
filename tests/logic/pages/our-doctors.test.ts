/* Our doctors as it is drawn, and the frame round every page: the week as a strip of days, "Which doctor should I see?" with
   its answers, and what the header, the bar and the foot say. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildStrip, renderStrip, stripKey, type StripInput } from '../../../src/components/practice/week-strip.ts';
import { weekLine } from '../../../src/components/practice/week-line.ts';
import type { DevOverrides } from '../../../src/lib/dev-overrides.ts';
import type { Role, Session } from '../../../src/lib/types.ts';
import { off } from '../helpers.ts';
import { siteAt } from './site-words.ts';
import { decode, markup, start, state, words, type Page } from './site.ts';

const PREFIX = ['', '/hinglish', '/hi'], PAGE = '/doctors';
const plain = (s: string): string => s.replace(/[\u00a0\u2060]/g, (c) => (c === '\u2060' ? '' : ' '));

describe('a doctor’s week as a strip of days', () => {
  /* both doctors sit every morning and every evening but Sunday's; a week with a sitting on every other day is this one */
  const EVERY_OTHER: Session[] = [{ days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00' }, { days: [1, 3, 5], from: '17:30', to: '20:00' }];
  const strip = async (role: Role, now: string, change: DevOverrides = {}, path = '/', { sessions, ...own }: Partial<StripInput> & { sessions?: Session[] } = {}) => {
    const site = await siteAt(path, { now, ...change }), { doctors, holidays, live } = site.clockPayload.input;
    const input: StripInput = { lang: site.lang, doctor: doctors.find((d) => d.role === role)!, holidays, live, today: site.t('status.today'), now: site.t('status.now'), book: `/book?doctor=${role}`, ...own };
    if (sessions) input.doctor = { ...input.doctor, sessions };
    return { input, at: site.now, ...buildStrip(input, site.now), html: renderStrip(input, site.now), key: stripKey(input, site.now) };
  };

  test('seven days from today, one row for each sitting, a lid where the doctor is there', async () => {
    const his = await strip('physician', '2026-12-28T08:00'), hers = await strip('gynaecologist', '2026-12-28T08:00'), other = await strip('gynaecologist', '2026-12-28T08:00', {}, '/', { sessions: EVERY_OTHER });
    const say = (s: typeof his) => s.rows.map((r) => [plain(r.hours), r.lids.join(' ')]);
    expect(his.days.map((d) => d.name)).toEqual(['Today', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(say(his)).toEqual([['10 am–1:30 pm', 'on on on on on on on'], ['6:30–9 pm', 'on on on on on on off']]);
    expect(say(hers)).toEqual([['10:30 am–1 pm', 'on on on on on on on'], ['6:30–8:30 pm', 'on on on on on on off']]);
    expect(say(other)).toEqual([['11 am–2 pm', 'on on on on on on off'], ['5:30–8 pm', 'on off on off on off off']]);
  });
  test('the sitting that is on is lit from its first minute to its last, and then steps back', async () => {
    const today = async (now: string) => (await strip('gynaecologist', now)).rows.map((r) => r.lids[0]);
    expect(await today('2026-12-28T10:29')).toEqual(['on', 'on']);
    expect(await today('2026-12-28T10:30')).toEqual(['now', 'on']);
    expect(await today('2026-12-28T12:59')).toEqual(['now', 'on']);
    expect(await today('2026-12-28T13:00')).toEqual(['over', 'on']);
    expect(await today('2026-12-28T20:30')).toEqual(['over', 'over']);
  });
  test.each([['/', 'Now'], ['/hinglish', 'Abhi'], ['/hi', 'अभी']])('%s: only the sitting that is on says so, in its own bar', async (path, now) => {
    const lit = (html: string): string[] => [...html.matchAll(/<i class="ws-lid is-now"><b>([^<]*)<\/b><\/i>/g)].map((m) => m[1]!);
    expect(lit((await strip('gynaecologist', '2026-12-28T11:30', {}, path)).html)).toEqual([now]);
    expect(lit((await strip('gynaecologist', '2026-12-28T15:00', {}, path)).html)).toEqual([]);
  });
  test('days that follow one another with the same hours are one bar; today, a day off and a free day end it', async () => {
    const bars = async (sessions?: Session[]) => { const s = await strip('physician', '2026-12-28T08:00', {}, '/', { sessions }); return s.html.split('<i class="ws-lid ').slice(1).map((x) => `${x.includes('to-prev') ? '<' : ''}${x.slice(3, x.search(/[ "]/))}${/^[^"]*to-next/.test(x) ? '>' : ''}`); };
    const real = await bars(), other = await bars(EVERY_OTHER);
    const row = (all: string[], n: number): string[] => all.filter((_, i) => i % 2 === n);
    expect(row(real, 0)).toEqual(['on', 'on>', '<on>', '<on>', '<on>', '<on>', '<on']);
    expect(row(real, 1)).toEqual(['on', 'on>', '<on>', '<on>', '<on>', '<on', 'off']);
    expect(row(other, 1)).toEqual(['on', 'off', 'on', 'off', 'on', 'off', 'off']);
  });
  test('no two days are alike in their shortest form', async () => {
    for (const path of ['/', '/hinglish', '/hi']) {
      const letters = (await strip('physician', '2026-12-28T08:00', {}, path)).days.map((d) => d.letter);
      expect(new Set(letters).size, `${path}: ${letters.join(' ')}`).toBe(7);
    }
  });
  test('it is drawn again only when what it shows has changed', async () => {
    const key = async (now: string) => (await strip('physician', now)).key;
    expect(await key('2026-12-28T10:00')).toBe(await key('2026-12-28T12:00'));
    expect(await key('2026-12-28T10:00')).not.toBe(await key('2026-12-28T13:30'));
    expect(await key('2026-12-28T23:59')).not.toBe(await key('2026-12-29T00:00'));
  });
  test('a holiday and leave are empty days; the hours stay', async () => {
    const free = await strip('physician', '2026-12-28T08:00', { holidays: [{ date: '2026-12-30', kind: 'closed' }], leave: [{ doctor: 'physician', from: '2027-01-01', to: '2027-01-02' }] });
    expect(free.rows.map((r) => r.lids.join(' '))).toEqual(['on on off on off off on', 'on on off on off off off']);
    const away = await strip('gynaecologist', '2026-12-28T08:00', { leave: [{ doctor: 'gynaecologist', from: '2026-12-28', to: '2027-01-10' }] });
    expect(away.rows.map((r) => plain(r.hours))).toEqual(['10:30 am–1 pm', '6:30–8:30 pm']);
    expect(away.html).not.toMatch(/<a |is-on|is-now/);
  });
  test('a day the doctor sits leads to that doctor’s booking on that day; an empty one and a day that is over do not', async () => {
    const days = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)" data-book-day="([^"]*)" tabindex="-1"/g)].map((m) => [m[1], m[2]!.slice(5)]);
    const his = await strip('physician', '2026-12-28T21:30', { holidays: [{ date: '2026-12-31', kind: 'closed' }] });
    expect(days(his.html)).toEqual(['12-29', '12-30', '01-01', '01-02', '01-03'].map((d) => ['/book?doctor=physician', d]));
    expect((await strip('physician', '2026-12-28T08:00', {}, '/', { book: null })).html).not.toContain('<a ');
  });
  test('with "open now" off no day is today and nothing is lit', async () => {
    const still = await strip('physician', '2026-12-28T10:00', { switches: off('openNow') });
    expect([still.days[0]!.name, still.days.some((d) => d.today), still.rows[0]!.lids[0]]).toEqual(['Mon', false, 'on']);
    expect(still.html).not.toMatch(/is-today|is-now|is-over/);
  });
  test('Hindi has its own days and times of day', async () => {
    const hers = await strip('gynaecologist', '2026-12-28T08:00', {}, '/hi');
    expect([hers.days[0]!.name, hers.days[1]!.letter, ...hers.rows.map((r) => plain(r.hours))]).toEqual(['आज', 'मं', 'सुबह 10:30–1', 'शाम 6:30–8:30']);
    /* the part of the day stands once in a row's label; the sentence beside the strip says both */
    expect(weekLine(await siteAt('/hi'), 'gynaecologist').map(plain).join()).toContain('सुबह 10:30 से दोपहर 1 बजे');
  });
});

describe('the drawn page', () => {
  let stop: () => Promise<void>, now: ReturnType<typeof state>;
  beforeAll(async () => { stop = await start(); now = state({ now: '2026-12-28T11:30' }); }, 120_000);
  afterAll(() => stop());
  const rows = (page: Page): string[] => page.html.split('<li class="wd-row').slice(1).map((r) => r.slice(0, r.indexOf('</li>')));
  const said = (html: string): string => words(html).split(' · ')[0]!.trim();
  /** one part of a page, from its opening tag to its closing one */
  const part = (page: Page, from: RegExp, to: string): string => { const m = from.exec(page.html); return m ? page.html.slice(m.index, page.html.indexOf(to, m.index)) : ''; };

  test.each(PREFIX)('%s: seven problems, each with its own picture, its doctor’s name and that doctor’s Book', async (lang) => {
    const page = await now(lang + PAGE), all = rows(page), site = await siteAt(lang || '/');
    expect(all).toHaveLength(7);
    expect(new Set(all.map((r) => /data-thing="([^"]+)"/.exec(r)![1])).size).toBe(7);
    for (const r of all) {
      const role = /wd--(\w+)/.exec(r)![1] as Role, name = site.practice.doctors.find((d) => d.role === role)!.name.short[site.lang];
      expect(decode(/class="wd-doc"[^>]*>([^<]*)/.exec(r)![1]!)).toBe(decode(name));
      const book = /<a [^>]*wd-book[^>]*>/.exec(r)![0];
      expect(book).toContain(`doctor=${role}`);
      expect(decode(book)).toContain(`aria-label="${decode(site.t('actions.bookShort'))}: ${decode(name)}, ${decode(/class="wd-what"[^>]*>([^<]*)/.exec(r)![1]!)}"`);
      /* the row is the button, so nothing else in it can be pressed */
      expect(r.match(/<(?:a|button)\b/g)).toHaveLength(1);
    }
    /* no disc with a doctor's initial: beside hours a lone letter is read as a part of the day */
    expect(markup(page.html)).not.toMatch(new RegExp(`>\\s*(?:${site.practice.doctors.map((d) => d.initials).join('|')})\\s*<`));
  });
  test('burning urine: pregnancy stands in the exception alone, with Dr. Parul, for the same day', async () => {
    const urine = rows(await now(PAGE)).at(-1)!, [his, hers] = urine.split('class="wd-or');
    expect(said(his!)).not.toMatch(/pregnan/i);
    expect(plain(hers!)).toContain('Pregnant? Dr. Parul, the same day. Itching too? See Dr. Parul.');
  });
  test.each(PREFIX)('%s: every exception is one line that begins with its condition, and the hospital’s numbers stand only in the red panel', async (lang) => {
    const all = rows(await now(lang + PAGE));
    for (const r of all) expect(decode(/class="wd-or"[^>]*>([^<]*)/.exec(r)![1]!)).toMatch(/^[^.।?]+\? /);
    expect(all.join()).not.toMatch(/\b(?:160|110)\b/);
  });
  test.each(PREFIX)('%s: the danger panel has both numbers as buttons, and the signs of a pregnancy that cannot wait', async (lang) => {
    const page = await now(lang + PAGE), site = await siteAt(lang || '/'), panel = part(page, /<div class="wd-now"/, '<p class="wd-foot"'), { general, ambulance } = site.practice.emergency;
    expect([...panel.matchAll(/href="tel:([^"]*)"/g)].map((m) => m[1])).toEqual([general, ambulance]);
    expect(panel).toContain('160');
    expect(panel).toContain('110');
    expect(said(panel)).toContain(decode(site.t('emergency.dangerHead')));
    for (const line of ['danger', 'pregnant', 'closed']) expect(words(panel), line).toContain(decode(site.t(`practice:which.${line}`)));
  });
  test('a doctor’s booking off: that doctor’s rows call instead, then open WhatsApp, then have no button', async () => {
    const button = async (...keys: string[]) => rows(await state({ switches: off(...keys) })(PAGE)).map((r) => /<a (?=[^>]*wd-book)[^>]*href="([^":?]*[:?])/.exec(r)?.[1] ?? null);
    const his = ['tel:', '/book?', 'tel:', '/book?', 'tel:', '/book?', 'tel:'];
    expect(await button('booking.physician')).toEqual(his);
    expect(await button('booking.physician', 'call')).toEqual(his.map((b) => (b === 'tel:' ? 'https:' : b)));
    expect(await button('booking', 'call', 'whatsapp')).toEqual(Array(7).fill(null));
  });
  test('a photograph carries no sign: whoever is in is said by the strip under it', async () => {
    const page = await now(PAGE), places = page.html.split('<article class="dp-place').slice(1);
    expect(places).toHaveLength(2);
    for (const place of places) expect(place.includes('dp-photo'), 'a sign hangs only where no photograph is').toBe(!place.includes('dp-sign'));
  });
  test('the strip of days stands in the page before any script runs, with the same week in words beside it', async () => {
    const page = await now(PAGE), strips = page.html.match(/<div class="ws [^"]*"[^>]*aria-hidden="true"[^>]*>/g)!;
    expect(strips).toHaveLength(2);
    expect(part(page, /<div class="ws ws--physician/, '</div>')).toMatch(/is-today.*is-now/s);
    expect(words(page.html)).toMatch(/Mon to Sun, 10 am to 1:30 pm.*Mon to Sat, 6:30 to 9 pm.*Mon to Sun, 10:30 am to 1 pm.*Mon to Sat, 6:30 to 8:30 pm/);
  });

  test.each(PREFIX)('%s: Book stands in the header and in the bar of every page but the booking itself', async (lang) => {
    const site = await siteAt(lang || '/'), book = (page: Page) => [/sf-head-book/, /sf-bar-main/].map((c) => new RegExp(`<a [^>]*${c.source}`).test(page.html));
    expect(book(await now(lang + PAGE))).toEqual([true, true]);
    expect(book(await now(site.routes.path('book', site.lang)))[0]).toBe(false);
  });
  test.each(PREFIX)('%s: on My booking nothing asks louder than the booking itself: the header’s Book is quiet, and the phone’s bar has none', async (lang) => {
    const site = await siteAt(lang || '/'), mine = await now(site.routes.path('myBooking', site.lang)), here = await now(lang + PAGE);
    const head = (page: Page): string => /<a [^>]*sf-head-book[^>]*>/.exec(page.html)![0], main = (page: Page): string => /<a [^>]*sf-bar-main[^>]*>/.exec(page.html)![0];
    expect(head(mine)).toMatch(/quiet/);
    expect(head(here)).not.toMatch(/quiet/);
    /* the bar's main place is calling: which doctor, Visit us asks */
    expect(main(mine)).toContain(`href="${site.routes.path('visit', site.lang)}#call"`);
    expect(main(mine)).toMatch(/quiet/);
    expect(main(here)).not.toMatch(/quiet/);
    expect(main(here)).toContain('/book');
  });
  test('the area’s name never parts at a line’s end in the foot of the page', async () => {
    for (const lang of PREFIX) expect(part(await now(lang + PAGE), /<address class="sf-foot-addr"/, '</address>'), lang).toMatch(/Indira(?:\u00a0|&nbsp;|&#160;)Nagar|इंदिरा(?:\u00a0|&nbsp;|&#160;)नगर/);
  });
  test.each([['', 'हिंदी'], ['/hi', 'EN']])('%s: on a phone the language button shows that the other language is there', async (lang, other) => {
    const button = part(await now(lang + PAGE), /<button class="sf-lang-one/, '</button>');
    expect(words(button)).toContain(other);
    /* its spoken name holds what is written on it, in the same order */
    const written = markup(button).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    expect(written).toMatch(new RegExp(`^\\S+ ${other}$`));
    expect(decode(/aria-label="([^"]*)"/.exec(button)![1]!)).toContain(written);
  });
  test('the cards at the end show his stethoscope and her pregnancy wheel; the flower is only on her own note', async () => {
    const tiles = part(await now(PAGE), /<ul class="bt-tiles"/, '</ul>');
    expect(tiles).toMatch(/stethoscope-gold[\s\S]*pregnancy-wheel/);
    expect(tiles).not.toContain('tuberose');
  });
  test.each(PREFIX)('%s: inside the clinic: the two photographs with their words, and beside them the clinic’s own story', async (lang) => {
    const site = await siteAt(lang || '/'), rooms = part(await now(lang + PAGE), /<section class="[^"]*\brm\b/, '</section>');
    expect([...rooms.matchAll(/<img\b[^>]*\ssrc="\/img\/rooms\/(\w+)\./g)].map((m) => m[1])).toEqual(['waiting', 'consulting']);
    for (const room of ['waiting', 'consulting']) for (const k of ['name', 'promise', 'happens', 'picture']) expect(words(rooms), `${room}.${k}`).toContain(decode(site.t(`practice:rooms.${room}.${k}`)));
    expect(words(part(await now(lang + PAGE), /<h3 class="rm-since"/, '</h3>'))).toContain(String(site.practice.clinic.since));
    expect(words(rooms)).toContain(decode(site.t('practice:rooms.story.text')));
  });
  test('the story speaks of two doctors, so with one it goes; so do the pharmacy and the photographs when they are switched off', async () => {
    const rooms = async (...keys: string[]) => words(part(await state({ switches: off(...keys) })(PAGE), /<section class="[^"]*\brm\b/, '</section>'));
    for (const doctor of ['show.physician', 'show.gynaecologist']) {
      const alone = await rooms(doctor);
      expect(alone, doctor).toContain('The consulting room');
      expect(alone, doctor).not.toMatch(/two doctors|1992/);
    }
    expect(await rooms()).toMatch(/drinking water, a toilet and a pharmacy\./);
    expect(await rooms('pharmacy')).toMatch(/drinking water and a toilet\./);
    expect((await rooms('tour')).replace(/[ ·]/g, '')).toBe('');
  });
  test.each(PREFIX)('%s: the registrations: each doctor with the number, then the clinic with what it is accredited by', async (lang) => {
    const { practice, lang: said } = await siteAt(lang || '/'), plate = part(await now(lang + PAGE), /<section class="[^"]*\brg\b/, '</section>');
    const lines = plate.split('<li class="rg-row"').slice(1).map((r) => r.slice(0, r.indexOf('</li>')));
    const cell = (row: string, of: string): string | null => { const m = new RegExp(`class="rg-${of}"[^>]*>([\\s\\S]*?)</(?:h3|p)>`).exec(row); return m && words(m[1]!).split(' · ')[0]!.trim(); };
    expect(lines).toHaveLength(3);
    for (const [i, d] of practice.doctors.entries()) {
      expect(cell(lines[i]!, 'name')).toContain(decode(d.name.full[said]));
      expect(cell(lines[i]!, 'no')).toMatch(new RegExp(`${d.registration}$`));
    }
    /* no registration number is known for the clinic yet: its row says who accredits it, and that body's short name stands large */
    expect(['name', 'by', 'no'].map((k) => cell(lines[2]!, k))).toEqual([decode(practice.clinic.name[said]), expect.stringContaining(decode(practice.clinic.accreditation[0]!.body[said])), decode(practice.clinic.accreditation[0]!.short[said])]);
    expect(lines[2]).not.toContain('va-sr');
  });
  test('the choice of language says "Hinglish" in full', async () => {
    const page = await now(PAGE);
    expect(words(part(page, /<header /, '</header>'))).toMatch(/\bHinglish\b/);
    expect(markup(page.html)).not.toMatch(/>\s*(?:Hing|Hin)\s*</);
  });
});
