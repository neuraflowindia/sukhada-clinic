/* An older browser on a slow line, with its storage blocked: the buttons it does not know still open and close the menu, the
   panels still find their place, a menu pressed open before the script came is filled, and the notice can be closed. */
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FRAME_CSS, frameHtml, MAIN } from './frame.ts';
import { $, $$, frames, put, shown, size, text } from './helpers.ts';
import { siteAt } from './site.ts';

const sheet = (): HTMLDialogElement => $('#sf-menu');
const women = (): HTMLElement => $('#sf-door-women');
const lost: Array<[object, string, PropertyDescriptor]> = [];
const without = (o: object, key: string): void => { const d = Object.getOwnPropertyDescriptor(o, key); if (d) { lost.push([o, key, d]); Reflect.deleteProperty(o, key); } };

beforeAll(async () => {
  await size([1500, 900]);
  document.documentElement.lang = 'en-IN';
  without(HTMLButtonElement.prototype, 'command');
  without(HTMLDialogElement.prototype, 'closedBy');
  const supports = CSS.supports.bind(CSS);
  vi.spyOn(CSS, 'supports').mockImplementation(((a: string, ...b: string[]) => !a.startsWith('anchor-name') && supports(a, ...(b as [string]))) as typeof CSS.supports);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  put(frameHtml(await siteAt('/', { now: '2026-12-22T10:00', leave: [{ doctor: 'gynaecologist', from: '2026-12-22', to: '2026-12-24' }] }), MAIN, { old: true }), FRAME_CSS);
  window.addEventListener('click', (e) => { const a = (e.target as Element).closest('a'); if (a && (a.hreflang || a.pathname !== location.pathname)) e.preventDefault(); });
  sheet().showModal();                               // both opened before the script is there
  women().showPopover();
  document.documentElement.classList.add('sf-arrive');
  const ready = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
  await import('../../../src/components/parts/parts.ts');
  expect($$('a', sheet())).toHaveLength(0);
  ready.mockReturnValue('interactive');
  document.dispatchEvent(new Event('DOMContentLoaded'));
  ready.mockRestore();
});
afterAll(() => { vi.restoreAllMocks(); lost.forEach(([o, key, d]) => Object.defineProperty(o, key, d)); });

test('what was opened before the script came is filled, and its button says it is open', async () => {
  expect($$('.sf-sheet-links a', sheet()).length).toBeGreaterThan(0);
  sheet().close();
  expect($('[popovertarget="sf-door-women"]').getAttribute('aria-expanded')).toBe('true');
  expect($$('.sf-door-links a', women()).filter(shown).length).toBeGreaterThan(5);
  women().hidePopover();
});

test('the page glides again only once it has loaded', async () => {
  const c = document.documentElement.classList;
  await frames();
  expect(c.contains('sf-arrive')).toBe(true);
  window.dispatchEvent(new Event('load'));
  await frames();
  expect(c.contains('sf-arrive')).toBe(false);
});

test('Menu opens the sheet; its cross, a press beside it and Escape close it', async () => {
  const button = $('[data-sf-menu-open]');
  await userEvent.click(button);
  expect(sheet().matches(':modal')).toBe(true);
  await userEvent.click($('.sf-sheet-h'));
  expect(sheet().open, 'a press inside keeps it').toBe(true);
  await userEvent.click($('[data-sf-sheet-close]'));
  expect(sheet().open).toBe(false);
  await userEvent.click(button);
  await userEvent.click($('.opening'), { position: { x: 100, y: 500 }, force: true });
  expect(sheet().open).toBe(false);
  await userEvent.click(button);
  await userEvent.keyboard('{Escape}');
  expect(sheet().open).toBe(false);
});

test('a door menu stands under the bar', async () => {
  await userEvent.click($('[popovertarget="sf-door-general"]'));
  const panel = $('#sf-door-general'), bar = $('.sf-head-in').getBoundingClientRect().bottom;
  expect(parseFloat(panel.style.getPropertyValue('--sf-pop-top'))).toBeCloseTo(bar, 0);
  expect(parseFloat(panel.style.getPropertyValue('--sf-pop-left'))).toBeCloseTo($('[data-sf-nav]').getBoundingClientRect().left - 12, 0);
  panel.hidePopover();
});

test('the other language still opens, without the place', async () => {
  const band = $('.band--deep'), hindi = $<HTMLAnchorElement>('.sf-lang a[hreflang="hi"]');
  window.scrollTo({ top: band.offsetTop + 200, behavior: 'instant' });
  await userEvent.click(hindi);
  expect(hindi.hash).toBe('');
  window.scrollTo({ top: 0, behavior: 'instant' });
});

test('the notice is read, closed, and the focus goes on to the page', async () => {
  const strip = $('#sf-notice');
  expect(text(strip)).toContain('Dr. Meera');
  await userEvent.click($('[data-notice-close]'));
  expect(document.getElementById('sf-notice')).toBeNull();
  expect(document.activeElement).toBe($('#main'));
});
