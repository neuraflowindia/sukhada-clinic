/* The sheet a patient takes home from Dr. Sanjay: its dates are days on which he sits. (Its hand: hand-fonts.test.ts.) */
import { describe, expect, test } from 'vitest';
import { planDates } from '../../../src/components/doctor/plan-dates.ts';
import type { ClockDoctor } from '../../../src/lib/clock.ts';
import type { Holiday, Lang } from '../../../src/lib/types.ts';
import { siteAt } from './site-words.ts';

const site = await siteAt('/');
const him = site.practice.doctors.find((d) => d.role === 'physician')!, sanjay: ClockDoctor = { ...him, name: him.name.short.en };
const at = (day: string, hour = '10:00') => new Date(`${day}T${hour}:00+05:30`);
const dates = (day: string, { sessions = him.sessions, leave = [] as ClockDoctor['leave'], holidays = [] as Holiday[], lang = 'en' as Lang, hour = '10:00' } = {}) =>
  planDates(at(day, hour), { ...sanjay, sessions, leave }, holidays, lang);

describe('the dates on the sheet', () => {
  test('a working day: written today, the three days before it, and back in two weeks', () =>
    expect(dates('2026-12-23')).toEqual({ readings: ['Sun', 'Mon', 'Tue'], written: '23 December', back: 'Wed 6 January' }));
  test('a Sunday is a working day too: he sits in the morning', () =>
    expect(dates('2026-12-27')).toEqual({ readings: ['Thu', 'Fri', 'Sat'], written: '27 December', back: 'Sun 10 January' }));
  test('a day of the week on which he does not sit: he wrote it the day before', () =>
    expect(dates('2026-12-27', { sessions: him.sessions.map((s) => ({ ...s, days: s.days.filter((d) => d > 0) })) })).toEqual({ readings: ['Wed', 'Thu', 'Fri'], written: '26 December', back: 'Sat 9 January' }));
  test('the day is India’s, also late in the evening there', () => expect(dates('2026-12-23', { hour: '23:50' }).written).toBe('23 December'));
  test('no date falls on a leave or a closed holiday', () => {
    expect(dates('2026-12-23', { leave: [{ from: '2026-12-22', to: '2026-12-24' }] }).written).toBe('21 December');
    expect(dates('2026-12-23', { leave: [{ from: '2027-01-05', to: '2027-01-09' }] }).back).toBe('Sun 10 January');
    expect(dates('2026-12-23', { holidays: [{ date: '2027-01-06', kind: 'closed' }] }).back).toBe('Thu 7 January');
  });
  test('a leave of many months still gives a date', () =>
    expect(dates('2026-12-23', { leave: [{ from: '2026-01-01', to: '2028-01-01' }] })).toEqual({ readings: ['Sun', 'Mon', 'Tue'], written: '23 December', back: 'Wed 6 January' }));
  test('in Hindi', () => expect(dates('2026-12-23', { lang: 'hi' }).back).toBe('बुध, 6 जनवरी'));
});
