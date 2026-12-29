/* "Ask me anything", the six question cards on the gynaecologist's desk (AskDesk.astro, ask-desk.ts): one at a time turns to her answer
   and back, by mouse, by finger and by keyboard; who cannot see it hears the answer; the first card shows the way by itself, but
   never to somebody who has already pressed one; without the script every question stands there with its answer. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import file from '../../../src/components/doctor/AskDesk.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupAskDesk } from '../../../src/components/doctor/ask-desk.ts';
import { env } from '../../../src/scripts/env.ts';
import { $, $$, clean, esc, frames, LAPTOP, looked, PHONE, put, shown, size, stylesOf, tabHidden, text, track } from './helpers.ts';
import { siteAt } from './site.ts';

const css = `${tokens} ${stylesOf(file)} .va-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }`;
const desk = (): HTMLElement => $('[data-dq]');
const cards = (): HTMLElement[] => $$('[data-dq-card]');
const button = (n: number): HTMLButtonElement => $('button', cards()[n - 1]!);
const said = (): string => text($('[data-dq-say]'));
const pause = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
/** the cards that lie with her answer up, by their number; the markup and what a screen reader is told agree */
const up = (): number[] => cards().flatMap((c, i) => {
  const open = c.hasAttribute('data-open');
  expect($('button', c).getAttribute('aria-expanded')).toBe(String(open));
  return open ? [i + 1] : [];
});
/** every card is flat again: one side up, the other neither seen nor read */
const flat = (): Promise<void> => vi.waitFor(() => {
  expect($$('[data-turning]')).toHaveLength(0);
  for (const c of cards()) expect([shown($('.dq-q', c)), shown($('.dq-a', c))]).toEqual(c.hasAttribute('data-open') ? [false, true] : [true, false]);
}, 3000);
const answer = (n: number): string => text($('.dq-a', cards()[n - 1]!));

/** The desk as AskDesk.astro writes it, with so much page above and below it. */
async function start(path = '/doctors/gynaecologist', { above = 0, script = true } = {}): Promise<void> {
  const site = await siteAt(path), t = (key: string) => esc(site.t(`doctor:gynaecologist.ask.${key}`));
  track();
  put(`<div><div style="height:${above}px"></div><section class="dq" id="ask" data-dq><div class="dq-desk"><span class="dq-sun"><picture><img alt=""></picture></span></div><div class="dq-in"><h2 class="dq-title">Ask me</h2><ul class="dq-cards">
    ${[1, 2, 3, 4, 5, 6].map((n) => `<li class="dq-card" style="--i:${n - 1};--r:1deg;--x:0px;--y:0px" data-dq-card><div class="dq-lift"><div class="dq-body" data-dq-body>
      <div class="dq-side dq-side--q" data-dq-side><p class="dq-q" data-dq-q>${t(`q${n}`)}</p></div>
      <div class="dq-side dq-side--a" id="dq-a${n}" data-dq-side><p class="dq-again" aria-hidden="true">${t(`q${n}`)}</p><p class="dq-a" data-dq-a>${t(`a${n}`)}</p></div></div>
      <button type="button" class="dq-turn" aria-label="${t(`q${n}`)}" aria-expanded="false" aria-controls="dq-a${n}"></button></div></li>`).join('')}</ul></div>
    <p class="va-sr" aria-live="polite" data-dq-say></p></section><div style="height:${above}px"></div></div>`, css);
  if (script) setupAskDesk(desk());
}
const lessMotion = (yes: boolean): void => { vi.spyOn(env, 'reduce', 'get').mockReturnValue(yes); };
beforeEach(async () => { await size(LAPTOP); });
afterEach(() => { document.documentElement.setAttribute('data-js', 'on'); clean(); });

describe.each([['moving', false], ['less motion asked for', true]])('%s', (_, still) => {
  test('a press turns a card to her answer and says it; another press turns that one and puts the first back', async () => {
    lessMotion(still);
    await start();
    expect(up()).toEqual(still ? [1] : []);
    await userEvent.click(button(2));
    expect([up(), said()]).toEqual([[2], answer(2)]);
    await userEvent.click(button(5));
    expect([up(), said()]).toEqual([[5], answer(5)]);
    await flat();
    await userEvent.click(button(5));
    expect([up(), said()]).toEqual([[], '']);
    await flat();
  });

  test('by keyboard alone: every card is reached in turn, Enter and Space turn it, Escape puts it back with the focus on it', async () => {
    lessMotion(still);
    await start();
    button(1).focus();
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(button(3));
    await userEvent.keyboard('{Enter}');
    expect(up()).toEqual([3]);
    await userEvent.tab();
    await userEvent.keyboard(' ');
    expect(up()).toEqual([4]);
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect([up(), document.activeElement, said()]).toEqual([[], button(4), '']);
    await userEvent.keyboard('{Escape}');
    expect(up(), 'with every card on its question, Escape does nothing').toEqual([]);
    await flat();
  });
});

test('a card is a thing with two sides only while it turns; pressed on the way, it goes back from where it is', async () => {
  await start();
  button(2).click();
  const card = cards()[1]!, body = $('[data-dq-body]', card);
  expect(card.hasAttribute('data-turning')).toBe(true);
  const turn = body.getAnimations()[0]!;
  await vi.waitFor(() => expect(Number(turn.currentTime)).toBeGreaterThan(60));
  button(2).click();
  await turn.ready;
  expect([up(), turn.playbackRate, body.getAnimations().length]).toEqual([[], -1, 1]);
  await flat();
});

test('the first card shows the way by itself, once, and only when it is looked at', async () => {
  await start('/hi/doctors/gynaecologist', { above: 2000 });
  await looked();
  await pause(1700);
  expect(up(), 'not while it is far down the page').toEqual([]);
  cards()[0]!.scrollIntoView({ block: 'center' });
  await looked();
  window.scrollTo(0, 0);
  await looked();
  await pause(1700);
  expect(up(), 'nor when it was only passed').toEqual([]);
  cards()[0]!.scrollIntoView({ block: 'center' });
  await vi.waitFor(() => expect(up()).toEqual([1]), 4000);
  expect(said(), 'nobody asked, so nothing is read out').toBe('');
  await userEvent.click(button(1));
  await pause(1700);
  expect(up()).toEqual([]);
}, 20_000);

test('whoever has pressed a card is never interrupted by the first one', async () => {
  await start();
  await userEvent.click(button(4));
  await pause(1800);
  expect(up()).toEqual([4]);
});

test('on a phone the cards are one row, and the one that is pressed comes to the middle', async () => {
  await size(PHONE);
  lessMotion(true);
  await start();
  const row = $('.dq-cards');
  expect([new Set(cards().map((c) => c.offsetTop)).size, row.scrollWidth > row.clientWidth, document.documentElement.scrollWidth]).toEqual([1, true, PHONE[0]]);
  button(3).click();
  await vi.waitFor(() => { const r = button(3).getBoundingClientRect(); expect(Math.abs((r.left + r.right) / 2 - PHONE[0] / 2)).toBeLessThan(12); });
  for (const n of [1, 2, 3, 4, 5, 6]) expect(button(n).getBoundingClientRect().height).toBeGreaterThan(150);
});

test('the window’s light moves only while the desk is seen, in a tab that is looked at', async () => {
  vi.spyOn(env, 'lite', 'get').mockReturnValue(false);
  await start('/doctors/gynaecologist', { above: 2000 });
  const live = (): boolean => desk().classList.contains('is-live');
  await looked();
  expect(live()).toBe(false);
  desk().scrollIntoView();
  await vi.waitFor(() => expect(live()).toBe(true));
  tabHidden(true);
  expect(live()).toBe(false);
  tabHidden(false);
  expect(live()).toBe(true);
  window.scrollTo(0, 0);
  await vi.waitFor(() => expect(live()).toBe(false));
});

test('without its script every question stands there with its answer under it, and there is nothing to press', async () => {
  document.documentElement.setAttribute('data-js', 'off');
  await start('/hinglish/doctors/gynaecologist', { script: false });
  await frames();
  for (const c of cards()) {
    expect([shown($('.dq-q', c)), shown($('.dq-a', c)), shown($('.dq-again', c)), shown($('button', c))]).toEqual([true, true, false, false]);
    expect($('.dq-a', c).getBoundingClientRect().top).toBeGreaterThan($('.dq-q', c).getBoundingClientRect().bottom - 1);
  }
});

test('a desk without cards is left alone', async () => {
  await start('/doctors/gynaecologist', { script: false });
  desk().querySelector('.dq-cards')!.replaceChildren();
  expect(() => setupAskDesk(desk())).not.toThrow();
});
