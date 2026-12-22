/* The week board: which day is today, what has passed, who is away, and that it stays true while the page is open.
   Hours (practice.yaml): Dr. Arjun Mon–Sat 9:30–1:30 and 6–9; Dr. Meera Mon–Sat 11–2, and 5:30–8 on Mon, Wed and Fri. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import calendar from '../../../src/components/parts/WeekCalendar.astro?raw';
import { mountWeekCalendars } from '../../../src/components/parts/week-calendar.ts';
import { fromIndiaLocal } from '../../../src/lib/clock.ts';
import { onMinute } from '../../../src/scripts/clock-hook.ts';
import { $, $$, clean, LAPTOP, looked, PHONE, put, shown, size, stylesOf, tabHidden, text, words } from './helpers.ts';
import { siteAt } from './site.ts';
import { weekHtml, weekInput } from './week.ts';

const css = `${stylesOf(calendar)} .wk { --fs-float: 16px; --fs-small: 15px; --paper: #fff; }`;
const at = (india: string): void => { vi.setSystemTime(fromIndiaLocal(india)); };
const day = (n: number): HTMLElement => $$('.wk-day')[n]!;
/** a day as it is read out: its name and every sitting in it */
const read = (n: number): string => $$('.va-sr', day(n)).map((x) => text(x).replace(/^, |\.$/g, '')).join(' | ');
const over = (n = 0): string[] => $$('.wk-block.is-over .va-sr', day(n)).map((x) => text(x).replace(/\.$/, ''));

/** the page as it was drawn at `drawn`, opened at `opened` */
async function open(opened: string, { drawn = opened, path = '/', change = {}, roles }: { drawn?: string; path?: string; change?: Parameters<typeof siteAt>[1]; roles?: Parameters<typeof weekInput>[1] } = {}): Promise<HTMLElement> {
  const input = weekInput(await siteAt(path, change), roles);
  at(opened);
  const board = put(weekHtml(input, fromIndiaLocal(drawn)), css);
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
    expect($('.wk-pill').textContent).toBe('Today 22');
    expect($$('.wk-day.is-today')).toEqual([day(0)]);
    expect(read(0)).toBe('Tuesday 22 | Dr. Arjun, Tuesday 22, 9:30 am–1:30 pm | Dr. Arjun, Tuesday 22, 6:00–9:00 pm | Dr. Meera, Tuesday 22, 11:00 am–2:00 pm');
    expect(read(1)).toContain('Dr. Meera, Wednesday 23, 5:30–8:00 pm');
    expect($('.wk-head', day(1)).textContent).toMatch(/^Wed 23/);
  });

  test('Sunday says that the clinic is closed', async () => {
    await open('2026-12-22T08:00');
    expect(words(day(5))).toContain('Closed');
    expect($$('.wk-block', day(5))).toHaveLength(0);
    expect($$('.wk-day.is-closed')).toEqual([day(5)]);
  });

  test('a sitting is a way to book with that doctor, and says so', async () => {
    await open('2026-12-22T08:00');
    const link = page.getByRole('link', { name: /Dr\. Meera, Wednesday 23, 5:30/ });
    await expect.element(link).toHaveAttribute('href', '/book?doctor=gynaecologist');
    expect(text(link.element())).toMatch(/Book with Dr\. Meera$/);
  });

  test('without booking, calls and WhatsApp the hours stand there, and nothing looks like a button', async () => {
    await open('2026-12-22T08:00', { change: { switches: { booking: false, call: false, whatsapp: false } } });
    expect($$('.wk a')).toHaveLength(0);
    expect(read(1)).toContain('Dr. Meera, Wednesday 23, 5:30–8:00 pm');
  });

  test.each([
    ['/', '9:30–1:30', '6–9 pm', '5:30–8 pm', 'Wed 23'],
    ['/hinglish', '9:30–1:30', '6–9 pm', '5:30–8 pm', 'Budh 23'],
    ['/hi', '9:30–1:30', '6–9', '5:30–8', 'बुध 23'],
  ])('%s writes the hours short, in its own words', async (path, morning, evening, late, name) => {
    await open('2026-12-22T08:00', { path });
    const times = $$('.wk-time', day(1)).map(text);
    expect(times).toEqual([morning, evening, '11–2', late]);
    expect($('.wk-dd', day(1)).textContent).toBe(name);
  });

  test('Hindi says the whole range for a screen reader and gives the part of the day on the axis', async () => {
    await open('2026-12-22T08:00', { path: '/hi' });
    expect(read(0)).toContain('डॉ. अर्जुन, मंगलवार, 22, सुबह 9:30 से दोपहर 1:30 बजे तक');
    expect($('.wk-pill').textContent).toBe('आज 22');
    expect($('.wk-tick.is-first').textContent).toBe('सुबह 9');
    expect(words(day(5))).toContain('बंद');
  });

  test('one doctor: one lane, only her hours', async () => {
    await open('2026-12-22T08:00', { roles: ['gynaecologist'] });
    expect(read(0)).toBe('Tuesday 22 | Dr. Meera, Tuesday 22, 11:00 am–2:00 pm');
    expect($$('.wk-key-name').map(text)).toEqual(['Dr. Meera Mehta']);
    expect($$('.wk-lane', day(0))).toHaveLength(1);
  });

  test('a phone shows seven rows as wide as the screen, with nothing to scroll sideways', async () => {
    await size(PHONE);
    await open('2026-12-22T08:00');
    const tops = $$('.wk-day').map((d) => d.getBoundingClientRect().top);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(new Set(tops).size).toBe(7);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE[0]);
  });
});

describe('leave and holidays', () => {
  const leave = [{ doctor: 'gynaecologist' as const, from: '2026-12-23', to: '2026-12-24' }];

  test.each([['/', 'On leave'], ['/hinglish', null], ['/hi', 'छुट्टी पर']])('%s: a doctor on leave is named as away on those days only, and cannot be booked', async (path, said) => {
    await open('2026-12-22T08:00', { path, change: { leave } });
    const away = $$('.wk-block.is-leave');
    expect(away.map((x) => x.closest<HTMLElement>('.wk-day')!.dataset.date)).toEqual(['2026-12-23', '2026-12-23', '2026-12-24']);
    expect(away.every((x) => x.tagName === 'SPAN')).toBe(true);
    const line = said ?? (await siteAt(path)).t('home:timings.onLeave');
    expect(away.every((x) => $('.wk-leave', x).textContent === line && text($('.va-sr', x)).endsWith(line))).toBe(true);
    expect($$('.wk-block--physician.is-link', day(1))).toHaveLength(2);
  });

  test('leave on a day off is not leave: Sunday stays closed', async () => {
    await open('2026-12-22T08:00', { change: { leave: [{ doctor: 'gynaecologist', from: '2026-12-27', to: '2026-12-27' }] } });
    expect(day(5).classList).toContain('is-closed');
    expect($$('.wk-block.is-leave')).toHaveLength(0);
  });

  test('a closed holiday closes the day; a morning-only day keeps only the morning', async () => {
    await open('2026-12-22T08:00', { change: { holidays: [{ date: '2026-12-25', kind: 'closed' }, { date: '2026-12-26', kind: 'morningOnly' }] } });
    expect(words(day(3))).toContain('Closed');
    expect(read(4)).toBe('Saturday 26 | Dr. Arjun, Saturday 26, 9:30 am–1:30 pm | Dr. Meera, Saturday 26, 11:00 am–2:00 pm');
  });

  test('away on a holiday: closed, not "on leave"', async () => {
    await open('2026-12-22T08:00', { change: { leave, holidays: [{ date: '2026-12-23', kind: 'closed' }] } });
    expect(day(1).classList).toContain('is-closed');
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
    expect(over()).toEqual(['Dr. Arjun, Tuesday 22, 9:30 am–1:30 pm', 'Dr. Meera, Tuesday 22, 11:00 am–2:00 pm']);
  });

  test('a sitting turns quiet at the minute it ends, not before', async () => {
    await open('2026-12-22T13:29');
    expect(over()).toEqual([]);
    vi.advanceTimersByTime(60_100);
    expect(over()).toEqual(['Dr. Arjun, Tuesday 22, 9:30 am–1:30 pm']);
    expect(words($('.wk-now-chip'))).toBe('Now 1:30 pm');
  });

  test('the mark moves down the day with the clock', async () => {
    await open('2026-12-22T10:00');
    const y = (): number => $('.wk-now-line').getBoundingClientRect().top;
    const before = y();
    at('2026-12-22T12:00');
    vi.advanceTimersByTime(60_100);
    expect(y()).toBeGreaterThan(before + 20);
  });

  test.each([['/', 'Today 22', 'Today 23'], ['/hinglish', null, null], ['/hi', 'आज 22', 'आज 23']])('%s: midnight in India passes while the page is open: the new day takes the first place', async (path, before, after) => {
    await open('2026-12-22T23:59', { path });
    if (before) expect($('.wk-pill').textContent).toBe(before);
    expect(day(0).dataset.date).toBe('2026-12-22');
    expect(over()).toHaveLength(3);
    vi.advanceTimersByTime(60_100);
    expect(day(0).dataset.date).toBe('2026-12-23');
    expect(day(6).dataset.date).toBe('2026-12-29');
    if (after) expect($('.wk-pill').textContent).toBe(after);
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
    expect($('.wk-pill').textContent).toBe('Today 23');
    expect(over()).toEqual([]);
    expect(words($('.wk-now-chip'))).toBe('Now 10 am');
  });

  test('a hidden tab rests and catches up when it is seen again', async () => {
    await open('2026-12-22T10:00');
    tabHidden(true);
    vi.advanceTimersByTime(180_000);
    expect(words($('.wk-now-chip'))).toBe('Now 10 am');
    at('2026-12-23T09:45');
    tabHidden(false);
    expect($('.wk-pill').textContent).toBe('Today 23');
    expect(words($('.wk-now-chip'))).toBe('Now 9:45 am');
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

  test('with the live clock switched off nothing claims to be today or now, and no sitting is quiet', async () => {
    await open('2026-12-22T15:00', { change: { switches: { openNow: false } } });
    expect($$('.wk-pill, .wk-now, .is-over')).toHaveLength(0);
    expect($('.wk-dd', day(0)).textContent).toBe('Tue 22');
  });

  test('on a day the clinic is closed there is no mark', async () => {
    await open('2026-12-27T11:00');
    expect($$('.wk-now')).toHaveLength(0);
    expect(words(day(0))).toContain('Closed');
    vi.advanceTimersByTime(60_100);
    expect($$('.wk-now')).toHaveLength(0);
  });

  test('the words on the axis step aside for the time, and come back', async () => {
    await open('2026-12-22T11:55');
    const noon = $$('.wk-tick').find((t) => t.textContent === '12 pm')!;
    expect(noon.classList).toContain('is-under-l');
    at('2026-12-22T15:30');
    vi.advanceTimersByTime(60_100);
    expect($$('.wk-tick.is-under, .wk-tick.is-under-l')).toHaveLength(0);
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
    const said = vi.fn(() => () => {});
    mountWeekCalendars(said);
    await looked();
    expect(said).not.toHaveBeenCalled();
  });

  test('a held clock stays where it is held', async () => {
    const input = { ...weekInput(await siteAt('/')), fixedAt: '2026-12-22T12:30' };
    at('2027-01-05T09:00');
    put(weekHtml(input, fromIndiaLocal('2026-12-22T12:30')), css);
    mountWeekCalendars(onMinute);
    await looked();
    vi.advanceTimersByTime(120_000);
    expect($('.wk-pill').textContent).toBe('Today 22');
    expect(words($('.wk-now-chip'))).toBe('Now 12:30 pm');
  });

  test('the keyboard reaches every sitting, in the order of the days', async () => {
    await open('2026-12-22T08:00', { roles: ['gynaecologist'] });
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe($('.wk-block'));
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement!.closest<HTMLElement>('.wk-day')!.dataset.date).toBe('2026-12-23');
  });
});
