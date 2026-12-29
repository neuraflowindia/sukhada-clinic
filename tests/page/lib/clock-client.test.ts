/* The minute clock in a real page: what a visitor sees change by itself, in India's time whatever their phone is set to. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cdp } from 'vitest/browser';
import type { ClockInput } from '../../../src/lib/clock.ts';
import { startClock, type ClockPayload } from '../../../src/lib/clock-client.ts';

/* Both doctors keep the same hours; here she comes at eleven and stays till two, so that each one's own line can be told apart. */
const input: ClockInput = {
  lang: 'en', live: true, holidays: [],
  doctors: [
    { role: 'physician', name: 'Dr. Sanjay', sessions: [{ days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '13:30' }], leave: [] },
    { role: 'gynaecologist', name: 'Dr. Parul', sessions: [{ days: [1, 2, 3, 4, 5, 6], from: '11:00', to: '14:00' }], leave: [] },
  ],
  templates: {
    openNow: 'Open now', closedNow: 'Closed now', bothTill: 'till {time}', doctorTill: '{doctor} till {time}', doctorFrom: '{doctor} from {time}', doctorAway: '{doctor} is away today', opensToday: 'opens {time}', opensTomorrow: 'opens {time} tomorrow', opensOn: 'opens {time} {day}',
    hereTill: 'here till {time}', hereToday: 'today from {time}', hereTomorrow: 'tomorrow from {time}', hereOn: '{day} from {time}', hereAway: 'away today', row: '{doctor} · {when}', line: '{doctor}: {when}', weekly: '{doctor}: {timings}',
    emergencyWithAmbulance: 'Emergency? Call 112', noticeClosedOn: 'Closed on {date}', noticeMorningOnly: 'Morning only on {date}', noticeAway: '{doctor} is away {dates}', noticeAwayDay: '{doctor} is away on {date}', noticeOtherAsUsual: '{doctor} as usual',
  },
};
const india = (time: string) => new Date(`${time}+05:30`);
const line = (key: string) => document.querySelector<HTMLElement>(`[data-clock="${key}"]`)!;
const say = (key: string) => line(key).textContent!.replace(/\u00a0/g, ' ');

let stop = () => {};
/** A page as the server drew it, a while ago, and its clock. */
function page(payload: ClockPayload | string = { input }): void {
  document.body.innerHTML = `
    <script type="application/json" data-clock-input>${typeof payload === 'string' ? payload : JSON.stringify(payload)}</script>
    <p data-clock="topLine">as drawn</p><p data-clock="heroLine"></p>
    <p data-clock="row:physician"></p><p data-clock="when:gynaecologist"></p><p data-clock="line:gynaecologist"></p><p data-clock="weekly:physician"></p><p data-clock="something else">stays</p>`;
  stop = startClock();
}
let hidden = false;
function tab(isHidden: boolean): void { hidden = isHidden; document.dispatchEvent(new Event('visibilitychange')); }

beforeEach(() => { hidden = false; vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden); vi.useFakeTimers(); });
afterEach(() => { stop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; delete document.documentElement.dataset.clockOpen; });

describe('a page that lies open', () => {
  test('a stored page is put right at once, and turns by itself at the doctor’s own minute', () => {
    vi.setSystemTime(india('2026-12-22T09:59:20'));
    page();
    expect(say('topLine')).toBe('Closed now · opens 10 am');
    expect(document.documentElement.dataset.clockOpen).toBe('false');
    vi.advanceTimersByTime(39_000);
    expect(say('topLine')).toContain('Closed now');
    vi.advanceTimersByTime(1_100);
    expect(say('topLine')).toBe('Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am');
    expect(document.documentElement.dataset.clockOpen).toBe('true');
  });
  test('each doctor’s line has that doctor’s own state', () => {
    vi.setSystemTime(india('2026-12-22T10:59:59'));
    page();
    const states = () => ['row:physician', 'when:gynaecologist', 'line:gynaecologist'].map((k) => [line(k).dataset.clockState, line(k).dataset.clockOpen]);
    expect(states()).toEqual([['open', 'true'], ['later', 'false'], ['later', 'false']]);
    expect([say('row:physician'), say('when:gynaecologist'), say('line:gynaecologist')]).toEqual(['Dr. Sanjay · here till 1:30 pm', 'today from 11 am', 'Dr. Parul: today from 11 am']);
    vi.advanceTimersByTime(1_100);
    expect(states()).toEqual([['open', 'true'], ['open', 'true'], ['open', 'true']]);
    vi.setSystemTime(india('2026-12-22T13:30:00'));
    vi.advanceTimersByTime(60_100);
    expect(states()).toEqual([['next', 'false'], ['open', 'true'], ['open', 'true']]);
    expect(line('topLine').dataset.clockOpen).toBe('true');
  });
  test('with the same hours for both, the line above says them once, without names, and each doctor’s own line stays', () => {
    const sessions = [{ days: [0, 1, 2, 3, 4, 5, 6], from: '10:00', to: '13:30' }, { days: [1, 2, 3, 4, 5, 6], from: '18:00', to: '20:30' }];
    vi.setSystemTime(india('2026-12-22T20:29:30'));
    page({ input: { ...input, doctors: input.doctors.map((d) => ({ ...d, sessions })) } });
    expect(say('topLine')).toBe('Open now · till 8:30 pm');
    expect([say('row:physician'), say('line:gynaecologist')]).toEqual(['Dr. Sanjay · here till 8:30 pm', 'Dr. Parul: here till 8:30 pm']);
    vi.advanceTimersByTime(60_100);
    expect(say('topLine')).toBe('Closed now · opens 10 am tomorrow');
    vi.setSystemTime(india('2026-12-27T13:30:00'));      // Sunday has a morning only
    vi.advanceTimersByTime(60_100);
    expect(say('topLine')).toBe('Closed now · opens 10 am tomorrow');
  });
  test('over the turn of the year', () => {
    vi.setSystemTime(india('2026-12-31T23:59:58'));
    page();
    expect(say('topLine')).toBe('Closed now · opens 10 am tomorrow');
    vi.advanceTimersByTime(2_100);
    expect(say('topLine')).toBe('Closed now · opens 10 am');
  });
  test('leaves alone what is not its own, and writes only what has changed', () => {
    vi.setSystemTime(india('2026-12-22T10:00:10'));
    page();
    const text = line('topLine').firstChild;
    vi.advanceTimersByTime(180_000);
    expect(line('topLine').firstChild).toBe(text);
    expect(say('something else')).toBe('stays');
    expect(line('something else').dataset.clockOpen).toBeUndefined();
  });
});

describe('a tab in the background', () => {
  test('sleeps, and is right the moment it comes back', () => {
    vi.setSystemTime(india('2026-12-22T09:00:00'));
    page();
    tab(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(india('2026-12-22T12:00:00'));
    vi.advanceTimersByTime(600_000);
    expect(say('topLine')).toContain('Closed now');
    tab(false);
    expect(say('topLine')).toContain('Open now');
    expect(vi.getTimerCount()).toBe(1);
  });
  test('opened in the background it waits for its first look', () => {
    hidden = true;
    vi.setSystemTime(india('2026-12-22T09:00:00'));
    page();
    expect(say('topLine')).toContain('Closed now');
    expect(vi.getTimerCount()).toBe(0);
  });
});

test.each(['America/New_York', 'Asia/Tokyo', 'Pacific/Kiritimati'])('on a phone set to %s it is still India’s time', async (timezoneId) => {
  vi.useRealTimers();
  await cdp().send('Emulation.setTimezoneOverride', { timezoneId });
  try {
    vi.useFakeTimers({ now: india('2026-12-22T10:00:00') });
    expect(new Date().getTimezoneOffset()).not.toBe(-330);
    page();
    expect(say('topLine')).toBe('Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 11 am');
    expect(say('weekly:physician')).toContain('10 am');
  } finally {
    vi.useRealTimers();
    await cdp().send('Emulation.setTimezoneOverride', { timezoneId: '' });
  }
});

test('the live line switched off: no "now", only the week', () => {
  vi.setSystemTime(india('2026-12-22T12:00:00'));
  page({ input: { ...input, live: false } });
  expect(line('row:physician').dataset.clockOpen).toBe('false');
  expect(document.body.innerText).not.toMatch(/Open now|Closed now/);
});
test('a moment held by the review does not move', () => {
  vi.setSystemTime(india('2026-12-22T12:00:00'));
  page({ input, fixedAt: '2026-12-27T10:00' });
  expect(say('topLine')).toBe('Closed now · opens 10 am tomorrow');
  expect(vi.getTimerCount()).toBe(0);
  tab(false);
  expect(say('topLine')).toContain('Closed now');
});
test('stopped, it stays stopped', () => {
  vi.setSystemTime(india('2026-12-22T09:59:50'));
  page();
  stop();
  tab(false);
  vi.advanceTimersByTime(120_000);
  expect(say('topLine')).toContain('Closed now');
  expect(vi.getTimerCount()).toBe(0);
});
test.each(['', '{ broken'])('a page without a clock (%o) keeps what the server drew', (json) => {
  page(json);
  expect(say('topLine')).toBe('as drawn');
  expect(() => stop()).not.toThrow();
});
