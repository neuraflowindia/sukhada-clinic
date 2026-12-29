/* The week board: which day is today, who is in now, what has passed, who is away, and that it stays true while the page is open.
   Hours (practice.yaml): every day in the morning, and every evening but Sunday's; Dr. Sanjay 10–1:30 and 6:30–9, Dr. Parul
   10:30–1 and 6:30–8:30. Where a test needs a doctor on days of her own, or a day without any, it says so (`apart`, `noSunday`). */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import calendar from '../../../src/components/parts/WeekCalendar.astro?raw';
import hindi from '../../../src/styles/i18n.css?raw';
import { mountWeekCalendars, type WeekInput } from '../../../src/components/parts/week-calendar.ts';
import { fromIndiaLocal } from '../../../src/lib/clock.ts';
import { onMinute } from '../../../src/scripts/clock-hook.ts';
import { $, $$, clean, LAPTOP, looked, PHONE, put, shown, size, stylesOf, tabHidden, text, words } from './helpers.ts';
import { siteAt } from './site.ts';
import { weekHtml, weekInput } from './week.ts';

const css = `* { box-sizing: border-box; } .va-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } ${hindi} ${stylesOf(calendar)} .wk { --lh-deva: 1.75; --fs-float: 16px; --fs-small: 15px; --fs-h2: 22px; --dur-2: 1ms; --ease-out: linear; --paper: #fff; }`;
const at = (india: string): void => { vi.setSystemTime(fromIndiaLocal(india)); };
const day = (n: number): HTMLElement => $$('.wk-day')[n]!;
/** a day as it is read out: its name and every sitting in it */
const read = (n: number): string => $$('.wk-head .va-sr, .wk-sit .va-sr', day(n)).map((x) => text(x).replace(/^, |\.$/g, '')).join(' | ');
const said = (kind: string, n = 0): string[] => $$(`.wk-sit.${kind} .va-sr`, day(n)).map((x) => text(x).replace(/\.$/, ''));
const over = (n = 0): string[] => said('is-over', n);

/* what practice.yaml does not have now but the board can draw: a doctor on days of her own (11–2, and 5:30–8 on Monday, Wednesday and Friday) … */
const apart = (input: WeekInput): void => {
  const hers = input.doctors.find((d) => d.role === 'gynaecologist')!;
  hers.sessions = [{ days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00' }, { days: [1, 3, 5], from: '17:30', to: '20:00' }];
};
/* … and a weekday on which nobody sits */
const noSunday = (input: WeekInput): void => { for (const d of input.doctors) d.sessions = d.sessions.map((x) => ({ ...x, days: x.days.filter((n) => n !== 0) })); };

/** the page as it was drawn at `drawn`, opened at `opened` */
async function open(opened: string, { drawn = opened, path = '/', change = {}, roles, layout, alter }: { drawn?: string; path?: string; change?: Parameters<typeof siteAt>[1]; roles?: Parameters<typeof weekInput>[1]; layout?: 'board' | 'strip'; alter?: (input: WeekInput) => void } = {}): Promise<HTMLElement> {
  const input = weekInput(await siteAt(path, change), roles);
  alter?.(input);
  document.documentElement.lang = path === '/hi' ? 'hi' : path === '/hinglish' ? 'hi-Latn' : 'en-IN';
  at(opened);
  const board = put(weekHtml(input, fromIndiaLocal(drawn), layout), css);
  mountWeekCalendars(onMinute);
  await looked();
  return board;
}

beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); await size(LAPTOP); });
afterEach(clean);

describe('the board', () => {
  test('today comes first and is marked; seven days, none of them past', async () => {
    await open('2026-12-22T08:00');
    expect($$('.wk-day').map((d) => d.dataset.date)).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']);
    expect($('.wk-pill').textContent).toBe('Today');
    expect(text($('.wk-dd'))).toBe('Today 22');
    expect($$('.wk-day.is-today')).toEqual([day(0)]);
    expect(read(0)).toBe('Tuesday 22 | Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm | Dr. Sanjay, Tuesday 22, 6:30–9:00 pm | Dr. Parul, Tuesday 22, 10:30 am–1:00 pm | Dr. Parul, Tuesday 22, 6:30–8:30 pm');
    expect(read(1)).toContain('Dr. Parul, Wednesday 23, 6:30–8:30 pm');
    expect($('.wk-head', day(1)).textContent).toMatch(/^Wed 23/);
  });

  test('a doctor who sits on days of her own has them there alone', async () => {
    await open('2026-12-22T08:00', { alter: apart });
    expect(read(0)).toBe('Tuesday 22 | Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm | Dr. Sanjay, Tuesday 22, 6:30–9:00 pm | Dr. Parul, Tuesday 22, 11:00 am–2:00 pm');
    expect(read(1)).toContain('Dr. Parul, Wednesday 23, 5:30–8:00 pm');
  });

  test('today is the tallest day, and names the doctors in its bars', async () => {
    await open('2026-12-22T08:00');
    expect(day(0).offsetHeight).toBeGreaterThan(day(1).offsetHeight * 1.4);
    expect($$('.wk-who', day(0)).map((x) => [text(x), shown(x)])).toEqual([['Dr. Sanjay', true], ['Dr. Sanjay', true], ['Dr. Parul', true], ['Dr. Parul', true]]);
  });

  test('Sunday has its morning and is not a closed day', async () => {
    await open('2026-12-22T08:00');
    expect(read(5)).toBe('Sunday 27 | Dr. Sanjay, Sunday 27, 10:00 am–1:30 pm | Dr. Parul, Sunday 27, 10:30 am–1:00 pm');
    expect($$('.wk-day.is-closed')).toEqual([]);
  });

  test('a day on which nobody sits says that the clinic is closed', async () => {
    await open('2026-12-22T08:00', { alter: noSunday });
    expect(words(day(5))).toContain('Closed');
    expect($$('.wk-sit', day(5))).toHaveLength(0);
    expect($$('.wk-day.is-closed')).toEqual([day(5)]);
  });

  test('a sitting is a way to book with that doctor, and says so', async () => {
    await open('2026-12-22T08:00');
    const link = page.getByRole('link', { name: /Dr\. Parul, Wednesday 23, 6:30/ });
    await expect.element(link).toHaveAttribute('href', '/book?doctor=gynaecologist&day=2026-12-23');
    await expect.element(link).toHaveAttribute('data-book-day', '2026-12-23');
    expect(text(link.element())).toMatch(/Book with Dr\. Parul$/);
  });

  test('without booking, calls and WhatsApp the hours stand there, and nothing looks like a button', async () => {
    await open('2026-12-22T08:00', { change: { switches: { booking: false, call: false, whatsapp: false } } });
    expect($$('.wk a')).toHaveLength(0);
    expect(read(1)).toContain('Dr. Parul, Wednesday 23, 6:30–8:30 pm');
  });

  test.each([
    ['/', '10 am–1:30 pm', '6:30–9 pm', '11 am–2 pm', '5:30–8 pm', 'Wed 23'],
    ['/hinglish', '10 am–1:30 pm', '6:30–9 pm', '11 am–2 pm', '5:30–8 pm', 'Budh 23'],
    ['/hi', 'सुबह 10 – दोपहर 1:30', 'शाम 6:30–9', 'सुबह 11 – दोपहर 2', 'शाम 5:30–8', 'बुध 23'],
  ])('%s writes every sitting so that it can be read alone, in its own words', async (path, morning, evening, hers, late, name) => {
    await open('2026-12-22T08:00', { path, alter: apart });
    expect($$('.wk-hours', day(1)).map(text)).toEqual([morning, evening, hers, late]);
    expect(text($('.wk-dd', day(1)))).toBe(name);
  });

  test.each([['the strip on a laptop', LAPTOP, 'strip'], ['the board on a laptop', LAPTOP, 'board'], ['the board on a tall laptop', [1920, 1080], 'board']] as const)('Hindi hours that cross noon stay inside their bar, neither half broken: %s', async (_, screen, layout) => {
    await size(screen);
    await open('2026-12-22T08:00', { path: '/hi', roles: ['gynaecologist'], layout });
    const noon = $$('.wk-hours.is-noon').filter(shown);
    expect(noon.length).toBeGreaterThan(4);
    for (const hours of noon) {
      const bar = hours.closest('.wk-sit')!.getBoundingClientRect();
      const halves = [...hours.children].map((x) => x.getClientRects());
      expect(halves.map((x) => x.length)).toEqual([1, 1]);
      const who = $$('.wk-who', hours.closest<HTMLElement>('.wk-sit')!).filter(shown)[0];
      if (who) expect(who.getBoundingClientRect().top, 'the name over the hours stands clear of the bar\'s edge').toBeGreaterThan(bar.top + 2.5);
      for (const [half] of halves) { expect(half!.left).toBeGreaterThanOrEqual(bar.left); expect(half!.right).toBeLessThanOrEqual(bar.right); expect(half!.bottom).toBeLessThanOrEqual(bar.bottom + 2); }   // 2: the empty foot of the line, under the letters
    }
  });

  test.each([['a phone', PHONE], ['a small phone', [360, 640]], ['a tablet', [768, 1024]]] as const)('in Hindi, %s has "सुबह" and "शाम" once, over the columns, and only figures in the bars, each on one line', async (_, screen) => {
    await size(screen);
    for (const roles of [undefined, ['gynaecologist' as const]]) {
      clean();
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      const board = await open('2026-12-22T08:00', { path: '/hi', roles });
      const parts = $('.wk-parts', board);
      expect([shown(parts), $$('span', parts).map(text)]).toEqual([true, ['सुबह', 'शाम']]);
      const [morning, evening] = $$('span', parts).map((x) => x.getBoundingClientRect());
      const bars = $$('.wk-sit', board).filter(shown);
      expect(bars.length).toBe(screen[0] > 720 ? (roles ? 13 : 26) : roles ? 5 : 10);
      for (const bar of bars) {
        const hours = $$('.wk-hours, .wk-bare', bar).filter(shown), box = bar.getBoundingClientRect(), column = bar.classList.contains('is-late') ? evening! : morning!;
        expect(hours.map(text).join()).toMatch(/^\d{1,2}(:\d\d)?–\d{1,2}(:\d\d)?$/);
        expect(hours[0]!.getClientRects()).toHaveLength(1);
        expect(box.height).toBeLessThanOrEqual(48);
        if (!bar.closest('.is-today')) expect(Math.abs((box.left + box.right) / 2 - (column.left + column.right) / 2)).toBeLessThan(4);
        /* read out, the hours are whole */
        expect(text($('.va-sr', bar))).toMatch(/(सुबह|शाम) .* बजे तक/);
      }
    }
  });
  test('a sitting that begins outside its column\'s own part of the day keeps its words', async () => {
    await size(PHONE);
    const input = weekInput(await siteAt('/hi'), ['gynaecologist']);
    input.doctors[0]!.sessions = [{ days: [1, 2, 3, 4, 5, 6], from: '12:30', to: '14:00' }, { days: [1, 2, 3, 4, 5, 6], from: '17:30', to: '20:00' }] as unknown as typeof input.doctors[0]['sessions'];
    put(weekHtml(input, fromIndiaLocal('2026-12-22T08:00')), css);
    const [noon, evening] = $$('.wk-sit', $('.wk-group')).map((b) => $$('.wk-hours, .wk-bare', b).filter(shown).map(text).join());
    expect(noon).toContain('दोपहर');
    expect(evening).toBe('5:30–8');
  });
  test.each([['/'], ['/hinglish']])('%s: a bar says its own am and pm, so nothing stands over the columns', async (path) => {
    await size(PHONE);
    await open('2026-12-22T08:00', { path });
    expect($$('.wk-parts, .wk-bare')).toHaveLength(0);
  });

  test.each([['/', ['S', 'P']], ['/hinglish', ['S', 'P']], ['/hi', ['सं', 'पा']]])("%s: a bar carries its doctor's letter", async (path, letters) => {
    await open('2026-12-22T08:00', { path });
    expect($$('.wk-legend .wk-disc').map(text)).toEqual(letters);
    expect($$('.wk-sit > .wk-disc', day(1)).map(text)).toEqual([letters[0], letters[0], letters[1], letters[1]]);
  });

  test('a month that begins inside the week is named', async () => {
    await open('2026-12-28T08:00');
    expect(text($('.wk-dd', day(4)))).toBe('Fri 1 Jan');
    expect(text($('.wk-dd', day(5)))).toBe('Sat 2');
    expect(read(4)).toContain('Friday 1 January');
  });
  test.each([PHONE, LAPTOP])('in Hindi that month stands whole, inside its day', async (...screen) => {
    await size(screen as unknown as readonly [number, number]);
    await open('2026-12-28T08:00', { path: '/hi' });
    expect(text($('.wk-dd', day(4)))).toBe('शुक्र 1 जनवरी');
    const month = $('.wk-dm', day(4)).getBoundingClientRect();
    expect(month.right).toBeLessThanOrEqual($('.wk-track', day(4)).getBoundingClientRect().left);
  });

  test('Hindi says the whole range for a screen reader and the part of the day over the rows', async () => {
    await open('2026-12-22T08:00', { path: '/hi' });
    expect(read(0)).toContain('डॉ. संजय, मंगलवार, 22, सुबह 10:00 से दोपहर 1:30 बजे तक');
    expect(text($('.wk-dd'))).toBe('आज 22');
    expect($('.wk-tick.is-first').textContent).toBe('सुबह 10');
    clean();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await open('2026-12-22T08:00', { path: '/hi', alter: noSunday });
    expect(words(day(5))).toContain('बंद');
  });

  test('one doctor: one lane, only her hours', async () => {
    await open('2026-12-22T08:00', { roles: ['gynaecologist'] });
    expect(read(0)).toBe('Tuesday 22 | Dr. Parul, Tuesday 22, 10:30 am–1:00 pm | Dr. Parul, Tuesday 22, 6:30–8:30 pm');
    expect($$('.wk-key-name').map(text)).toEqual(['Dr. Parul Gupta']);
    expect($$('.wk-lane', day(0))).toHaveLength(1);
  });

  test.each([['a tablet', [768, 1024]], ['a laptop', LAPTOP]] as const)('%s shows seven rows as wide as the screen, with nothing to scroll sideways', async (_, screen) => {
    await size(screen);
    await open('2026-12-22T08:00');
    const tops = $$('.wk-day').map((d) => d.getBoundingClientRect().top);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(new Set(tops).size).toBe(7);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(screen[0]);
  });

  test.each([['a phone', PHONE, '/'], ['a laptop', LAPTOP, '/'], ['a narrow phone', [320, 640], '/'], ['a narrow phone', [320, 640], '/hinglish'], ['a narrow phone', [320, 640], '/hi']] as const)('on %s %s no hours break over two lines or run past their bar (%s)', async (_, screen, path) => {
    await size(screen as unknown as readonly [number, number]);
    await open('2026-12-22T08:00', { path });
    const bars = $$('.wk-sit').filter(shown);
    expect(bars.length).toBeGreaterThan(screen === LAPTOP ? 15 : 9);
    for (const bar of bars) {
      const hours = $$('.wk-hours, .wk-bare', bar).find(shown)!, box = bar.getBoundingClientRect(), line = hours.getBoundingClientRect();
      expect(hours.getClientRects()).toHaveLength(1);
      expect(line.left).toBeGreaterThanOrEqual(box.left);
      expect(line.right).toBeLessThanOrEqual(box.right);
      expect(box.height).toBeGreaterThanOrEqual(screen === LAPTOP ? 32 : 40);
    }
  });

  test('on a laptop a bar lies at its true hours, and the empty afternoon is folded to a narrow crease', async () => {
    await open('2026-12-22T08:00');
    const track = $('.wk-track', day(1)).getBoundingClientRect();
    /* he is there from the first minute of both halves to the last, she begins half an hour later in the morning and stops half an hour before */
    expect($$('.wk-tick').map(text)).toEqual(['10 am', '12 pm', '1:30 pm', '6:30 pm', '9 pm']);
    const [hisMorning, hisEvening] = $$('.wk-lane--physician .wk-sit', day(1)).map((x) => x.getBoundingClientRect());
    const [herMorning, herEvening] = $$('.wk-lane--gynaecologist .wk-sit', day(1)).map((x) => x.getBoundingClientRect());
    const hour = hisMorning!.width / 3.5;
    expect(hisEvening!.width / hour).toBeCloseTo(2.5, 1);
    expect(herMorning!.width / hour).toBeCloseTo(2.5, 1);
    expect(herEvening!.width / hour).toBeCloseTo(2, 1);
    expect((herMorning!.left - hisMorning!.left) / hour).toBeCloseTo(0.5, 1);
    expect(herEvening!.left).toBeCloseTo(hisEvening!.left, 0);
    expect(hisMorning!.left).toBeCloseTo(track.left, 0);
    expect(hisEvening!.right).toBeCloseTo(track.right, 0);
    /* five empty hours take a twentieth of the board */
    expect((hisEvening!.left - hisMorning!.right) / track.width).toBeCloseTo(0.05, 2);
    /* each half's first and last hour stands over the bars that begin and end there */
    const [first, , noon, evening, last] = $$('.wk-tick').map((x) => x.getBoundingClientRect());
    expect(first!.left).toBeCloseTo(hisMorning!.left, 0);
    expect(noon!.right).toBeCloseTo(hisMorning!.right, 0);
    expect(evening!.left).toBeCloseTo(hisEvening!.left, 0);
    expect(last!.right).toBeCloseTo(hisEvening!.right, 0);
    expect(noon!.right).toBeLessThan(evening!.left);
  });
  test('a day without two empty hours in it is not folded', async () => {
    const all = [0, 1, 2, 3, 4, 5, 6];
    await open('2026-12-22T08:00', { alter: (input) => { for (const d of input.doctors) d.sessions = [{ days: all, from: '09:00', to: '13:00' }, { days: all, from: '14:30', to: '17:00' }]; } });
    expect($$('[data-folded]')).toHaveLength(0);
    expect($$('.wk-tick').map(text)).toEqual(['9 am', '12 pm', '3 pm', '5 pm']);
    const track = $('.wk-track', day(1)).getBoundingClientRect(), late = $$('.wk-sit', day(1))[1]!.getBoundingClientRect();
    expect((late.left - track.left) / track.width).toBeCloseTo(5.5 / 8, 2);
  });

  test.each([['books', true], ['calls', false]] as const)('every control %s one doctor: no button stands there that names none', async (_, booking) => {
    await open('2026-12-22T08:00', { change: { switches: { booking } } });
    const links = $$<HTMLAnchorElement>('.wk a');
    expect(links.length).toBeGreaterThan(20);
    for (const a of links) {
      const his = a.matches('.wk-sit--physician');
      expect(text(a)).toMatch(his ? /Dr\. Sanjay$/ : /Dr\. Parul$/);
      /* a call has no use for a day */
      if (!booking) expect([a.getAttribute('href'), a.hasAttribute('data-book-day')]).toEqual([his ? 'tel:+919415049410' : 'tel:+919838655095', false]);
    }
  });

  test("on one doctor's page what a sitting does opens under its day and covers none", async () => {
    await open('2026-12-22T08:00', { roles: ['gynaecologist'], layout: 'strip' });
    const bar = $('.wk-sit', day(1)), tip = $('.wk-tip', bar);
    expect(getComputedStyle(tip).opacity).toBe('0');
    await userEvent.hover(bar);
    await expect.element(tip).toHaveStyle({ opacity: '1' });
    expect(text(tip)).toBe('Book with Dr. Parul');
    const top = tip.getBoundingClientRect().top;
    for (const d of $$('.wk-day')) expect(d.getBoundingClientRect().bottom).toBeLessThanOrEqual(top);
  });
});

describe('leave and holidays', () => {
  const leave = [{ doctor: 'gynaecologist' as const, from: '2026-12-23', to: '2026-12-24' }];

  test.each([['/', 'On leave'], ['/hinglish', null], ['/hi', 'छुट्टी पर']])('%s: a doctor on leave is named as away on those days only, and cannot be booked', async (path, line) => {
    await open('2026-12-22T08:00', { path, change: { leave } });
    const away = $$('.wk-day .wk-sit.is-leave');
    expect(away.map((x) => x.closest<HTMLElement>('.wk-day')!.dataset.date)).toEqual(['2026-12-23', '2026-12-23', '2026-12-24', '2026-12-24']);
    expect(away.every((x) => x.tagName === 'SPAN')).toBe(true);
    const told = line ?? (await siteAt(path)).t('home:timings.onLeave');
    expect(away.every((x) => $('.wk-leave', x).textContent === told && text($('.va-sr', x)).endsWith(told))).toBe(true);
    expect($$('.wk-sit--physician.is-link', day(1))).toHaveLength(2);
  });

  test('leave on a day off is not leave: a closed Sunday stays closed', async () => {
    await open('2026-12-22T08:00', { alter: noSunday, change: { leave: [{ doctor: 'gynaecologist', from: '2026-12-27', to: '2026-12-27' }] } });
    expect(day(5).classList).toContain('is-closed');
    expect($$('.wk-sit.is-leave')).toHaveLength(0);
  });

  test('a closed holiday closes the day; a morning-only day keeps only the morning', async () => {
    await open('2026-12-22T08:00', { change: { holidays: [{ date: '2026-12-25', kind: 'closed' }, { date: '2026-12-26', kind: 'morningOnly' }] } });
    expect(words(day(3))).toContain('Closed');
    expect(read(4)).toBe('Saturday 26 | Dr. Sanjay, Saturday 26, 10:00 am–1:30 pm | Dr. Parul, Saturday 26, 10:30 am–1:00 pm');
  });

  test.each([['/', 'No evening'], ['/hinglish', 'Shaam ko nahi'], ['/hi', 'शाम को नहीं']])('%s: in the strip of one doctor an open day without an evening says so, and only such a day', async (path, line) => {
    const said = (n: number): string => { const lane = $$('.wk-lane', day(n))[0]; return lane ? getComputedStyle(lane, '::after').content : 'none'; };
    /* Sunday 27: she sits in the morning only; Wednesday 23: both; Friday 25: closed for a holiday */
    const change = { holidays: [{ date: '2026-12-25', kind: 'closed' as const }] };
    await open('2026-12-22T08:00', { path, change, roles: ['gynaecologist'], layout: 'strip' });
    expect(said(5)).toContain(`"${line}"`);
    expect(said(1)).not.toContain(line);
    expect(said(3)).not.toContain(line);
  });
  test.each([['/', 'No evening'], ['/hinglish', 'Shaam ko nahi'], ['/hi', 'शाम को नहीं']])('%s: on the board a day with a morning only says so once, where the evenings stand', async (path, line) => {
    await open('2026-12-22T08:00', { path });
    expect($$('.wk-none').filter(shown).map((x) => [x.closest<HTMLElement>('.wk-day')!.dataset.date, text(x)])).toEqual([['2026-12-27', line]]);
    const none = $('.wk-none', day(5)).getBoundingClientRect(), evening = $('.wk-sit.is-late', day(4)).getBoundingClientRect();
    expect(none.left).toBeCloseTo(evening.left, 0);
    expect(none.right).toBeCloseTo(evening.right, 0);
  });
  test('where one doctor sits in the evening the board does not say "No evening": the bar speaks', async () => {
    await open('2026-12-22T08:00', { alter: apart });
    expect($$('.wk-none', day(0))).toHaveLength(0);
  });

  test('away on a holiday: closed, not "on leave"', async () => {
    await open('2026-12-22T08:00', { change: { leave, holidays: [{ date: '2026-12-23', kind: 'closed' }] } });
    expect(day(1).classList).toContain('is-closed');
  });
});

describe('phones: today, then the days with the same hours together', () => {
  beforeEach(() => size(PHONE));
  const groups = (): string[] => $$('.wk-group').filter(shown).map((g) => text($('.wk-group-name', g)));
  const links = (g: number): Array<string | undefined> => $$<HTMLAnchorElement>('.wk-sit.is-link', $$('.wk-group')[g]!).map((a) => a.dataset.bookDay);

  test.each([['/', ['Mon–Sat', 'Sunday']], ['/hi', ['सोम–शनि', 'रविवार']]])('%s: three rows in place of seven', async (path, names) => {
    await open('2026-12-23T08:00', { path });
    expect($$('.wk-day').filter(shown)).toEqual([day(0)]);
    expect(groups()).toEqual(names);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE[0]);
  });
  test('a bar books its own doctor on the first of those days, and is read out with them', async () => {
    await open('2026-12-23T08:00');
    expect(links(0)).toEqual(['2026-12-24', '2026-12-24', '2026-12-24', '2026-12-24']);
    expect(links(1)).toEqual(['2026-12-27', '2026-12-27']);
    const hers = $<HTMLAnchorElement>('.wk-sit--gynaecologist', $$('.wk-group')[0]!);
    expect(hers.getAttribute('href')).toBe('/book?doctor=gynaecologist&day=2026-12-24');
    expect(text($('.va-sr', hers))).toBe('Dr. Parul, Mon–Sat, 10:30 am–1:00 pm.');
    expect($$('.wk-none').filter(shown).map((x) => text($('.wk-group-name', x.closest<HTMLElement>('.wk-group')!)))).toEqual(['Sunday']);
  });
  test.each([['Sunday', '2026-12-27', ['Mon–Sat']], ['Saturday', '2026-12-26', ['Mon–Sat', 'Sunday']]])('on %s the rows after today are those still to come', async (_, now, names) => {
    await open(`${now}T08:00`);
    expect(groups()).toEqual(names);
  });
  test('a holiday and leave stand first by their date, and their days leave the row of the week', async () => {
    await open('2026-12-22T08:00', { change: { holidays: [{ date: '2026-12-25', kind: 'closed' }], leave: [{ doctor: 'gynaecologist', from: '2026-12-23', to: '2026-12-24' }] } });
    expect(groups()).toEqual(['Wed 23 – Thu 24', 'Fri 25', 'Mon, Tue and Sat', 'Sunday']);
    const [away, closed] = $$('.wk-group');
    expect($$('.is-leave', away!).filter(shown)).toHaveLength(2);
    expect(links(0)).toEqual(['2026-12-23', '2026-12-23']);
    expect(words(closed!)).toContain('Closed');
    expect($$('a', closed!)).toHaveLength(0);
  });
  test('a doctor on days of her own: each kind of day has its row', async () => {
    await open('2026-12-22T08:00', { alter: apart });
    expect(groups()).toEqual(['Mon, Wed and Fri', 'Tue, Thu and Sat', 'Sunday']);
  });
  test('midnight passes: the groups are drawn again with the new day', async () => {
    await open('2026-12-22T23:59');
    expect(links(0)[0]).toBe('2026-12-23');
    vi.advanceTimersByTime(60_100);
    expect(links(0)[0]).toBe('2026-12-24');
  });
});

describe('the time that passes', () => {
  test('while a doctor sits, the mark says what time it is; outside the hours it rests', async () => {
    await open('2026-12-22T11:40');
    expect(shown($('.wk-now'))).toBe(true);
    expect(words($('.wk-now-chip'))).toBe('Now 11:40 am');
    expect(over()).toEqual([]);
    expect($('.wk-now').classList).not.toContain('is-off');
    at('2026-12-22T15:00');
    vi.advanceTimersByTime(60_100);
    expect($('.wk-now').classList).toContain('is-off');
    expect(over()).toEqual(['Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm', 'Dr. Parul, Tuesday 22, 10:30 am–1:00 pm']);
  });

  test('whoever is in now is lit, and only for as long', async () => {
    await open('2026-12-22T10:00', { alter: apart });
    expect(said('is-now')).toEqual(['Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm']);
    at('2026-12-22T11:00');
    vi.advanceTimersByTime(60_100);
    expect(said('is-now')).toEqual(['Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm', 'Dr. Parul, Tuesday 22, 11:00 am–2:00 pm']);
    at('2026-12-22T13:30');
    vi.advanceTimersByTime(60_100);
    expect(said('is-now')).toEqual(['Dr. Parul, Tuesday 22, 11:00 am–2:00 pm']);
    at('2026-12-22T15:00');
    vi.advanceTimersByTime(60_100);
    expect(said('is-now')).toEqual([]);
  });

  test('a sitting turns quiet at the minute it ends, not before', async () => {
    await open('2026-12-22T13:29', { alter: apart });
    expect(over()).toEqual([]);
    vi.advanceTimersByTime(60_100);
    expect(over()).toEqual(['Dr. Sanjay, Tuesday 22, 10:00 am–1:30 pm']);
    expect(words($('.wk-now-chip'))).toBe('Now 1:30 pm');
  });

  test('the mark moves along the day with the clock, behind the bars and over no word', async () => {
    await open('2026-12-22T10:00');
    const line = (): DOMRect => $('.wk-now-line').getBoundingClientRect();
    const before = line().left;
    at('2026-12-22T12:00');
    vi.advanceTimersByTime(60_100);
    expect(line().left).toBeGreaterThan(before + 60);
    /* its chip has a line of its own, between the hours over the rows and the first bar */
    const bar = $('.wk-lane--physician .wk-sit', day(0)), chip = $('.wk-now-chip').getBoundingClientRect();
    expect(chip.bottom).toBeLessThanOrEqual(bar.getBoundingClientRect().top);
    expect(chip.top).toBeGreaterThanOrEqual($('.wk-axis').getBoundingClientRect().bottom);
    /* every bar is drawn after the line, so the line passes behind it */
    expect($('.wk-now').compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([getComputedStyle($('.wk-now')).zIndex, getComputedStyle(bar).position]).toEqual(['auto', 'absolute']);
  });

  test.each([['/', 'Today 22', 'Today 23'], ['/hinglish', null, null], ['/hi', 'आज 22', 'आज 23']])('%s: midnight in India passes while the page is open: the new day takes the first place', async (path, before, after) => {
    await open('2026-12-22T23:59', { path });
    if (before) expect(text($('.wk-dd'))).toBe(before);
    expect(day(0).dataset.date).toBe('2026-12-22');
    expect(over()).toHaveLength(4);
    vi.advanceTimersByTime(60_100);
    expect(day(0).dataset.date).toBe('2026-12-23');
    expect(day(6).dataset.date).toBe('2026-12-29');
    if (after) expect(text($('.wk-dd'))).toBe(after);
    expect(over()).toEqual([]);
    vi.advanceTimersByTime(60_100);
    expect($$('.wk-day.is-today')).toHaveLength(1);
  });

  test('it is the day in India that counts, wherever the reader is', async () => {
    const input = weekInput(await siteAt('/'));
    vi.setSystemTime(new Date('2026-12-22T18:29:00Z'));      // 23:59 in India
    put(weekHtml(input, new Date()), css);
    expect(day(0).dataset.date).toBe('2026-12-22');
    vi.setSystemTime(new Date('2026-12-22T18:30:00Z'));      // midnight in India, still Tuesday evening in London
    mountWeekCalendars(onMinute);
    expect(day(0).dataset.date).toBe('2026-12-23');
  });

  test('a page kept from yesterday shows today as soon as it opens', async () => {
    await open('2026-12-23T10:00', { drawn: '2026-12-22T20:00' });
    expect(text($('.wk-dd'))).toBe('Today 23');
    expect(over()).toEqual([]);
    expect(words($('.wk-now-chip'))).toBe('Now 10 am');
  });

  test('a page kept since the morning is right as soon as it opens', async () => {
    await open('2026-12-22T18:30', { drawn: '2026-12-22T10:15' });
    expect(said('is-now')).toEqual(['Dr. Sanjay, Tuesday 22, 6:30–9:00 pm', 'Dr. Parul, Tuesday 22, 6:30–8:30 pm']);
    expect(over()).toHaveLength(2);
  });

  test('a hidden tab rests and catches up when it is seen again', async () => {
    await open('2026-12-22T10:00');
    tabHidden(true);
    vi.advanceTimersByTime(180_000);
    expect(words($('.wk-now-chip'))).toBe('Now 10 am');
    at('2026-12-23T10:45');
    tabHidden(false);
    expect(text($('.wk-dd'))).toBe('Today 23');
    expect(words($('.wk-now-chip'))).toBe('Now 10:45 am');
  });

  test('off the screen it rests; scrolled back to, it is right again', async () => {
    await open('2026-12-22T10:00');
    put('<div style="height:4000px"></div>');
    window.scrollTo(0, 4000);
    await looked();
    at('2026-12-22T12:15');
    vi.advanceTimersByTime(120_000);
    expect(words($('.wk-now-chip'))).toBe('Now 10 am');
    window.scrollTo(0, 0);
    await looked();
    expect(words($('.wk-now-chip'))).toBe('Now 12:17 pm');
  });

  test('with the live clock switched off nothing claims to be today or now, and no sitting is lit or quiet', async () => {
    await open('2026-12-22T15:00', { change: { switches: { openNow: false } } });
    expect($$('.wk-pill, .wk-now, .is-over, .is-now')).toHaveLength(0);
    expect(text($('.wk-dd', day(0)))).toBe('Tue 22');
  });

  test('on a day the clinic is closed there is no mark', async () => {
    await open('2026-12-27T11:00', { alter: noSunday });
    expect($$('.wk-now')).toHaveLength(0);
    expect(words(day(0))).toContain('Closed');
    vi.advanceTimersByTime(60_100);
    expect($$('.wk-now')).toHaveLength(0);
  });
});

describe('odd boards', () => {
  test('a board without its data stays as the server drew it', async () => {
    const input = weekInput(await siteAt('/'));
    at('2026-12-23T10:00');
    const board = put(weekHtml(input, fromIndiaLocal('2026-12-22T10:00')), css);
    $('script', board).textContent = '{broken';
    mountWeekCalendars(onMinute, board.parentElement!);
    expect(day(0).dataset.date).toBe('2026-12-22');
    clean();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    at('2026-12-23T10:00');
    const bare = put(weekHtml(input, fromIndiaLocal('2026-12-22T10:00')), css);
    $('script', bare).remove();
    mountWeekCalendars(onMinute, bare.parentElement!);
    expect(day(0).dataset.date).toBe('2026-12-22');
  });

  test('wired once, however often it is asked', async () => {
    await open('2026-12-22T10:00');
    const asked = vi.fn(() => () => {});
    mountWeekCalendars(asked);
    await looked();
    expect(asked).not.toHaveBeenCalled();
  });

  test('a held clock stays where it is held', async () => {
    const input = { ...weekInput(await siteAt('/')), fixedAt: '2026-12-22T12:30' };
    at('2027-01-05T09:00');
    put(weekHtml(input, fromIndiaLocal('2026-12-22T12:30')), css);
    mountWeekCalendars(onMinute);
    await looked();
    vi.advanceTimersByTime(120_000);
    expect(text($('.wk-dd'))).toBe('Today 22');
    expect(words($('.wk-now-chip'))).toBe('Now 12:30 pm');
  });

  test('the keyboard reaches every sitting, in the order of the days', async () => {
    await open('2026-12-22T08:00', { roles: ['gynaecologist'] });
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe($('.wk-sit'));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe($$('.wk-sit', day(0))[1]);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement!.closest<HTMLElement>('.wk-day')!.dataset.date).toBe('2026-12-23');
  });
});
