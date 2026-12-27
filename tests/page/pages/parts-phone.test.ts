/* The bar on a phone: it goes on the way down and returns on the way up; the language sheet belongs to its button; the menu
   sheet; and a reader who changed the language finds his place again. */
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FRAME_CSS, frameHtml, MAIN } from './frame.ts';
import { $, $$, frames, LAPTOP, looked, PHONE, put, shown, size } from './helpers.ts';
import { siteAt } from './site.ts';

const head = (): HTMLElement => $('[data-sf-head]');
const langs = (): HTMLElement => $('#sf-langs');
const langButton = (): HTMLElement => $('.sf-lang-one');
const sheet = (): HTMLDialogElement => $('#sf-menu');
const open = (el: Element): boolean => el.matches(':popover-open, dialog[open]');
const scroll = async (y: number): Promise<void> => { window.scrollTo({ top: y, behavior: 'instant' }); await frames(3); };
let landed = 0;

beforeAll(async () => {
  await size(PHONE);
  document.documentElement.lang = 'hi';
  put(frameHtml(await siteAt('/hi'), MAIN), FRAME_CSS);
  window.addEventListener('click', (e) => { const a = (e.target as Element).closest('a'); if (a && (a.hreflang || a.pathname !== location.pathname)) e.preventDefault(); });
  sessionStorage.setItem('site.langPlace', '3:0.2500');       // he was a quarter down the band without a name
  await import('../../../src/components/parts/parts.ts');
  landed = window.scrollY;
});
afterEach(async () => {
  if (open(langs())) langs().hidePopover();
  sheet().close();
  history.replaceState(null, '', location.pathname + location.search);
  await scroll(0);
});

test('after the change of language he stands where he was, once', () => {
  const band = $('.band--deep');
  expect(Math.abs(landed - (band.offsetTop + band.offsetHeight / 4))).toBeLessThan(2);
  expect(sessionStorage.getItem('site.langPlace')).toBeNull();
});

describe('the bar', () => {
  const inView = (): boolean => { const r = $('.sf-head-bar').getBoundingClientRect(); return r.bottom > 10 && r.top > -10; };

  test('leaves with the page, returns on the way up, goes again on the way down', async () => {
    expect(head().dataset.phone).toBe('flow');
    await scroll(60);
    expect(head().dataset.phone).toBe('flow');
    await scroll(600);
    expect(inView()).toBe(false);
    await scroll(560);
    await vi.waitFor(() => expect(inView()).toBe(true));
    await scroll(700);
    await vi.waitFor(() => expect(inView()).toBe(false));
    await scroll(500);
    await vi.waitFor(() => expect(inView()).toBe(true));
    await scroll(0);
    expect(head().dataset.phone).toBe('flow');
  });

  test('a resting thumb does not move it', async () => {
    await scroll(600);
    const was = head().dataset.phone;
    for (const y of [594, 600, 593, 598]) { await scroll(y); expect(head().dataset.phone).toBe(was); }
    await scroll(570);
    expect(head().dataset.phone).toBe('back');
    for (const y of [574, 570, 576]) { await scroll(y); expect(head().dataset.phone).toBe('back'); }
  });

  test('the keyboard brings it back', async () => {
    await scroll(600);
    expect(inView()).toBe(false);
    $('.sf-brand').focus({ preventScroll: true });
    await userEvent.tab();
    await vi.waitFor(() => expect(inView()).toBe(true));
    (document.activeElement as HTMLElement).blur();
  });

  test('a wider window has the laptop’s bar; back on the phone it starts anew', async () => {
    await size(LAPTOP);
    await vi.waitFor(() => expect(head().dataset.phone).toBeUndefined());
    await scroll(600);
    expect(head().dataset.phone).toBeUndefined();
    await size(PHONE);
    await vi.waitFor(() => expect(head().dataset.phone).toBe('off'));
    expect(inView()).toBe(false);
  });

  test('is paper, never glass, over a dark band', async () => {
    await scroll($('.band--deep').offsetTop + 60);
    await looked();
    expect(head().classList.contains('is-over-art')).toBe(false);
  });
});

describe('the language sheet', () => {
  test('opens with the three languages in their own names, the present one marked', async () => {
    await userEvent.click(langButton());
    expect($$('a', langs()).filter(shown).map((a) => [a.lang, a.getAttribute('aria-current')])).toEqual([['en-IN', null], ['hi-Latn', null], ['hi', 'page']]);
    await vi.waitFor(() => expect(langButton().getAttribute('aria-expanded')).toBe('true'));
  });

  test('Escape closes it, the focus returns to its button', async () => {
    langButton().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.tab();
    expect(langs().contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(open(langs())).toBe(false);
    expect(document.activeElement).toBe(langButton());
    await vi.waitFor(() => expect(langButton().getAttribute('aria-expanded')).toBe('false'));
  });

  test('the language in use only closes it', async () => {
    await userEvent.click(langButton());
    await Promise.all(langs().getAnimations({ subtree: true }).map((x) => x.finished));   // (the test driver scrolls the page when it finds the link still moving in, and that closes the sheet)
    await userEvent.click($('a[aria-current]', langs()));
    expect(open(langs())).toBe(false);
  });

  test('a small movement leaves it, scrolling on closes it', async () => {
    await userEvent.click(langButton());
    await vi.waitFor(() => expect(langButton().getAttribute('aria-expanded')).toBe('true'));
    await scroll(25);
    expect(open(langs())).toBe(true);
    await scroll(90);
    await vi.waitFor(() => expect(open(langs())).toBe(false));
  });

  test('another language takes the place along', async () => {
    await scroll($('#timings').offsetTop + 40);
    langButton().click();                             // (the test driver would scroll the page to reach the buttons)
    const english = $<HTMLAnchorElement>('a[hreflang="en-IN"]', langs());
    english.click();
    expect(english.hash).toBe('#timings');
  });
});

test('the menu sheet opens on its own name and gives its button back, without a ring after a finger', async () => {
  const button = $('[data-sf-menu-open]');
  await userEvent.click(button);
  expect(document.activeElement).toBe($('#sf-menu-h'));
  await userEvent.click($('[data-sf-sheet-close]', sheet()));
  await vi.waitFor(() => expect(open(sheet())).toBe(false));
  await vi.waitFor(() => expect(document.activeElement).toBe(button));
  expect(button.matches(':focus-visible')).toBe(false);
  button.focus();
  await userEvent.keyboard('{Enter}');
  await vi.waitFor(() => expect(open(sheet())).toBe(true));
  await userEvent.keyboard('{Escape}');
  await vi.waitFor(() => expect(document.activeElement).toBe(button));
  expect(button.matches(':focus-visible')).toBe(true);
});

test('the menu sheet: one doctor’s list opens at a time, and a place on this page closes the sheet', async () => {
  await userEvent.click($('[data-sf-menu-open]'));
  expect(sheet().matches(':modal')).toBe(true);
  const [a, b] = $$<HTMLDetailsElement>('.sf-sheet-door', sheet());
  await userEvent.click($('summary', a));
  await userEvent.click($('summary', b));
  expect([a!.open, b!.open]).toEqual([false, true]);
  await userEvent.click($('.sf-sheet-links a', sheet()));
  expect(sheet().open).toBe(false);
  expect(location.hash).toBe('#timings');
});
