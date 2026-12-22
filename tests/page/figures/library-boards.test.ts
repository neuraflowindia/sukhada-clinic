/* The boards in the articles: what the reader chooses is answered at once, in words, by mouse, finger and keyboard. */
import { device, dress, finger, finish, inWindow, middle, mouse, paint, PHONE, LAPTOP, root, show, shown, size, start, tab } from './helpers';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import boardCss from '../../../src/components/library/FigureBoard.astro?raw';
import dengueCss from '../../../src/components/library/FigureDengueDays.astro?raw';
import fastingCss from '../../../src/components/library/FigureFastingDay.astro?raw';
import ironCss from '../../../src/components/library/FigureIronPlate.astro?raw';
import kitCss from '../../../src/components/library/FigurePeriodKit.astro?raw';
import sayingsCss from '../../../src/components/library/FigureSayings.astro?raw';
import cardCss from '../../../src/components/library/FigureVaccineCard.astro?raw';
import sealCss from '../../../src/components/library/Seal.astro?raw';
import stillCss from '../../../src/components/library/Still.astro?raw';
import toggleCss from '../../../src/components/ui/Toggle.astro?raw';
import { dengueDays, fastingDay, ironPlate, periodKit, say, sayingsTray, vaccineCard } from './boards';
import { setupIronPlate } from '../../../src/components/library/iron-plate';
import { setupPeriodKit } from '../../../src/components/library/period-kit';

const HEIGHTS = [0.06, 0.19, 0.36, 0.56, 0.7, 0.77, 0.71, 0.59, 0.44, 0.31];
let page: HTMLElement;
const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => page.querySelector<T>(sel)!;
const $$ = (sel: string): HTMLElement[] => [...page.querySelectorAll<HTMLElement>(sel)];
const look = async (el: Element): Promise<void> => { el.scrollIntoView({ block: 'center', behavior: 'instant' }); await paint(); };
const click = async (el: Element): Promise<void> => { await look(el); await mouse.click(middle(el)); await paint(); };
const tap = async (el: Element): Promise<void> => { await look(el); await finger.tap(middle(el)); };

beforeAll(async () => {
  dress(boardCss, dengueCss, fastingCss, ironCss, kitCss, sayingsCss, cardCss, sealCss, stillCss, toggleCss);
  root.dataset.js = 'on';
  await device();
  await size(LAPTOP);
  page = show(`<main><figure data-fd hidden></figure>${dengueDays(HEIGHTS)}${fastingDay()}${vaccineCard()}${ironPlate()}${periodKit()}${sayingsTray()}</main>`);
  tab('hidden');
  for (const name of ['FigureBoard', 'FigureDengueDays', 'FigureFastingDay', 'FigureVaccineCard', 'FigureIronPlate', 'FigurePeriodKit', 'FigureSayings']) await start(`library/${name}`);
  tab('shown');
});
beforeEach(async () => { await device(); await size(LAPTOP); });
afterAll(() => page.remove());

describe('ten days of dengue', () => {
  const day = (): { line: string; answer: string; n: string; spoken: string | null; bead: string } => ({
    line: $$('.fd-dayline.is-on').map((x) => x.textContent).join(), answer: $$('[data-fd-answer].is-on').map((x) => x.textContent).join(),
    n: $$('[data-fd-n].is-on').map((x) => x.textContent).join(), spoken: $('[data-fd-range]').getAttribute('aria-valuetext'), bead: $('.fd-bead').style.getPropertyValue('--y'),
  });
  test('the arrow keys go through the days; the drawing, the answer and the spoken words follow', async () => {
    const range = $<HTMLInputElement>('[data-fd-range]');
    await look(range);
    range.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(day()).toEqual({ line: 'Day 5what to do on day 5', answer: 'Day 5 what to do on day 5', n: '5', spoken: 'Day 5: what to do on day 5', bead: '0.7' });
    await userEvent.keyboard('{End}');
    expect(day()).toMatchObject({ n: '10', bead: '0.31' });
    await userEvent.keyboard('{Home}');
    expect(day()).toMatchObject({ n: '1', bead: '0.06' });
  });
  test('a press on the slider goes to that day', async () => {
    const range = $('[data-fd-range]');
    await look(range);
    const r = range.getBoundingClientRect();
    await mouse.click([r.right - 4, r.top + r.height / 2]);
    expect(day().n).toBe('10');
  });
});

test('a fasting day: the chosen fast is shown, the other one is not', async () => {
  const [navratri, ramzan] = $$('.ff-choice button') as [HTMLElement, HTMLElement], days = $$('[data-ff-day]');
  await click(ramzan);
  await finish(page);
  expect(days.map(shown)).toEqual([false, true]);
  expect([navratri, ramzan].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  await tap(navratri);
  await finish(page);
  expect(days.map(shown)).toEqual([true, false]);
});

describe('the vaccine card', () => {
  const pressed = (): number => $$('.fv .seal').filter((s) => s.getAnimations().some((a) => a.id === 'press')).length;
  const lit = (): string[] => $$('.fv-cell.is-on').map((c) => c.lastElementChild!.textContent!);
  test('its first seals are pressed once, when the board is reached', async () => {
    $('.fv').dispatchEvent(new CustomEvent('site:enter'));
    expect(pressed()).toBe(2);
    await finish(page);
    $('.fv').dispatchEvent(new CustomEvent('site:enter'));
    expect(pressed()).toBe(0);
  });
  test('choosing "In pregnancy" lights that column and stamps it; "No" is plain words', async () => {
    const heads = $$('[data-fv-col]');
    await click(heads[3]!);
    expect(lit()).toEqual(['Yes', 'No']);
    expect(heads.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'true']);
    expect($('.fv').style.getPropertyValue('--fv-col')).toBe('3');
    expect(pressed()).toBe(1);
    await finish(page);
    await click(heads[3]!);                       // the chosen one again: nothing is stamped anew
    expect(pressed()).toBe(0);
  });
  test('with less motion the column changes and nothing is pressed down', async () => {
    await device({ reduce: true });
    await click($$('[data-fv-col]')[1]!);
    expect(lit()).toEqual(['Yes', 'Under 50, ask me']);
    expect(pressed()).toBe(0);
  });
});

describe('iron on the plate', () => {
  const answer = (): string[] => ANSWER_LINES().filter(shown).map((p) => p.textContent!);
  const ANSWER_LINES = (): HTMLElement[] => $$('.ip-say');
  const spoken = (): string => $('[data-ip-status]').textContent!;
  test('chai an hour later and a lemon: each one lets more iron in, seen and heard', async () => {
    await finish(page);
    expect(answer()).toEqual([say('low')]);
    await click($('[value="later"]').nextElementSibling!);
    await finish(page);
    expect([answer(), spoken()]).toEqual([[say('more')], say('more')]);
    await tap($('.ip-squeeze'));
    await finish(page);
    expect([answer(), spoken()]).toEqual([[say('most')], say('most')]);
    await click($('[value="with"]').nextElementSibling!);
    await finish(page);
    expect([answer(), spoken()]).toEqual([[say('more')], say('more')]);
  });
  test('a board without its choices is left as it is', () => {
    const bare = show('<figure data-iron-plate><p data-ip-status></p></figure>');
    expect(() => { setupIronPlate(bare); bare.dispatchEvent(new Event('change')); }).not.toThrow();
    bare.remove();
  });
});

describe('the first-period kit', () => {
  const count = (): string => $('.pk-count').innerText.trim().split('\n').filter(Boolean).join(' | ');
  const thing = (n: number): HTMLElement => $(`[data-pk="${n}"]`);
  const inPouch = (n: number): HTMLElement => $(`.pk-in--${n}`);
  const flying = (n: number): boolean => inPouch(n).classList.contains('is-flying');
  const box = (n: number): HTMLInputElement => thing(n).querySelector('input')!;
  const place = (n: number): readonly [number, number] => middle(inPouch(n));
  beforeEach(async () => { for (let n = 1; n <= 7; n++) if (box(n).checked) box(n).click(); await finish(page); });

  test('a tick sends the thing from the cloth into the pouch, and the count goes up', async () => {
    await look($('.pk-board'));
    await mouse.click(middle(thing(2).querySelector('.pk-check')!));
    expect(box(2).checked).toBe(true);
    expect(count()).toBe('1 of 7 packed');
    expect(flying(2)).toBe(true);
    const [flight, depth] = inPouch(2).getAnimations({ subtree: false }).filter((a) => !(a instanceof CSSTransition)) as [Animation, Animation];
    for (const a of [flight, depth]) { a.pause(); a.currentTime = 0; }
    const from = middle(thing(2).querySelector('.still')!), at = place(2);
    expect(Math.hypot(from[0] - at[0], from[1] - at[1])).toBeLessThan(6);         // it sets off from its own place
    expect(getComputedStyle(inPouch(2)).zIndex).toBe('6');                         // before the pouch
    for (const a of [flight, depth]) a.currentTime = 459;
    expect(getComputedStyle(inPouch(2)).zIndex).toBe('2');                         // and behind its edge
    for (const a of [flight, depth]) { a.play(); a.finish(); }
    await paint();
    expect(flying(2)).toBe(false);
    expect(shown(inPouch(2))).toBe(true);
  });
  test('taking it out is the same way back; a press half-way turns it round', async () => {
    await look($('.pk-board'));
    box(3).click();
    expect(flying(3)).toBe(true);
    const [flight, depth] = inPouch(3).getAnimations().filter((a) => !(a instanceof CSSTransition)) as [Animation, Animation];
    for (const a of [flight, depth]) { a.pause(); a.currentTime = 230; }
    box(3).click();
    await flight.ready;
    expect(flight.playbackRate).toBe(-1);
    expect(Number(flight.currentTime)).toBeLessThanOrEqual(230);                  // back from where it was, not from an end
    await finish(page);
    expect([flying(3), box(3).checked, shown(inPouch(3)), count()]).toEqual([false, false, false, '0 of 7 packed']);
    box(3).click();
    await finish(page);
    box(3).click();
    expect(flying(3)).toBe(true);
    await finish(page);
    expect([flying(3), shown(inPouch(3))]).toEqual([false, false]);
    expect(Number(getComputedStyle(thing(3).querySelector('.pk-pic')!).opacity)).toBe(1);
  });
  test('all seven by keyboard: "All packed"', async () => {
    await look($('.pk-board'));
    box(1).focus();
    for (let n = 1; n <= 7; n++) await userEvent.keyboard(n < 7 ? ' {Tab}' : ' ');
    expect(count()).toBe(say('allPacked'));
    await finish(page);
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => shown(inPouch(n)))).toEqual(Array(7).fill(true));
  });
  test('with less motion the thing simply lies in the pouch', async () => {
    await device({ reduce: true });
    box(4).click();
    expect(flying(4)).toBe(false);
    expect([count(), shown(inPouch(4))]).toEqual(['1 of 7 packed', true]);
  });
  test('on a phone, with the pouch out of view, the thing flies to the small pouch at the top', async () => {
    await size(PHONE);
    await paint();
    window.scrollTo({ top: thing(6).getBoundingClientRect().top + window.scrollY - 400, behavior: 'instant' });
    await paint();
    expect(inWindow($('.pk-mini'))).toBe(true);
    const ghosts = (): HTMLElement[] => [...document.body.children].filter((x): x is HTMLElement => x.classList.contains('still'));
    await finger.tap(middle(thing(6).querySelector('.pk-check')!));
    expect(box(6).checked).toBe(true);
    expect(ghosts()).toHaveLength(1);
    expect(ghosts()[0]!.getAttribute('aria-hidden')).toBe('true');
    await finish();
    await paint();
    expect(ghosts()).toHaveLength(0);
    expect($('.pk-mini').getAnimations()).toHaveLength(1);
    box(6).click();                                // taken out again: nothing flies from a pouch nobody sees
    expect([ghosts().length, flying(6), count()]).toEqual([0, false, '0 of 7 packed']);
    box(6).click();
    ghosts()[0]!.getAnimations().forEach((a) => a.cancel());
    await paint();
    expect(ghosts()).toHaveLength(0);
  });
  test('a cloth without its pouch is left as it is', () => {
    const bare = show('<figure data-period-kit><ul><li class="pk-thing" data-pk="1"><input type="checkbox"></li></ul></figure>');
    expect(() => { setupPeriodKit(bare); bare.querySelector('input')!.click(); }).not.toThrow();
    bare.remove();
  });
});

describe('what people at home say', () => {
  const press = (): Animation | undefined => $('[data-fs-tray] .seal').getAnimations().find((a) => a.id === 'press');
  test('the seal comes down after the sayings have settled, and only for its own tray', async () => {
    $('.fs-one').dispatchEvent(new CustomEvent('site:enter', { bubbles: true }));
    expect(press()).toBeUndefined();
    $('[data-fs-tray]').dispatchEvent(new CustomEvent('site:enter', { bubbles: true }));
    expect(press()!.effect!.getTiming().delay).toBe(490);
    expect($$('.fs-says, .fs-why, .seal-word').every(shown)).toBe(true);
    $('[data-fs-tray]').dispatchEvent(new CustomEvent('site:enter', { bubbles: true }));
    expect($('[data-fs-tray] .seal').getAnimations().filter((a) => a.id === 'press')).toHaveLength(1);
  });
});

test('a board is awake only while it is on the screen and the tab is visible', async () => {
  const [first, last] = [$$('[data-fb]')[0]!, $$('[data-fb]').at(-1)!];
  await look(first);
  expect([first, last].map((b) => b.hasAttribute('data-awake'))).toEqual([true, false]);
  tab('hidden');
  expect(first.hasAttribute('data-awake')).toBe(false);
  tab('shown');
  expect(first.hasAttribute('data-awake')).toBe(true);
  await look(last);
  expect([first, last].map((b) => b.hasAttribute('data-awake'))).toEqual([false, true]);
});
