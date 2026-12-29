/* "How many weeks am I?": the dates that can be chosen, where a date leads (each edge of early, the stops, late), leap years,
   India's midnight, three languages, and that the date is never kept. The dates asked for were counted on a calendar. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import file from '../../../src/components/condition/WeekFinder.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupWeekFinder } from '../../../src/components/condition/week-finder.ts';
import { weekFinder } from './condition.ts';
import { $, $$, clean, LAPTOP, PHONE, put, shown, size, stylesOf, tabHidden, text, traces } from './helpers.ts';
import { callHref } from '../../../src/lib/switches.ts';
import { siteAt } from './site.ts';

const css = `${tokens} ${stylesOf(file)}`;
const day = (): HTMLSelectElement => $('[data-wf-in="day"]');
const month = (): HTMLSelectElement => $('[data-wf-in="month"]');
const out = (): string => text($('[data-wf-out]'));
const options = (s: HTMLSelectElement): string[] => [...s.options].slice(1).map((o) => text(o));
const dates = (): string[] => $$('[data-wf-dates]').map(text);
const lit = (): string[] => $$('[data-wf-row]').map((r) => r.dataset.at ?? '');
const EXAMPLE = 'For example, 8 weeks: first visit.';
const tags = (): string[] => $$('[data-wf-row]').map((r) => { const t = $('[data-wf-tag]', r); return shown(t) ? text(t) : ''; });
const pick = async (d: string, m: string): Promise<void> => { await userEvent.selectOptions(month(), m); await userEvent.selectOptions(day(), d); };

async function start(now: string, path = '/womens-health'): Promise<HTMLElement> {
  vi.setSystemTime(new Date(now));
  const root = put(weekFinder(await siteAt(path)), css);
  setupWeekFinder(root);
  return root;
}
beforeEach(async () => { vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }); await size(LAPTOP); });
afterEach(clean);

describe('what can be chosen', () => {
  test('this month and the ones before it, never a day that has not come', async () => {
    await start('2026-12-22T10:00:00+05:30');
    expect(options(month())).toEqual(['December', 'November', 'October', 'September', 'August', 'July', 'June', 'May', 'April', 'March', 'February']);
    expect(options(day())).toHaveLength(31);
    await userEvent.selectOptions(month(), 'December');
    expect(options(day()).at(-1)).toBe('22');
    await userEvent.selectOptions(month(), 'November');
    expect(options(day()).at(-1)).toBe('30');
  });

  test('nothing older than 43 weeks', async () => {
    await start('2026-12-22T10:00:00+05:30');
    await userEvent.selectOptions(month(), 'February');
    expect(options(day())[0]).toBe('24');            // 24 February + 301 days = 22 December
  });

  test('29 February only in a leap year', async () => {
    const root = await start('2028-04-10T10:00:00+05:30');
    await userEvent.selectOptions(month(), 'February');
    expect(options(day()).at(-1)).toBe('29');
    root.remove();
    await start('2027-04-10T10:00:00+05:30');
    await userEvent.selectOptions(month(), 'February');
    expect(options(day()).at(-1)).toBe('28');
  });

  test('a day the new month does not have is asked for again, never moved', async () => {
    await start('2026-12-22T10:00:00+05:30');
    await pick('31', 'October');
    expect(out()).toMatch(/^You are 7 weeks and 3 days\./);
    await userEvent.selectOptions(month(), 'November');
    expect(day().value).toBe('');
    expect(out()).toBe('Please pick the day again.');
    expect(dates().join('')).toBe('');
    await userEvent.selectOptions(day(), '30');
    expect(out()).toMatch(/^It is early to say\./);
  });

  test('a day still to come is asked for again when this month is chosen', async () => {
    await start('2026-12-22T10:00:00+05:30');
    await pick('28', 'November');
    await userEvent.selectOptions(month(), 'December');
    expect(out()).toBe('Please pick the day again.');
  });

  test('before a date, and with one list alone, one week is shown as an example', async () => {
    await start('2026-12-22T10:00:00+05:30');
    const example = (): void => {
      expect(out()).toBe(EXAMPLE);
      expect(text($('.ww-big'))).toBe('8');
      expect($<SVGElement>('.ww').style.getPropertyValue('--n')).toBe('56');
      expect(lit()).toEqual(['example', '', '', '', '', '']);
      expect(tags().join(''), 'no "Now" that is not hers').toBe('');
      expect(dates().join('')).toBe('');
    };
    example();
    expect([text(day().options[0]!), text(month().options[0]!)]).toEqual(['Day', 'Month']);
    await userEvent.selectOptions(day(), '5');
    example();
    await userEvent.selectOptions(month(), 'August');
    expect(lit()).toEqual(['', '', 'now', 'next', '', '']);
    await userEvent.selectOptions(month(), '');
    example();
  });

  test('the example is not read out, nor written again, while the page stands', async () => {
    vi.setSystemTime(new Date('2026-12-22T23:59:30+05:30'));
    const root = put(weekFinder(await siteAt('/womens-health')), css);
    let changes = 0;
    new MutationObserver((m) => { changes += m.length; }).observe($('[data-wf-out]'), { subtree: true, childList: true, characterData: true });
    setupWeekFinder(root);
    vi.advanceTimersByTime(61_000);                  // the lists follow the new day; the sentence stays
    await Promise.resolve();
    expect(changes).toBe(0);
  });
});

describe('where she is', () => {
  /* today is 22 December 2026 */
  test.each([
    ['22', 'December', 'It is early to say. If your period is late, do a home test. If it is positive, come between 2 and 22 February 2027.'],
    ['25', 'November', 'It is early to say. If your period is late, do a home test. If it is positive, come between 6 and 26 January 2027.'],
    ['24', 'November', 'You are 4 weeks. Next: first visit. Between 5 and 25 January 2027. Due around 31 August 2027.'],
    ['23', 'November', 'You are 4 weeks and 1 day. Next: first visit. Between 4 and 24 January 2027. Due around 30 August 2027.'],
    ['10', 'November', 'You are 6 weeks. Now: first visit. Next: early screening, 26 January to 15 February 2027. Due around 17 August 2027.'],
    ['21', 'October', 'You are 8 weeks and 6 days. Now: first visit. Next: early screening, 6 to 26 January 2027. Due around 28 July 2027.'],
    ['20', 'October', 'You are 9 weeks. Next: early screening. Between 5 and 25 January 2027. Due around 27 July 2027. Not seen a doctor yet? Come this week.'],
    ['17', 'March', 'You are 40 weeks. Now: a visit every week. Due around 22 December. Not seen a doctor yet? Come this week.'],
    ['11', 'March', 'You are 40 weeks and 6 days. Now: a visit every week. Due around 16 December. Not seen a doctor yet? Come this week.'],
    ['10', 'March', 'You are past 41 weeks. Call us today; if we are closed, go to your hospital.'],
    ['24', 'February', 'You are past 41 weeks. Call us today; if we are closed, go to your hospital.'],
  ])('last period %s %s', async (d, m, says) => {
    await start('2026-12-22T10:00:00+05:30');
    await pick(d, m);
    expect(out()).toBe(says);
    const late = says.startsWith('You are past');
    expect(shown($('[data-wf-call]')), 'the call button').toBe(late);
    expect(dates().every((x) => (late ? x === '' : / to /.test(x)))).toBe(true);
  });

  test('every stop shows her dates, and the two that matter are marked', async () => {
    await start('2026-12-22T10:00:00+05:30');
    await pick('10', 'November');
    expect(dates()).toEqual(['22 December to 11 January 2027', '26 January to 15 February 2027', '16 March to 5 April 2027', '27 April to 31 May 2027', '8 June to 12 July 2027', '20 July to 23 August 2027']);
    expect(tags()).toEqual(['Now', 'Next', '', '', '', '']);
    expect(text($('.ww-big'))).toBe('6');
  });

  test('the wheel stands on her day and never turns past the due date', async () => {
    await start('2026-12-22T10:00:00+05:30');
    const n = (): string => $<SVGElement>('.ww').style.getPropertyValue('--n');
    await pick('10', 'November');
    expect(n()).toBe('42');
    await pick('24', 'February');
    expect(n()).toBe('280');
  });

  test('across 29 February the count does not slip', async () => {
    await start('2028-03-10T10:00:00+05:30');
    await pick('20', 'January');                     // 50 days, one of them the 29th
    expect(out()).toMatch(/^You are 7 weeks and 1 day\. .*Due around 26 October\./);
  });
});

describe('the day is the day in India', () => {
  test('half past eleven at night there is not yet tomorrow', async () => {
    await start('2026-12-31T23:30:00+05:30');
    await pick('3', 'December');
    expect(out()).toMatch(/^You are 4 weeks\./);
    expect(options(month())[0]).toBe('December');
  });

  test('past midnight in India, while it is still yesterday in London', async () => {
    await start('2026-12-31T19:00:00Z');
    expect(options(month())[0]).toBe('January');
    await userEvent.selectOptions(month(), 'January');
    expect(options(day())).toEqual(['1']);
  });

  test('a page left open over midnight counts on, and keeps her date', async () => {
    await start('2026-12-21T23:59:30+05:30');
    await pick('24', 'November');
    expect(out()).toMatch(/^It is early to say/);
    vi.advanceTimersByTime(31_000);
    expect(day().value).toBe('24');
    expect(out()).toMatch(/^You are 4 weeks\./);
  });

  test('a tab hidden over midnight is right when she comes back', async () => {
    await start('2026-12-21T20:00:00+05:30');
    await pick('24', 'November');
    tabHidden(true);
    vi.advanceTimersByTime(12 * 3_600_000);
    expect(out()).toMatch(/^It is early to say/);
    tabHidden(false);
    expect(out()).toMatch(/^You are 4 weeks\./);
  });

  test('a minute passing within the same day changes nothing on the page', async () => {
    const root = await start('2026-12-22T10:00:00+05:30');
    await pick('10', 'November');
    let changes = 0;
    new MutationObserver((m) => { changes += m.length; }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true });
    vi.advanceTimersByTime(5 * 60_000);
    await Promise.resolve();
    expect(changes).toBe(0);
  });
});

test.each([
  ['/hinglish/womens-health', 'November'],
  ['/hi/womens-health', 'नवंबर'],
])('%s: the months and the answer are in the page’s own language', async (path, name) => {
  await start('2026-12-22T10:00:00+05:30', path);
  const site = await siteAt(path), t = (k: string, v?: Record<string, string>): string => site.t(`condition:women.problems.pregnancy.weeks.${k}`, v).replace(/\u2060/g, '').replace(/\s+/g, ' ');
  expect(options(month())[1]).toBe(name);
  await pick('10', name);
  expect(out()).toContain(t('weeksOnly', { w: '6' }));
  expect(out().toLowerCase()).toContain(t('s1').toLowerCase());
  expect(tags().slice(0, 2)).toEqual([t('tagNow'), t('tagNext')]);
  expect($('[data-wf]').textContent).not.toMatch(/\{\w+\}/);
});

test('her date is not kept, sent or put into the address, and is gone when she leaves', async () => {
  await start('2026-12-22T10:00:00+05:30');
  expect(await traces(async () => {
    await pick('10', 'November');
    $<HTMLFormElement>('[data-wf-form]').requestSubmit();
    vi.advanceTimersByTime(1000);
  })).toEqual([]);
  expect(out()).toMatch(/^You are 6 weeks\./);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  expect([day().value, month().value, ...dates()].join('')).toBe('');
  expect(tags().join('')).toBe('');
  expect([out(), text($('.ww-big'))], 'the example again, nothing of hers').toEqual([EXAMPLE, '8']);
});

test('late: the call button dials Dr. Parul', async () => {
  await start('2026-12-22T10:00:00+05:30');
  await pick('1', 'March');
  await expect.element(page.elementLocator($('[data-wf-call]'))).toHaveAttribute('href', callHref(await siteAt('/womens-health'), 'gynaecologist'));
});

test('without its words it stays the printed table', async () => {
  vi.setSystemTime(new Date('2026-12-22T10:00:00+05:30'));
  const root = put(weekFinder(await siteAt('/womens-health')), css);
  delete root.dataset.say;
  setupWeekFinder(root);
  expect(options(month())).toEqual([]);
});

test('the answer is one large sentence, and stands whole on the screen once both are chosen, on a laptop and a phone', async () => {
  for (const screen of [LAPTOP, PHONE]) {
    await size(screen);
    const root = await start('2026-12-22T10:00:00+05:30');
    root.style.marginBlock = '700px';
    root.scrollIntoView();
    await pick('5', 'August');
    await vi.waitFor(() => { const r = $('[data-wf-out]').getBoundingClientRect(); expect(r.top).toBeGreaterThan(0); expect(r.bottom).toBeLessThanOrEqual(window.innerHeight); });
    const big = $('[data-wf-out] b');
    expect(text(big)).toBe('You are 19 weeks and 6 days. Now: the full scan.');
    expect(parseFloat(getComputedStyle(big).fontSize)).toBeGreaterThan(parseFloat(getComputedStyle($('[data-wf-out] > span')).fontSize) * 1.15);
    root.remove();
  }
});
