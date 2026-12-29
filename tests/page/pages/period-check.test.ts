/* "Is my period in the usual range?": what each answer says, that the most urgent one decides, that an answer can be changed
   or taken back, and that nothing of it stays. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import file from '../../../src/components/condition/PeriodCheck.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupPeriodCheck } from '../../../src/components/condition/period-check.ts';
import { periodCheck } from './condition.ts';
import { $, $$, clean, LAPTOP, PHONE, put, shown, size, stylesOf, text, traces } from './helpers.ts';
import { siteAt } from './site.ts';

const css = `${tokens} ${stylesOf(file)}`;
const card = (): HTMLElement => $('[data-pk-answer]');
const out = (): string => text($('[data-pk-out]'));
const heard = (): string => text($('[data-pk-status]'));
const call = (): HTMLElement => $('[data-pk-call]');
const answer = (id: string): HTMLInputElement => $(`input[value="${id}"]`);
const choose = (id: string): Promise<void> => userEvent.click(answer(id).closest('label')!);
const dots = (kind: string): number[] => $$('.dm-dot').flatMap((d, i) => (d.dataset.s === kind ? [i + 1] : []));

async function start(path = '/womens-health'): Promise<HTMLElement> {
  const root = put(periodCheck(await siteAt(path)), css);
  setupPeriodCheck(root);
  return root;
}
beforeEach(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); await size(LAPTOP); });
afterEach(() => { document.documentElement.dataset.js = 'on'; clean(); });

describe('each answer on its own', () => {
  test.each([
    ['gapShort', 'Book a visit, on a day that suits you. Periods this close together can leave you low on iron.'],
    ['gapUsual', 'This is the usual range. Nothing to do, unless your periods stop you from living your day.'],
    ['gapLong', 'Book a visit, on a day that suits you. Long gaps are common in the first years of periods and near menopause. At other ages, let us look.'],
    ['gapNone', 'Do a pregnancy test, then book. No period for so long needs a look, even when the test says no.'],
    ['daysUsual', 'This is the usual range. Nothing to do, unless your periods stop you from living your day.'],
    ['daysLong', 'Book a visit, on a day that suits you. More than 7 days is longer than usual.'],
    ['daysBetween', 'Come this week. Bleeding between periods, or after sex, needs a look.'],
    ['padUsual', 'This is the usual range. Nothing to do, unless your periods stop you from living your day.'],
    ['padFast', 'Come this week. This is heavy bleeding. It can leave you low on iron.'],
    ['padHour', 'Go to hospital now. Bleeding this heavy should not wait for the clinic.'],
  ])('%s', async (id, says) => {
    await start();
    expect(shown(card())).toBe(false);
    await choose(id);
    expect(out()).toBe(says);
    expect(shown(call()), 'the number to call stands there only when it is hospital now').toBe(id === 'padHour');
  });
});

test('the numbers a woman reads on the answers', async () => {
  await start();
  expect($$('.pk-a span').map(text)).toEqual(['Less than 24 days', '24 to 38 days', 'More than 38 days', 'None for 3 months', 'Up to 7 days', '8 days or more', 'Also between periods', '3 hours or more', '1 to 3 hours', '1 hour, again and again']);
});

test.each([['/womens-health', 'Go to hospital now.'], ['/hinglish/womens-health', ''], ['/hi/womens-health', '']])('%s: a pad an hour is hospital now, with the number, whatever else she chose', async (path, says) => {
  await start(path);
  for (const id of ['gapNone', 'daysBetween', 'padHour']) await choose(id);
  expect(card().dataset.timing).toBe('hospital');
  expect(out()).toContain(says);
  await expect.element(page.elementLocator(call())).toHaveAttribute('href', 'tel:112');
  expect(text(call())).toContain('112');
});

test('a changed answer changes the advice, up and down', async () => {
  await start();
  await choose('gapUsual');
  await choose('padHour');
  expect(out()).toMatch(/^Go to hospital now\./);
  await choose('padFast');
  expect(out()).toMatch(/^Come this week\./);
  expect(shown(call())).toBe(false);
  await choose('padUsual');
  expect(out()).toMatch(/^This is the usual range\. Nothing to do/);
  expect(out().match(/Nothing to do/g), 'the same reason is said once').toHaveLength(1);
});

test('two reasons of the same weight are both said', async () => {
  await start();
  await choose('gapShort');
  await choose('daysLong');
  expect(out()).toBe('Book a visit, on a day that suits you. Periods this close together can leave you low on iron. More than 7 days is longer than usual.');
});

test('no period for months: the pregnancy test is not lost behind "this week"', async () => {
  await start();
  await choose('gapNone');
  await choose('padFast');
  expect(out()).toBe('Come this week. This is heavy bleeding. It can leave you low on iron. No period for 3 months: do a pregnancy test first.');
});

test('a second tap takes the answer back; with none left the card is gone', async () => {
  await start();
  await choose('padHour');
  await choose('gapLong');
  await choose('padHour');
  expect(out()).toMatch(/^Book a visit/);
  await choose('gapLong');
  expect(shown(card())).toBe(false);
  vi.advanceTimersByTime(250);
  expect(heard()).toBe('');
});

test('the keyboard: arrows choose, Space takes back', async () => {
  await start();
  answer('gapUsual').focus();
  await userEvent.keyboard(' ');
  expect(out()).toMatch(/^This is the usual range/);
  await userEvent.keyboard('{ArrowDown}');
  expect(answer('gapLong').checked).toBe(true);
  expect(out()).toMatch(/^Book a visit/);
  await userEvent.keyboard(' ');
  expect(answer('gapLong').checked).toBe(false);
  expect(shown(card())).toBe(false);
  await userEvent.keyboard(' ');
  expect(out()).toMatch(/^Book a visit/);
  await userEvent.keyboard('{Enter}');               // Enter in the only form there is sends nothing
  expect(answer('gapLong').checked).toBe(true);
});

test('a screen reader hears the answer once the choosing rests, not each step of it', async () => {
  await start();
  const said: string[] = [];
  new MutationObserver(() => said.push(heard())).observe($('[data-pk-status]'), { childList: true });
  answer('gapShort').focus();
  await userEvent.keyboard(' {ArrowDown}{ArrowDown}{ArrowDown}');
  expect(heard()).toBe('');
  vi.advanceTimersByTime(250);
  await Promise.resolve();
  expect(said).toEqual(['Do a pregnancy test, then book. No period for so long needs a look, even when the test says no.']);
});

test('on a phone the answer opens under the question just answered, on the screen, and the pressed answer stays put', async () => {
  await size(PHONE);
  await start();
  await choose('gapNone');
  expect($$('.pk-ask')[0]!.nextElementSibling).toBe(card());
  const pressed = answer('padHour').closest('label')!;
  pressed.scrollIntoView({ block: 'center', behavior: 'instant' });
  const was = pressed.getBoundingClientRect().top;
  await choose('padHour');
  expect($$('.pk-ask')[2]!.nextElementSibling).toBe(card());
  const box = card().getBoundingClientRect();
  expect(box.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
  expect(box.top).toBeGreaterThan(0);
  /* it moves only as far as the card needs to be seen */
  expect(pressed.getBoundingClientRect().top).toBeLessThanOrEqual(was + 1);
  expect(pressed.getBoundingClientRect().top).toBeGreaterThan(0);
});

test('her month is drawn from her answers', async () => {
  await start();
  expect(dots('day')).toEqual([1, 2, 3, 4, 5]);
  expect(dots('next')).toEqual([29]);
  await choose('gapShort');
  expect(dots('next')).toEqual([22]);
  await choose('gapLong');
  expect(dots('next')).toEqual([41]);
  await choose('gapNone');
  expect([...dots('next'), ...dots('then')]).toEqual([]);
  await choose('daysLong');
  expect(dots('day')).toHaveLength(9);
  await choose('daysBetween');
  expect(dots('spot')).toHaveLength(3);
});

test('nothing of it is kept or sent, and leaving the page empties it', async () => {
  const root = await start();
  expect(await traces(async () => {
    await choose('padHour');
    await choose('daysBetween');
    await userEvent.keyboard('{Enter}');
    vi.advanceTimersByTime(300);
  })).toEqual([]);
  window.dispatchEvent(new PageTransitionEvent('pagehide'));
  vi.advanceTimersByTime(300);
  expect($$('input:checked', root)).toEqual([]);
  expect(shown(card())).toBe(false);
  expect(heard()).toBe('');
  await choose('padHour');                           // not taken for a second tap
  expect(out()).toMatch(/^Go to hospital now/);
});

test('without its words it stays a printed form', async () => {
  const root = put(periodCheck(await siteAt('/womens-health')), css);
  delete root.dataset.say;
  setupPeriodCheck(root);
  await choose('padHour');
  expect(shown(card())).toBe(false);
});

test('a key carries only the choice; what to do stands once, in the largest line of the card', async () => {
  const root = put(periodCheck(await siteAt('/womens-health')), css);
  setupPeriodCheck(root);
  expect($$('.pk-a small').filter(shown)).toEqual([]);
  for (const a of $$('.pk-a')) expect(a.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await userEvent.click($('.pk-a input[value="padHour"]'), { force: true });
  const px = (el: Element): number => parseFloat(getComputedStyle(el).fontSize);
  expect(text($('[data-pk-out] b'))).toBe('Go to hospital now.');
  expect(px($('[data-pk-out] b'))).toBeGreaterThan(px($('.pk-a')) * 1.15);
  document.documentElement.dataset.js = 'off';
  expect($$('.pk-a small').filter(shown), 'in print and without scripts each answer says itself how soon to come').toHaveLength(10);
});
