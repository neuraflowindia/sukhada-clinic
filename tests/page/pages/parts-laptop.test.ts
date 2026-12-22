/* The bar on a laptop: door menus and the menu sheet (mouse, keyboard, Escape, focus), the lens under the items, the plates
   behind the bar, text size, and the language links that keep the reader's place. */
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { FRAME_CSS, frameHtml, MAIN } from './frame.ts';
import { $, $$, frames, looked, put, shown, size, text } from './helpers.ts';
import { siteAt } from './site.ts';

const root = document.documentElement;
const door = (id: string): HTMLElement => $(`#sf-door-${id}`);
const doorButton = (id: string): HTMLElement => $(`[popovertarget="sf-door-${id}"]`);
const open = (el: Element): boolean => el.matches(':popover-open, dialog[open]');
const sheet = (): HTMLDialogElement => $('#sf-menu');
const head = (): HTMLElement => $('[data-sf-head]');
const lens = (): HTMLElement => $('[data-sf-lens]');
const item = (name: string): HTMLElement => $$('.sf-nav-i').find((i) => text(i) === name)!;
const scrollTo = async (y: number): Promise<void> => { window.scrollTo({ top: y, behavior: 'instant' }); await looked(); };
/** where a followed link would lead; the page itself is not left */
let led = '';

beforeAll(async () => {
  await size([1500, 900]);
  root.lang = 'en-IN';
  root.classList.add('sf-arrive');
  put(frameHtml(await siteAt('/'), MAIN), FRAME_CSS);
  window.addEventListener('click', (e) => { const a = (e.target as Element).closest('a'); if (a) { led = a.pathname + a.hash; if (a.hreflang || a.pathname !== location.pathname) e.preventDefault(); } });
  const { setupSettings } = await import('../../../src/scripts/theme.ts');
  setupSettings();
  await import('../../../src/components/parts/parts.ts');
});
beforeEach(async () => { led = ''; await scrollTo(0); await userEvent.hover($('footer'), { force: true }).catch(() => undefined); await scrollTo(0); });
afterEach(async () => {
  $$('[popover]').filter(open).forEach((p) => p.hidePopover());
  sheet().close();
  (document.activeElement as HTMLElement | null)?.blur();
  history.replaceState(null, '', location.pathname + location.search);
  delete root.dataset.motion;
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  await frames();
});

describe('a door menu', () => {
  test('opens from its button with its own links, and says so; one is open at a time', async () => {
    expect(doorButton('general').getAttribute('aria-expanded')).toBe('false');
    expect($$('a', door('general')), 'its links wait until it is opened').toHaveLength(0);
    await userEvent.click(doorButton('general'));
    expect(open(door('general'))).toBe(true);
    await vi.waitFor(() => expect(doorButton('general').getAttribute('aria-expanded')).toBe('true'));
    expect($$('.sf-door-links a', door('general')).filter(shown).length).toBeGreaterThan(5);
    expect($$('noscript', door('general'))).toHaveLength(0);
    await userEvent.click(doorButton('women'));
    expect([open(door('general')), open(door('women'))]).toEqual([false, true]);
    await vi.waitFor(() => expect([doorButton('general'), doorButton('women')].map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true']));
  });

  test('by the keyboard: Enter opens, Tab goes into it, Escape closes and the focus is back on the button', async () => {
    doorButton('women').focus();
    await userEvent.keyboard('{Enter}');
    expect(open(door('women'))).toBe(true);
    await userEvent.tab();
    expect(door('women').contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(open(door('women'))).toBe(false);
    expect(document.activeElement).toBe(doorButton('women'));
  });

  test('a press elsewhere closes it', async () => {
    await userEvent.click(doorButton('general'));
    await userEvent.click($('.opening'), { position: { x: 1300, y: 600 } });
    expect(open(door('general'))).toBe(false);
  });

  test('closes when its link leads to a place on this same page, and stays for a link to another page', async () => {
    await userEvent.click(doorButton('general'));
    const link = $<HTMLAnchorElement>('.sf-door-links a', door('general')), was = link.getAttribute('href')!;
    await userEvent.click(link);
    expect(open(door('general'))).toBe(true);
    link.setAttribute('href', '#fees');
    await userEvent.click(link);
    expect(open(door('general'))).toBe(false);
    expect(location.hash).toBe('#fees');
    link.setAttribute('href', was);
  });
});

describe('the menu sheet', () => {
  const button = (): HTMLElement => $('[data-sf-menu-open]');

  test('opens over the page with the focus inside, Escape closes it and gives the focus back', async () => {
    expect($$('a', sheet())).toHaveLength(0);
    button().focus();
    await userEvent.keyboard('{Enter}');
    await vi.waitFor(() => expect(sheet().matches(':modal')).toBe(true));
    expect(document.activeElement).toBe($('[data-sf-sheet-close]'));
    expect($$('.sf-sheet-links a').filter(shown)).toHaveLength(2);
    for (let i = 0; i < 12; i++) { await userEvent.tab(); expect(sheet().contains(document.activeElement) || document.activeElement === document.body).toBe(true); }
    await userEvent.keyboard('{Escape}');
    expect(sheet().open).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  test('closes by its cross and by a press beside it', async () => {
    await userEvent.click(button());
    await userEvent.click($('[data-sf-sheet-close]'));
    expect(sheet().open).toBe(false);
    await userEvent.click(button());
    await userEvent.click($('.opening'), { position: { x: 100, y: 500 }, force: true });
    await vi.waitFor(() => expect(sheet().open).toBe(false));
  });

  test('a link to a place on this page closes it and goes there', async () => {
    await userEvent.click(button());
    await userEvent.click($$('.sf-sheet-links a')[0]!);
    expect(sheet().open).toBe(false);
    expect(location.hash).toBe('#timings');
    expect(root.classList.contains('sf-jump'), 'everything below is drawn before the page moves').toBe(true);
  });

  test('its text size buttons show the size in use', async () => {
    await userEvent.click($('[data-sf-menu-open]'));
    const [normal, large] = $$('[data-text-size-set]', sheet());
    expect(normal!.getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(large!);
    expect([normal, large].map((b) => b!.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(root.dataset.textSize).toBe('large');
    await userEvent.click(normal!);
  });
});

test('A+ in the bar makes the words larger, keeps the choice, and takes it back', async () => {
  const b = $('[data-text-size-toggle]');
  b.style.display = 'grid';                           // shown on tablets; the script is the same
  await userEvent.click(b);
  expect(b.getAttribute('aria-checked')).toBe('true');
  expect(root.dataset.textSize).toBe('large');
  expect(localStorage.getItem('site.textSize')).toBe('large');
  await userEvent.click(b);
  expect(b.getAttribute('aria-checked')).toBe('false');
  expect(root.dataset.textSize).toBe('normal');
  b.style.display = '';
});

describe('the lens under the items', () => {
  /** how far the lens stands from an item, both edges */
  const off = (i: HTMLElement): number => { const a = lens().getBoundingClientRect(), b = i.getBoundingClientRect(); return Math.max(Math.abs(a.left - b.left), Math.abs(a.right - b.right)); };

  test('comes under the item the mouse is on, glides to the next one, and goes when the mouse leaves', async () => {
    await userEvent.hover(item('Visit us'));
    await vi.waitFor(() => { expect(lens().classList.contains('is-on')).toBe(true); expect(off(item('Visit us'))).toBeLessThan(1.5); });
    await userEvent.hover(item('Timings'));
    await vi.waitFor(() => expect(off(item('Timings'))).toBeLessThan(1.5));
    expect($$('.is-lensed')).toEqual([item('Timings')]);
    await userEvent.hover($('.sf-brand'));
    expect(lens().classList.contains('is-on')).toBe(false);
    expect($$('.is-lensed')).toEqual([]);
  });

  test('follows the keyboard, and leaves with it', async () => {
    $('.sf-brand').focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(doorButton('general'));
    await vi.waitFor(() => { expect(lens().classList.contains('is-on')).toBe(true); expect(off(doorButton('general'))).toBeLessThan(1.5); });
    await userEvent.hover(item('Timings'));
    await userEvent.hover($('.sf-brand'));
    expect(lens().classList.contains('is-on'), 'the keyboard is still there').toBe(true);
    $<HTMLElement>('.sf-brand').focus();
    await vi.waitFor(() => expect(lens().classList.contains('is-on')).toBe(false));
  });

  test('where less motion is asked for it is simply there', async () => {
    root.dataset.motion = 'reduce';
    await userEvent.hover(item('Timings'));
    await userEvent.hover(item('Visit us'));
    expect(off(item('Visit us'))).toBeLessThan(1.5);
  });
});

test('the plate behind the bar: none at the top, paper once the page has moved, glass over a dark band', async () => {
  const see = (name: string): boolean => getComputedStyle($(`.sf-head-plate--${name}`)).visibility === 'visible';
  await vi.waitFor(() => expect([see('paper'), see('glass')]).toEqual([false, false]));
  await scrollTo(400);
  expect(head().classList.contains('is-scrolled')).toBe(true);
  expect(see('paper')).toBe(true);
  expect(head().classList.contains('is-over-art')).toBe(false);
  await scrollTo($('.band--deep').offsetTop + 100);
  expect(head().classList.contains('is-over-art')).toBe(true);
  expect(see('glass')).toBe(true);
  await scrollTo(0);
  expect(head().classList.contains('is-scrolled') || head().classList.contains('is-over-art')).toBe(false);
});

describe('the other language opens where the reader was', () => {
  const to = (lang: string): HTMLAnchorElement => $(`.sf-lang a[hreflang="${lang}"]`);

  test('at the top: at the top', async () => {
    await userEvent.click(to('hi'));
    expect(led).toBe('/hi');
    expect(sessionStorage.getItem('site.langPlace')).toBeNull();
  });

  test('in a section with a name: at that section', async () => {
    await scrollTo($('#timings').offsetTop - 100);
    await userEvent.click(to('hi'));
    expect(led).toBe('/hi#timings');
    await scrollTo($('#doctors').offsetTop - 100);
    await userEvent.click(to('hi-Latn'));
    expect(led).toMatch(/#doctors$/);
  });

  test('in a part without a name: as far down it as he was', async () => {
    const band = $('.band--deep');
    await scrollTo(band.offsetTop + 200);
    await userEvent.click(to('hi'));
    expect(led).toBe('/hi');
    const [part, down] = sessionStorage.getItem('site.langPlace')!.split(':').map(Number);
    expect(part, 'the thin line between two sections is no section').toBe(3);
    expect(down).toBeCloseTo(0.25, 2);
  });

  test('in the footer: at the page’s last section', async () => {
    await scrollTo(1e6);
    await userEvent.click(to('hi'));
    expect(led).toBe('/hi#fees');
  });

  test('the wheel button opens a new tab there too', async () => {
    await scrollTo($('#timings').offsetTop - 100);
    to('hi').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1, cancelable: true }));
    expect(to('hi').hash).toBe('#timings');
  });

  test('the language he is reading goes nowhere', async () => {
    await scrollTo(1000);
    const was = location.href;
    let kept = false;
    window.addEventListener('click', (e) => { kept = e.defaultPrevented; }, { once: true });
    await userEvent.click(to('en-IN'));
    expect(kept).toBe(true);
    expect(location.href).toBe(was);
    expect(Math.round(window.scrollY)).toBe(1000);
  });
});

test('once arrived, the page glides again', async () => {
  await vi.waitFor(() => expect(root.classList.contains('sf-arrive')).toBe(false));
});

test('made narrow, the glass is gone; made wide, it is watched again', async () => {
  await scrollTo($('.band--deep').offsetTop + 100);
  expect(head().classList.contains('is-over-art')).toBe(true);
  await page.viewport(390, 780);
  await vi.waitFor(() => expect(head().classList.contains('is-over-art')).toBe(false));
  await size([1500, 900]);
  await vi.waitFor(async () => { await scrollTo($('.band--deep').offsetTop + 100); expect(head().classList.contains('is-over-art')).toBe(true); });
});
