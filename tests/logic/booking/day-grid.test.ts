/* A day's visits as the clinic keeps them: a time always stands in the same place. */
import { describe, expect, test } from 'vitest';
import { closedParts, COLUMNS, dayGrid, nearest, type SessionGrid } from '../../../src/lib/booking/day-grid.ts';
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
  test('every visit of the session stands in the grid, free or not', () => {
    const [morning] = dayGrid(day(['09:50', '10:30'], ['10:10']), doctor(['09:30', '11:00']), 20, TOMORROW);
    expect(morning).toMatchObject({ part: 'morning', free: true });
    expect(read(morning!)).toEqual(['(09:30)', '09:50', '(10:10)', '10:30']);
  });

  test('a visit that would run past closing time is not offered', () => {
    const [s] = dayGrid(day([]), doctor(['09:30', '10:20']), 20, TOMORROW);
    expect(read(s!)).toEqual(['(09:30)', '(09:50)']);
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

describe('the last start of a session, ten minutes after the step before it', () => {
  const hours = doctor(['12:40', '13:50'], ['18:00', '18:40']);
  test('stands last in its own session, free or taken', () => {
    expect(dayGrid(day(['12:40', '13:20', '13:30']), hours, 20, TOMORROW).map(read)).toEqual([['12:40', '(13:00)', '13:20', '13:30'], ['(18:00)', '(18:20)']]);
    expect(dayGrid(day(['12:40'], ['13:20', '13:30']), hours, 20, TOMORROW).map(read)[0]).toEqual(['12:40', '(13:00)', '(13:20)', '(13:30)']);
  });
  test('a start a visit could not end in time from is no part of the session: the day stands as it was given', () => {
    expect(dayGrid(day(['12:40', '13:40']), hours, 20, TOMORROW).map(read)).toEqual([['12:40', '13:40']]);
  });
});

describe('a part of the day in which the doctor does not sit', () => {
  /* Tuesday: mornings only; Wednesday: morning and evening */
  const hours = doctor(['10:00', '13:50', 1], ['10:00', '13:50', 2], ['18:00', '20:50', 2]);
  const parts = (d: Day): string[] => closedParts(d.date, hours, dayGrid(d, hours, 20, TOMORROW));
  test('is named where other days have it', () => {
    expect(parts(day(['10:00']))).toEqual(['evening']);
    expect(parts({ ...day([]), date: '2026-12-23' })).toEqual([]);
  });
  test('is not named closed when that one day has times of its own there', () => {
    expect(parts(day(['10:00', '18:00']))).toEqual([]);
  });
  test('nothing is known of a doctor without hours', () => {
    expect(closedParts(TUESDAY, undefined, [])).toEqual([]);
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
  test('whole rows of four that have passed leave; the row the clock is in keeps its places', () => {
    expect(COLUMNS).toBe(4);
    const [morning, evening] = dayGrid(day(['10:40', '11:00', '18:00']), hours, 20, at('10:30'));
    /* 9:00 to 10:00 has gone; 10:20 has passed too, but its row still holds times to choose */
    expect(read(morning!)).toEqual(['(10:20)', '10:40', '11:00', '(11:20)', '(11:40)']);
    expect(evening!.part).toBe('evening');
  });
  test('a row further on that is all taken stays', () => {
    const [morning] = dayGrid(day(['11:40'], ['10:20', '10:40', '11:00', '11:20']), hours, 20, at('10:15'));
    expect(read(morning!)).toEqual(['(10:20)', '(10:40)', '(11:00)', '(11:20)', '11:40']);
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
