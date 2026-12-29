/* The clock: who is here now, till when, and who comes next, in India time. The clinic of these tests is a small one of its
   own, with the real words, so that a change of the practice's hours does not touch them; scripts/check-lib.mjs proves the
   lines of the real hours. */
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { barStatus, computeClock, formatDate, formatDays, formatRange, formatRangeShort, formatTime, fromIndiaLocal, india, monthShort, spokenTime, untilTime, weekdayShort, weeklyTimings, type BarTemplates, type ClockInput } from '../../src/lib/clock.ts';
import type { DateRange, Holiday, Lang } from '../../src/lib/types.ts';
import { LANGS, read, siteAt, inLang } from './helpers.ts';

const words: Partial<Record<Lang, ClockInput>> = {};
const bars: Partial<Record<Lang, BarTemplates>> = {};
beforeAll(async () => {
  for (const lang of LANGS) {
    const site = await siteAt(inLang('/', lang));
    words[lang] = site.clockPayload.input;
    const bar = (k: string) => site.words.raw(`bar.${k}`);
    bars[lang] = { openNow: bar('openNow'), bothTill: bar('bothTill'), doctorTill: bar('doctorTill'), opensToday: bar('opensToday'), opensOn: bar('opensOn'), hereTill: bar('hereTill'), hereToday: bar('hereToday'), hereTomorrow: bar('hereTomorrow'), hereOn: bar('hereOn'), hereAway: bar('hereAway'), days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => site.words.raw(`days.short.${d}`)) };
  }
});

/** He: Monday to Saturday, 9:30 to 13:30 and 18:00 to 21:00. She: Monday to Saturday, 11:00 to 14:00; Mon, Wed, Fri 17:30 to 20:00. */
const HIS = [{ days: [1, 2, 3, 4, 5, 6], from: '09:30', to: '13:30' }, { days: [1, 2, 3, 4, 5, 6], from: '18:00', to: '21:00' }];
const HERS = [{ days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00' }, { days: [1, 3, 5], from: '17:30', to: '20:00' }];
interface Day { lang?: Lang; holidays?: Holiday[]; his?: DateRange[]; hers?: DateRange[]; only?: 'physician' | 'gynaecologist'; live?: boolean }
const clinic = ({ lang = 'en', holidays = [], his = [], hers = [], only, live = true }: Day = {}): ClockInput => ({
  ...words[lang]!,
  live,
  holidays,
  doctors: words[lang]!.doctors
    .map((d) => (d.role === 'physician' ? { ...d, sessions: HIS, leave: his } : { ...d, sessions: HERS, leave: hers }))
    .filter((d) => !only || d.role === only),
});
/** The clock at "2026-12-21T09:30", India time (or at a real instant). 21 December 2026 is a Monday. */
const at = (when: string | Date, day?: Day) => computeClock(clinic(day), typeof when === 'string' ? fromIndiaLocal(when) : when);
const top = (when: string | Date, day?: Day) => read(at(when, day).topLine);
const notices = (when: string, day?: Day) => at(when, day).notices.map(read);
const bar = (when: string, day: Day = {}, role?: 'physician' | 'gynaecologist') => barStatus(clinic(day), bars[day.lang ?? 'en']!, fromIndiaLocal(when), role);

describe('the minutes around opening and closing', () => {
  test.each([
    ['2026-12-21T09:29', 'Closed now · opens 9:30 am'],
    ['2026-12-21T09:30', 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am'],
    ['2026-12-21T10:59', 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am'],
    ['2026-12-21T11:00', 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 2 pm'],
    ['2026-12-21T13:29', 'Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 2 pm'],
    ['2026-12-21T13:30', 'Open now · Dr. Sanjay from 6 pm · Dr. Parul till 2 pm'],
    ['2026-12-21T13:59', 'Open now · Dr. Sanjay from 6 pm · Dr. Parul till 2 pm'],
    ['2026-12-21T14:00', 'Closed now · opens 5:30 pm'],
    ['2026-12-21T17:29', 'Closed now · opens 5:30 pm'],
    ['2026-12-21T17:30', 'Open now · Dr. Sanjay from 6 pm · Dr. Parul till 8 pm'],
    ['2026-12-21T20:00', 'Open now · Dr. Sanjay till 9 pm'],
    ['2026-12-21T20:59', 'Open now · Dr. Sanjay till 9 pm'],
    ['2026-12-21T21:00', 'Closed now · opens 9:30 am tomorrow'],
    ['2026-12-21T23:59', 'Closed now · opens 9:30 am tomorrow'],
    ['2026-12-22T00:00', 'Closed now · opens 9:30 am'],
  ])('%s: %s', (when, line) => expect(top(when)).toBe(line));

  test('the last second before closing still counts as open, the first after it does not', () => {
    expect(at(new Date('2026-12-21T20:59:59.999+05:30')).open).toBe(true);
    expect(at(new Date('2026-12-21T21:00:00+05:30')).open).toBe(false);
  });

  test('through a whole week, minute by minute: open exactly while somebody sits, and never a time that is past', () => {
    const start = fromIndiaLocal('2026-12-20T00:00').getTime();
    /* India's own minutes of the week, written out by hand: Sunday nobody, both columns as in the table above */
    const sits = (day: number, m: number): boolean => day > 0 && ((m >= 570 && m < 840) || (m >= 1080 && m < 1260) || ([1, 3, 5].includes(day) && m >= 1050 && m < 1200));
    const wrong: string[] = [];
    for (let i = 0; i < 7 * 1440; i++) {
      const view = at(new Date(start + i * 60_000));
      const [day, m] = [Math.floor(i / 1440), i % 1440];
      if (view.open !== sits(day, m)) wrong.push(`${view.at}: ${view.open}`);
      for (const s of Object.values(view.doctors)) {
        if ((s.state === 'open' && s.until <= m) || (s.state === 'later' && s.from <= m)) wrong.push(`${view.at}: ${JSON.stringify(s)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('a doctor’s own next sitting', () => {
  test.each([
    ['Tuesday evening: she does not come back today', '2026-12-22T14:30', 'gynaecologist', 'tomorrow from 11 am'],
    ['Wednesday between her two sittings', '2026-12-23T15:00', 'gynaecologist', 'today from 5:30 pm'],
    ['Friday night', '2026-12-25T20:30', 'gynaecologist', 'tomorrow from 11 am'],
    ['Saturday afternoon: over the Sunday', '2026-12-26T14:00', 'gynaecologist', 'Monday from 11 am'],
    ['Saturday afternoon: he comes back in the evening', '2026-12-26T14:00', 'physician', 'today from 6 pm'],
    ['Sunday', '2026-12-27T12:00', 'physician', 'tomorrow from 9:30 am'],
  ] as const)('%s', (_what, when, role, words) => {
    const view = at(when);
    expect(read(view.when[role])).toBe(words);
    expect(read(view.rows[role])).toBe(`${role === 'physician' ? 'Dr. Sanjay' : 'Dr. Parul'} · ${words}`);
    expect(read(view.lines[role])).toBe(`${role === 'physician' ? 'Dr. Sanjay' : 'Dr. Parul'}: ${words}`);
  });
  test('while one is here, the line leaves out the one who does not come back today', () => expect(top('2026-12-22T19:00')).toBe('Open now · Dr. Sanjay till 9 pm'));
});

describe('both doctors with the same hours', () => {
  /* she sits when he does: her own hours go, his stand for both */
  const alike = (day: Day = {}): ClockInput => { const input = clinic(day); return { ...input, doctors: input.doctors.map((d) => ({ ...d, sessions: HIS })) }; };
  const line = (when: string, day?: Day) => read(computeClock(alike(day), fromIndiaLocal(when)).topLine);
  const short = (when: string, day: Day = {}, role?: 'physician' | 'gynaecologist') => { const b = barStatus(alike(day), bars[day.lang ?? 'en']!, fromIndiaLocal(when), role); return [b?.state, read(b?.who), read(b?.text), !!b?.both]; };

  test('the hour they stop is said once, without names; closed, the clinic opens once', () => {
    expect(line('2026-12-21T09:30')).toBe('Open now · till 1:30 pm');
    expect(line('2026-12-21T13:29')).toBe('Open now · till 1:30 pm');
    expect(line('2026-12-21T13:30')).toBe('Closed now · opens 6 pm');
    expect(line('2026-12-21T20:59')).toBe('Open now · till 9 pm');
    expect(short('2026-12-21T09:30')).toEqual(['open', 'Open now', 'till 1:30 pm', false]);
  });
  test('a name comes back as soon as only one is here, or only one is asked about', () => {
    const away = { hers: [{ from: '2026-12-21', to: '2026-12-21' }] };
    expect(line('2026-12-21T10:00', away)).toBe('Open now · Dr. Sanjay till 1:30 pm · Dr. Parul is away today');
    expect(short('2026-12-21T10:00', away)).toEqual(['open', 'Dr. Sanjay', 'here till 1:30 pm', false]);
    expect(line('2026-12-21T10:00', { only: 'gynaecologist' })).toBe('Open now · Dr. Parul till 1:30 pm');
    expect(short('2026-12-21T10:00', {}, 'gynaecologist')).toEqual(['open', 'Dr. Parul', 'here till 1:30 pm', false]);
  });
  test.each([['hinglish', '1:30 baje tak'], ['hi', '1:30 बजे तक']] as const)('in %s as well', (lang, till) => {
    for (const said of [line('2026-12-21T10:00', { lang }), short('2026-12-21T10:00', { lang })[2]]) expect(said).toContain(till);
    expect(line('2026-12-21T10:00', { lang })).not.toMatch(/Dr\.|डॉ/);
  });
});

describe('holidays', () => {
  const closed = (date: string): Holiday => ({ date, kind: 'closed' });
  const morning = (date: string): Holiday => ({ date, kind: 'morningOnly' });

  test('closed: nobody is here at an hour when they would be', () => {
    const view = at('2026-12-25T11:30', { holidays: [closed('2026-12-25')] });
    expect(view.open).toBe(false);
    expect(read(view.topLine)).toBe('Closed now · opens 9:30 am tomorrow');
    expect(view.notices.map(read)).toEqual(['Closed on Friday 25 December.']);
  });
  test('two closed days around a Sunday: the clinic opens on the day after them', () =>
    expect(top('2026-12-25T21:30', { holidays: [closed('2026-12-26'), closed('2026-12-28')] })).toBe('Closed now · opens 9:30 am Tuesday'));
  test('a morning-only day keeps the morning and drops the evening', () => {
    const day = { holidays: [morning('2026-12-21')] };
    expect(top('2026-12-21T12:00', day)).toBe('Open now · Dr. Sanjay till 1:30 pm · Dr. Parul till 2 pm');
    expect(top('2026-12-21T14:00', day)).toBe('Closed now · opens 9:30 am tomorrow');
    expect(at('2026-12-21T18:30', day).open).toBe(false);
    expect(notices('2026-12-21T12:00', day)).toEqual(['Monday 21 December: morning clinic only.']);
  });
  test('a sitting that begins at two in the afternoon is no morning', () => {
    const input = clinic({ holidays: [morning('2026-12-21')], only: 'physician' });
    input.doctors[0]!.sessions = [{ days: [1], from: '13:59', to: '15:00' }, { days: [1], from: '14:00', to: '16:00' }];
    expect(computeClock(input, fromIndiaLocal('2026-12-21T14:30')).doctors.physician).toEqual({ state: 'open', until: 900 });
    expect(computeClock(input, fromIndiaLocal('2026-12-21T15:30')).open).toBe(false);
  });
  test('a notice shows from three weeks before until the day itself, and is gone the day after', () => {
    const day = { holidays: [closed('2026-12-25')] };
    expect(notices('2026-12-03T23:59', day)).toEqual([]);
    expect(notices('2026-12-04T00:00', day)).toHaveLength(1);
    expect(notices('2026-12-25T23:59', day)).toHaveLength(1);
    expect(notices('2026-12-26T00:00', day)).toEqual([]);
  });
  test('how far ahead can be chosen', () => {
    const input = { ...clinic({ holidays: [closed('2026-12-25')] }), noticeDays: 3 };
    expect(computeClock(input, fromIndiaLocal('2026-12-21T12:00')).notices).toEqual([]);
    expect(computeClock(input, fromIndiaLocal('2026-12-22T12:00')).notices).toHaveLength(1);
  });
});

describe('leave', () => {
  const week = [{ from: '2026-12-22', to: '2026-12-24' }];

  test('counts from its first day to its last, both whole', () => {
    expect(at('2026-12-21T19:00', { hers: week }).doctors.gynaecologist?.state).toBe('open');
    for (const day of ['22', '23', '24']) expect(read(at(`2026-12-${day}T11:30`, { hers: week }).when.gynaecologist)).toBe('away today');
    expect(at('2026-12-25T11:30', { hers: week }).doctors.gynaecologist?.state).toBe('open');
  });
  test('the evening before: the next sitting is after the leave', () => expect(read(at('2026-12-21T20:30', { hers: week }).when.gynaecologist)).toBe('Friday from 11 am'));
  test('on a day on which she never sits, or a closed one, "away today" is not said', () => {
    const long = [{ from: '2026-12-25', to: '2026-12-29' }];
    expect(read(at('2026-12-27T11:30', { hers: long }).when.gynaecologist)).toBe('Wednesday from 11 am');
    expect(read(at('2026-12-25T11:30', { hers: long, holidays: [{ date: '2026-12-25', kind: 'closed' }] }).when.gynaecologist)).toBe('Wednesday from 11 am');
  });
  test('both away: closed, with the day somebody is back', () => {
    const day = { his: [{ from: '2026-12-21', to: '2026-12-23' }], hers: [{ from: '2026-12-21', to: '2026-12-22' }] };
    expect(top('2026-12-21T11:30', day)).toBe('Closed now · opens 11 am Wednesday');
    expect(read(bar('2026-12-21T11:30', day)?.text)).toBe('Opens Wed 11 am');
    expect(Object.values(at('2026-12-21T11:30', day).when)).toEqual(['away today', 'away today']);
    expect(top('2026-12-20T12:00', day)).toBe('Closed now · opens 11 am Wednesday');
  });
  test('he is away for one day, she has gone home: the clinic opens with him tomorrow, not with her later hour', () => {
    const day = { his: [{ from: '2026-12-22', to: '2026-12-22' }] };
    expect(top('2026-12-22T15:00', day)).toBe('Closed now · opens 9:30 am tomorrow');
    expect(read(bar('2026-12-22T15:00', day)?.text)).toBe('Opens Wed 9:30 am');
  });
  test('notices: one day, a stretch in one month, a stretch over two', () => {
    expect(notices('2026-12-21T12:00', { hers: [{ from: '2026-12-23', to: '2026-12-23' }] })).toEqual(['Dr. Parul is away on Wednesday 23 December. Dr. Sanjay is at the clinic as usual.']);
    expect(notices('2026-12-21T12:00', { hers: week })).toEqual(['Dr. Parul is away from Tuesday 22 to Thursday 24 December. Dr. Sanjay is at the clinic as usual.']);
    expect(notices('2026-12-21T12:00', { hers: [{ from: '2026-12-30', to: '2027-01-02' }] })).toEqual(['Dr. Parul is away from Wednesday 30 December to Saturday 2 January. Dr. Sanjay is at the clinic as usual.']);
  });
  test('"as usual" is not said of a doctor who is away too, not even for one of the days', () => {
    const both = notices('2026-12-21T12:00', { hers: week, his: [{ from: '2026-12-24', to: '2026-12-26' }] });
    expect(both).toHaveLength(2);
    expect(both.join()).not.toContain('as usual');
  });
  test('a leave that is on still has its notice on its last day, and none after it; notices stand in the order of their days', () => {
    const day = { hers: week, holidays: [{ date: '2026-12-25', kind: 'closed' as const }, { date: '2026-12-21', kind: 'morningOnly' as const }] };
    expect(notices('2026-12-21T12:00', day).map((n) => n.slice(0, 12))).toEqual(['Monday 21 De', 'Dr. Parul is', 'Closed on Fr']);
    expect(notices('2026-12-24T23:59', day).join()).toContain('Dr. Parul');
    expect(notices('2026-12-25T00:00', day).join()).not.toContain('Dr. Parul');
  });
  test('nobody for two months: closed, and no day is promised', () => {
    const day = { his: [{ from: '2026-12-01', to: '2027-03-01' }], hers: [{ from: '2026-12-01', to: '2027-03-01' }] };
    expect(top('2026-12-20T12:00', day)).toBe('Closed now');
    expect(at('2026-12-20T12:00', day).doctors.physician).toEqual({ state: 'none' });
    /* with nothing to say of today, the doctor's own line falls back to the weekly hours */
    expect(read(at('2026-12-20T12:00', day).when.physician)).toBe('Mon–Sat, 9:30 am–1:30 pm and 6–9 pm');
    expect(bar('2026-12-20T12:00', day)).toEqual({ state: 'none', text: '', time: '' });
    expect(bar('2026-12-20T12:00', day, 'physician')).toEqual({ state: 'none', text: '', time: '' });
  });
});

describe('India’s day, whatever the phone believes', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('the turn of the year', () => {
    expect(at(new Date('2026-12-31T18:29:59Z')).at).toBe('2026-12-31T23:59');
    expect(at(new Date('2026-12-31T18:30:00Z')).at).toBe('2027-01-01T00:00');
    expect(top('2026-12-31T21:00')).toBe('Closed now · opens 9:30 am tomorrow');
    expect(top('2026-12-31T21:00', { holidays: [{ date: '2027-01-01', kind: 'closed' }] })).toBe('Closed now · opens 9:30 am Saturday');
    expect(notices('2026-12-31T21:00', { holidays: [{ date: '2027-01-01', kind: 'closed' }] })).toEqual(['Closed on Friday 1 January.']);
  });
  test('a leap day', () => {
    expect(top('2028-02-28T21:30')).toBe('Closed now · opens 9:30 am tomorrow');
    expect(india(fromIndiaLocal('2028-02-29T12:00'))).toMatchObject({ dateKey: '2028-02-29', dow: 2, minutes: 720 });
  });
  test.each([['America/Los_Angeles', 20], ['Asia/Dubai', 8], ['Pacific/Kiritimati', 18], ['Europe/London', 4], ['Asia/Kolkata', 9]])('a phone set to %s shows the same clock', (zone, itsHour) => {
    vi.stubEnv('TZ', zone);
    expect(new Date('2026-12-21T04:00:00Z').getHours(), 'the zone is really in force').toBe(itsHour);
    expect(top(new Date('2026-12-21T04:00:00Z'))).toBe('Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am');
    expect(top(new Date('2026-12-21T03:59:59Z'))).toBe('Closed now · opens 9:30 am');
    expect(at(new Date('2026-07-05T20:00:00Z')).at).toBe('2026-07-06T01:30');
    expect(formatDate('2026-12-25', 'en')).toBe('Friday 25 December');
  });
  test('only a real India date-time is read as one', () => {
    expect(fromIndiaLocal('2026-12-21').toISOString()).toBe('2026-12-20T18:30:00.000Z');
    expect(fromIndiaLocal(' 2026-12-21 09:30 ').toISOString()).toBe('2026-12-21T04:00:00.000Z');
    expect(() => fromIndiaLocal('21 December')).toThrow('Not an India date-time');
  });
});

describe('the live line switched off', () => {
  test('the weekly hours stand in its place, with no "open" and no "closed", and the notices stay', () => {
    const view = at('2026-12-21T10:00', { live: false, holidays: [{ date: '2026-12-25', kind: 'closed' }] });
    expect(view).toMatchObject({ live: false, open: false, doctors: {}, notices: ['Closed on Friday 25 December.'] });
    expect(read(view.topLine)).toBe('Dr. Sanjay: Mon–Sat, 9:30 am–1:30 pm and 6–9 pm · Dr. Parul: Mon–Sat, 11 am–2 pm; Mon, Wed and Fri, 5:30–8 pm');
    expect(bar('2026-12-21T10:00', { live: false })).toBeNull();
  });
});

describe('the phone bar’s short line', () => {
  test('while the clinic is open it says who is in, by name, to that doctor’s own minute', () => {
    const now = (when: string) => { const b = bar(when); return [b?.state, read(b?.who), read(b?.text), !!b?.both]; };
    expect(now('2026-12-21T09:30')).toEqual(['open', 'Dr. Sanjay', 'here till 1:30 pm', false]);
    expect(now('2026-12-21T11:00')).toEqual(['open', 'Dr. Sanjay till 1:30 pm', 'Dr. Parul till 2 pm', true]);
    expect(now('2026-12-21T13:30')).toEqual(['open', 'Dr. Parul', 'here till 2 pm', false]);
    expect(now('2026-12-21T19:59')).toEqual(['open', 'Dr. Sanjay till 9 pm', 'Dr. Parul till 8 pm', true]);
    expect(now('2026-12-22T18:00')).toEqual(['open', 'Dr. Sanjay', 'here till 9 pm', false]);
  });
  test('closed: later today, tomorrow, after the Sunday', () => {
    expect(bar('2026-12-21T15:00')).toEqual({ state: 'today', text: 'Opens 5:30 pm', time: '5:30 pm' });
    expect(bar('2026-12-21T22:00')).toEqual({ state: 'on', text: 'Opens Tue 9:30 am', time: 'Tue 9:30 am' });
    expect(bar('2026-12-26T22:00')?.text).toBe('Opens Mon 9:30 am');
  });
  test('one doctor’s own page says that doctor’s own hours', () => {
    const her = (when: string, day?: Day) => { const b = bar(when, day, 'gynaecologist'); return [read(b?.who), b?.state, read(b?.text)]; };
    expect(her('2026-12-21T09:30')).toEqual(['Dr. Parul', 'today', 'today from 11 am']);
    expect(her('2026-12-21T12:00')).toEqual(['Dr. Parul', 'open', 'here till 2 pm']);
    expect(her('2026-12-22T19:00')).toEqual(['Dr. Parul', 'on', 'tomorrow 11 am']);
    expect(her('2026-12-26T19:00')).toEqual(['Dr. Parul', 'on', 'Mon 11 am']);
    expect(her('2026-12-22T12:00', { hers: [{ from: '2026-12-22', to: '2026-12-22' }] })).toEqual(['Dr. Parul', 'on', 'away today']);
  });
  test('on a page of a doctor who is not shown, the clinic’s line stands', () => {
    const b = bar('2026-12-21T12:00', { only: 'physician' }, 'gynaecologist');
    expect([b?.state, read(b?.who), read(b?.text)]).toEqual(['open', 'Dr. Sanjay', 'here till 1:30 pm']);
  });
  test.each([
    ['hinglish', '2026-12-21T12:00', '2 baje tak', '2 baje tak'],
    ['hinglish', '2026-12-21T22:00', 'subah 9:30 se', 'kal subah 11 baje se'],
    ['hi', '2026-12-21T12:00', '2 बजे तक', '2 बजे तक'],
    ['hi', '2026-12-21T22:00', 'मंगल सुबह 9:30 से', 'कल सुबह 11 बजे से'],
  ] as const)('%s at %s', (lang, when, clinicSays, sheSays) => {
    expect(read(bar(when, { lang })?.text)).toContain(clinicSays);
    expect(read(bar(when, { lang }, 'gynaecologist')?.text)).toContain(sheSays);
  });
});

describe('times, days and dates as they are said', () => {
  test.each([
    [0, '12:00 am', 'रात 12 बजे', 'raat 12 baje'],
    [239, '3:59 am', 'रात 3:59 बजे', 'raat 3:59 baje'],
    [240, '4:00 am', 'सुबह 4 बजे', 'subah 4 baje'],
    [719, '11:59 am', 'सुबह 11:59 बजे', 'subah 11:59 baje'],
    [720, '12:00 pm', 'दोपहर 12 बजे', 'dopahar 12 baje'],
    [959, '3:59 pm', 'दोपहर 3:59 बजे', 'dopahar 3:59 baje'],
    [960, '4:00 pm', 'शाम 4 बजे', 'shaam 4 baje'],
    [1139, '6:59 pm', 'शाम 6:59 बजे', 'shaam 6:59 baje'],
    [1140, '7:00 pm', 'रात 7 बजे', 'raat 7 baje'],
  ])('minute %i of the day', (minute, en, hi, hinglish) => {
    expect([read(spokenTime(minute, 'en')), read(spokenTime(minute, 'hi')), read(spokenTime(minute, 'hinglish'))]).toEqual([en.replace(':00', ''), hi, hinglish]);   // in a sentence ":00" is never said
    expect(read(formatTime(minute, 'hinglish'))).toBe(en);
  });
  test('the end of a sitting leaves the part of the day out', () => expect([untilTime(810, 'en'), untilTime(810, 'hi'), untilTime(1260, 'hinglish')].map(read)).toEqual(['1:30 pm', '1:30 बजे', '9 baje']));
  test('a stretch says am or pm once when both ends share it', () => {
    expect([[570, 810], [1080, 1260]].map(([a, b]) => read(formatRange(a!, b!, 'en')))).toEqual(['9:30 am–1:30 pm', '6:00–9:00 pm']);
    expect([[570, 810], [1080, 1260]].map(([a, b]) => read(formatRangeShort(a!, b!, 'en')))).toEqual(['9:30 am–1:30 pm', '6–9 pm']);
    expect([formatRange(540, 690, 'en'), formatRangeShort(540, 690, 'en')].map(read)).toEqual(['9:00–11:30 am', '9–11:30 am']);
    expect([[570, 720], [719, 721]].map(([a, b]) => read(formatRange(a!, b!, 'hinglish')))).toEqual(['9:30 am–12:00 pm', '11:59 am–12:01 pm']);
    expect(formatRange(570, 810, 'hi')).toBe('सुबह 9:30 से दोपहर 1:30 बजे तक');
    expect([570, 810, 1080].map((m) => formatTime(m, 'hi'))).toEqual(['सुबह 9:30 बजे', 'दोपहर 1:30 बजे', 'शाम 6:00 बजे']);
    expect(formatRangeShort(1050, 1200, 'hi')).toBe('शाम 5:30–8');
    /* over noon both parts of the day are said: nobody reads "सुबह 11–2" as two in the afternoon */
    expect([[570, 810], [660, 840], [540, 720], [540, 690], [750, 840]].map(([a, b]) => formatRangeShort(a!, b!, 'hi'))).toEqual(['सुबह 9:30 – दोपहर 1:30', 'सुबह 11 – दोपहर 2', 'सुबह 9 – दोपहर 12', 'सुबह 9–11:30', 'दोपहर 12:30–2']);
  });
  test('three days in a row are a run, two are not; the week begins on Monday', () => {
    expect(formatDays([1, 2, 3], 'en')).toBe('Mon–Wed');
    expect(formatDays([5, 1, 3], 'en')).toBe('Mon, Wed and Fri');
    expect(formatDays([0, 6, 5], 'en')).toBe('Fri–Sun');
    expect(formatDays([0, 1], 'hinglish')).toBe('Mon aur Sun');
    expect(formatDays([1, 2, 3, 6], 'hi')).toBe('सोम–बुध और शनि');
    expect(formatDays([], 'en')).toBe('');
  });
  test('two sittings on the same days are one line, however their days are written', () =>
    expect(read(weeklyTimings([{ days: [2, 1], from: '09:00', to: '10:00' }, { days: [1, 2], from: '17:00', to: '18:00' }], 'en'))).toBe('Mon and Tue, 9–10 am and 5–6 pm'));
  test('dates and the small names of a calendar', () => {
    expect(['en', 'hinglish', 'hi'].map((l) => formatDate('2027-01-01', l as Lang))).toEqual(['Friday 1 January', 'Friday 1 January', 'शुक्रवार, 1 जनवरी']);
    expect(formatDate('2027-01-01', 'hi', false)).toBe('शुक्रवार, 1');
    expect(['en', 'hi'].map((l) => monthShort('2026-06-09', l as Lang))).toEqual(['Jun', 'जून']);
    expect(['en', 'hi'].map((l) => weekdayShort(0, l as Lang))).toEqual(['Sun', 'रवि']);
  });
});
