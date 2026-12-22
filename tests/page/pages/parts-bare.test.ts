/* A page that carries few of the shared parts (no bar, no menu, no notice): the script runs, and what is there works. */
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { $, clean, frames, PHONE, put, size } from './helpers.ts';

const failed = vi.fn();
beforeAll(async () => {
  await size(PHONE);
  window.addEventListener('error', failed);
  put(`<main id="main"></main><div style="height:3000px"></div><a href="/hi/visit-us" hreflang="hi">हिंदी</a><div class="sf-pop" id="alone" popover><template data-sf-lazy><a href="#main">Up</a></template></div>
    <dialog data-sf-sheet id="sf-menu"><p>Menu</p></dialog>`);
  window.addEventListener('click', (e) => e.preventDefault());
  sessionStorage.setItem('site.langPlace', '9:0.5');          // from a page with more parts than this one
  await import('../../../src/components/parts/parts.ts');
});
afterAll(() => { window.removeEventListener('error', failed); clean(); });

test('a place this page does not have leaves the reader at the top, and is forgotten', () => {
  expect(window.scrollY).toBe(0);
  expect(sessionStorage.getItem('site.langPlace')).toBeNull();
});

test('the other language opens plainly where no part can be named', async () => {
  window.scrollTo({ top: 900, behavior: 'instant' });
  const hindi = $<HTMLAnchorElement>('a[hreflang]');
  hindi.click();
  expect(hindi.pathname + hindi.hash).toBe('/hi/visit-us');
  expect(sessionStorage.getItem('site.langPlace')).toBeNull();
});

test('a panel without a button is filled once, and closes by its link', () => {
  const panel = $('#alone');
  panel.showPopover();
  panel.hidePopover();
  panel.showPopover();
  expect(panel.querySelectorAll('a')).toHaveLength(1);
  $('a', panel).click();
  expect(panel.matches(':popover-open')).toBe(false);
});

test('a menu without a list of its own opens and closes', () => {
  const menu = $<HTMLDialogElement>('#sf-menu');
  menu.showModal();
  menu.close();
  document.dispatchEvent(new MouseEvent('click', { bubbles: true }));     // a click that comes from no element
  expect(menu.open).toBe(false);
});

test('nothing went wrong on the way', async () => {
  window.dispatchEvent(new Event('resize'));
  await frames();
  expect(failed).not.toHaveBeenCalled();
});
