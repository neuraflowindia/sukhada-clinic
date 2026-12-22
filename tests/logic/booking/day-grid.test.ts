/* A day's visits as the clinic keeps them: a time always stands in the same place. */
import { describe, expect, test } from 'vitest';
import { dayGrid, nearest, type SessionGrid } from '../../../src/lib/booking/day-grid.ts';
import type { Day, Provider } from '../../../src/lib/booking/engine.ts';

const TUESDAY = '2026-12-22';
const iso = (time: string): string => new Date(`${TUESDAY}T${time}:00+05:30`).toISOString();
const slot = (time: string): Day['slots'][number] => ({ starts_at: iso(time), ends_at: new Date(Date.parse(iso(time)) + 1_200_000).toISOString() });
const day = (free: string[], taken: string[] = []): Day => ({ date: TUESDAY, day: 'open', slots: free.map(slot), taken: taken.map(iso) });
const doctor = (...hours: Array<[start: string, end: string, weekday?: number]>): Provider =>
  ({ id: 'physician', booking: true, payment: 'direct', services: [], hours: hours.map(([start, end, weekday = 1]) => ({ start, end, weekday })) });
const TOMORROW = { date: '2026-12-21', minutes: 0 };
const at = (time: string): { date: string; minutes: number } => ({ date: TUESDAY, minutes: Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) });
/** "09:30" for a free time, "(09:50)" for one that is not */
const read = (s: SessionGrid): string[] => s.cells.map((c) => {
  const t = `${String(Math.floor(c.minutes / 60)).padStart(2, '0')}:${String(c.minutes % 60).padStart(2, '0')}`;
  return c.slot ? t : `(${t})`;
});

describe('a time’s place', () => {
  test('every visit of the session stands in the grid, free or not, three to an hour', () => {
    const [morning] = dayGrid(day(['09:50', '10:30'], ['10:10']), doctor(['09:30', '11:00']), 20, TOMORROW);
    expect(morning).toMatchObject({ part: 'morning', columns: 3, free: true });
    expect(read(morning!)).toEqual(['(09:30)', '09:50', '(10:10)', '10:30']);
  });

  test('a visit that would run past closing time is not offered', () => {
    const [s] = dayGrid(day([]), doctor(['09:30', '10:20']), 20, TOMORROW);
    expect(read(s!)).toEqual(['(09:30)', '(09:50)']);
  });

  test.each([[15, 4], [20, 3], [30, 3], [10, 3], [25, 3]])('visits of %i minutes stand %i in a row', (minutes, columns) => {
    expect(dayGrid(day([]), doctor(['09:00', '11:00']), minutes, TOMORROW)[0]!.columns).toBe(columns);
  });

  test('hours that run on past noon and past five are parted there', () => {
    const parts = dayGrid(day(['11:40', '12:00', '17:00']), doctor(['11:40', '12:20'], ['16:40', '17:20']), 20, TOMORROW);
    expect(parts.map((s) => [s.part, read(s)])).toEqual([
      ['morning', ['11:40']], ['afternoon', ['12:00']], ['afternoon', ['(16:40)']], ['evening', ['17:00']],
    ]);
  });

  test('the sessions stand in the order of the day, however the hours were written down', () => {
    expect(dayGrid(day([]), doctor(['18:00', '19:00'], ['09:00', '10:00']), 20, TOMORROW).map((s) => s.part)).toEqual(['morning', 'evening']);
  });

  test('only that weekday’s hours count', () => {
    expect(dayGrid(day([]), doctor(['09:00', '10:00', 0], ['18:00', '19:00', 1]), 20, TOMORROW).map((s) => s.part)).toEqual(['evening']);
  });

  test('a session with nothing free says so', () => {
    expect(dayGrid(day([], ['09:00', '09:20', '09:40']), doctor(['09:00', '10:00']), 20, TOMORROW)[0]!.free).toBe(false);
  });
});

describe('a day with hours of its own', () => {
  test('stands as the booking system gave it, in order, a time once', () => {
    const sunday = dayGrid(day(['16:10', '10:10'], ['10:30', '10:10']), doctor(['18:00', '19:00', 3]), 20, TOMORROW);
    expect(sunday.map((s) => [s.part, read(s)])).toEqual([['morning', ['10:10', '(10:30)']], ['afternoon', ['16:10']]]);
  });
  test('one time outside the usual hours is enough: no time is lost', () => {
    const all = dayGrid(day(['09:00', '14:15']), doctor(['09:00', '10:00']), 20, TOMORROW).flatMap(read);
    expect(all).toEqual(['09:00', '14:15']);
  });
  test('a doctor who is not known still shows the times that came', () => {
    expect(dayGrid(day(['10:10']), undefined, 20, TOMORROW).flatMap(read)).toEqual(['10:10']);
    expect(dayGrid(day([]), undefined, 20, TOMORROW)).toEqual([]);
  });
});

describe('today', () => {
  const hours = doctor(['09:00', '12:00'], ['18:00', '19:00']);
  test('whole rows that have passed leave; the row the clock is in keeps its places', () => {
    const [morning, evening] = dayGrid(day(['10:40', '11:00', '18:00']), hours, 20, at('10:30'));
    expect(read(morning!)).toEqual(['(10:00)', '(10:20)', '10:40', '11:00', '(11:20)', '(11:40)']);
    expect(evening!.part).toBe('evening');
  });
  test('a row further on that is all taken stays', () => {
    const [morning] = dayGrid(day(['11:00'], ['10:00', '10:20', '10:40']), hours, 20, at('09:55'));
    expect(read(morning!)[0]).toBe('(10:00)');
  });
  test('a session that has passed leaves altogether', () => {
    expect(dayGrid(day(['18:20']), hours, 20, at('13:00')).map((s) => s.part)).toEqual(['evening']);
  });
  test('the same clock on another day takes nothing away', () => {
    expect(dayGrid(day([]), hours, 20, { ...at('13:00'), date: '2026-12-21' })).toHaveLength(2);
  });
});

test('beside a time that has just gone, the free ones before and after it are pointed out', () => {
  const d = day(['09:30', '10:10', '11:30', '12:10']);
  expect(nearest(d, iso('10:50'))).toEqual([iso('10:10'), iso('11:30')]);
  expect(nearest(d, iso('09:10'))).toEqual([iso('09:30')]);
  expect(nearest(d, iso('13:00'))).toEqual([iso('12:10')]);
  expect(nearest(day([]), iso('13:00'))).toEqual([]);
});
