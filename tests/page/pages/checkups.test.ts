/* The check-ups page: choosing one shows its own sheet and sum, the tray is its list of contents, Book everywhere speaks of it, and
   the choice goes along into another language. */
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { checkups } from '../../../src/lib/checkups.ts';
import { ON, putCheckups } from './checkup-page.ts';
import { $, $$, frames, LAPTOP, looked, PHONE, put, shown, size, tabHidden, text } from './helpers.ts';
import { siteAt } from './site.ts';

const bare = location.pathname + location.search;
const choose = async (id: string): Promise<void> => { await userEvent.click($(`#${id}`).closest('label')!); await frames(); };
const sheets = (): string[] => $$('.cs-one').filter(shown).map((a) => a.getAttribute('aria-labelledby')!.slice(3));
const rupees = (s: string): number[] => [...s.matchAll(/₹([\d,]+)/g)].map((m) => Number(m[1]!.replace(/,/g, '')));
const first = 'well';

beforeAll(async () => {
  await size(LAPTOP);
  document.documentElement.dataset.motion = 'reduce';
  putCheckups(await siteAt('/check-ups', { switches: ON }));
  window.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) e.preventDefault(); });
  await import('../../../src/components/checkups/checkups.ts');
});
afterEach(async () => { vi.restoreAllMocks(); await size(LAPTOP); await choose(first); history.replaceState(null, '', bare); sessionStorage.clear(); window.scrollTo(0, 0); });

test('the first one is chosen, and only its sheet can be read', () => {
  expect(sheets()).toEqual([first]);
});

test('each choice: its own sheet, the same price on the choice and on the sheet, and that price is visit and tests together', async () => {
  for (const c of checkups(await siteAt('/check-ups', { switches: ON }))) {
    await choose(c.id);
    expect(sheets()).toEqual([c.id]);
    const sheet = $(`.cs-one[aria-labelledby="cs-${c.id}"]`), [all] = rupees(text($('.cs-price b', sheet))), parts = rupees(text($('.cs-price span', sheet)));
    expect(rupees(text($('.ck-price', $(`#${c.id}`).closest('label')!)))).toEqual([all]);
    expect(parts).toHaveLength(2);
    expect(parts[0]! + parts[1]!).toBe(all);
  }
});

test('by the keyboard: the arrows go from one to the next', async () => {
  $(`#${first}`).focus();
  await userEvent.keyboard('{ArrowDown}');
  expect(sheets()).toEqual([$$('[data-pick]')[1]!.id]);
});

describe('Book', () => {
  const others = (): HTMLAnchorElement[] => [$('.sf-head-book'), $('.sf-bar-main')];
  test('in the header and in the phone’s bar speaks of the chosen one', async () => {
    for (const id of ['diabetes', 'women']) {
      await choose(id);
      const own = $<HTMLAnchorElement>(`.cs a[data-book-checkup="${id}"]`);
      for (const a of others()) { expect(a.href).toBe(own.href); expect(a.dataset.bookCheckup).toBe(id); expect(a.dataset.book).toBe(own.dataset.book); expect(a.dataset.bookFor).toBe(own.dataset.bookFor); }
    }
    expect(others()[0]!.dataset.book).toBe('gynaecologist');
  });
  test('for a parent it is booked for someone else; going back to another one takes that away', async () => {
    const parent = $$<HTMLAnchorElement>('.cs a[data-book-for="other"]')[0]!.dataset.bookCheckup!;
    await choose(parent);
    expect(others().map((a) => a.dataset.bookFor)).toEqual(['other', 'other']);
    await choose('diabetes');
    expect(others().map((a) => a.dataset.bookFor)).toEqual([undefined, undefined]);
  });
});

const plainly = (x: string): string => x.replace(/\u2060/g, '').replace(/\s+/g, ' ');
const lies = (): HTMLElement[] => $$('.cs-rows > li').filter(shown);
const box = (css: string, li: Element): DOMRect => $(css, li).getBoundingClientRect();

test('the tray is the list of what is in it: every thing over its own name and one line, in the file’s order, nothing cut off', async () => {
  for (const c of checkups(await siteAt('/check-ups', { switches: ON }))) {
    await choose(c.id);
    expect(lies().map((li) => [li.dataset.thing, text($('b', li)), text($('.ct-line', li))])).toEqual(c.rows.map((r) => [r.thing, plainly(r.name), plainly(r.line.map((x) => x.text).join(''))]));
    const tray = lies()[0]!.closest('.ct')!.getBoundingClientRect();
    for (const li of lies()) {
      expect(box('.ct-thing', li).bottom).toBeLessThanOrEqual(box('b', li).top + 1);
      expect(box('b', li).bottom).toBeLessThanOrEqual(box('.ct-line', li).top + 1);
      expect(box('.ct-line', li).bottom).toBeLessThan(tray.bottom);
      expect(li.getBoundingClientRect().right).toBeLessThanOrEqual(tray.right);
    }
  }
});

describe('what two check-ups share', () => {
  const shared = async (): Promise<string[]> => {
    const list = checkups(await siteAt('/check-ups', { switches: ON })), of = (id: string): string[] => list.find((c) => c.id === id)!.rows.map((r) => r.thing);
    return of('diabetes').filter((t) => of(first).includes(t)).sort();
  };
  const kept = (): string[] => lies().filter((li) => li.classList.contains('is-kept')).map((li) => li.dataset.thing!).sort();
  const glides = (): Animation[] => lies().flatMap((li) => $('.ct-thing', li).getAnimations());
  const motion = async (to: 'full' | 'reduce'): Promise<void> => {
    document.documentElement.dataset.motion = to;
    (await import('../../../src/scripts/env.ts')).emitEnv();
  };

  test('stays on the tray, the rest is laid new; with less motion nothing glides', async () => {
    await choose('diabetes');
    expect((await shared()).length).toBeGreaterThan(0);
    expect(kept()).toEqual(await shared());
    expect(glides()).toEqual([]);
  });
  test('glides from where it stood to its new place', async () => {
    await motion('full');
    const names = await shared(), was = new Map(lies().map((li) => [li.dataset.thing!, box('.ct-thing', li)]));
    $('#diabetes').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    $('#diabetes').click();
    const running = glides();
    running.forEach((a) => { a.pause(); a.currentTime = 0; });
    expect(running).toHaveLength(names.length);
    for (const li of lies().filter((x) => names.includes(x.dataset.thing!))) {
      const at = box('.ct-thing', li), from = was.get(li.dataset.thing!)!;
      expect(Math.abs(at.left - from.left)).toBeLessThan(1);
      expect(Math.abs(at.top - from.top)).toBeLessThan(1);
    }
    running.forEach((a) => a.cancel());
    await motion('reduce');
  });
});

test('on a phone the chosen one’s price and Book come into view above the bar, also when it is pressed again', async () => {
  await size([390, 520]);
  window.scrollTo(0, 0);
  await choose('diabetes');
  const seen = (): boolean => { const r = $$('.cs-book').find((x) => (x as HTMLElement).offsetParent)!.getBoundingClientRect(); return r.bottom <= $('[data-sf-bar]').getBoundingClientRect().top && r.top >= 0; };
  await vi.waitFor(() => expect(seen()).toBe(true));
  window.scrollTo(0, 0);
  $('#diabetes').click();
  await vi.waitFor(() => expect(seen()).toBe(true));
  await size(PHONE);
});

test('an address with a check-up opens it', async () => {
  location.hash = '#women';
  await vi.waitFor(() => expect(sheets()).toEqual(['women']));
  location.hash = '#vaccines';                        // another part of the page leaves the choice
  await frames();
  expect(sheets()).toEqual(['women']);
});

test('another language takes the choice along; the language in use does not', async () => {
  await choose('women');
  $('a[aria-current]').click();
  expect(sessionStorage.getItem('site.checkup')).toBeNull();
  $('a[hreflang="hi"]').click();
  expect(sessionStorage.getItem('site.checkup')).toBe('women');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  expect(() => $('a[hreflang="hi"]').click()).not.toThrow();
});

test('the light over the tray rests while nobody sees it, and where less motion is asked for', async () => {
  const live = (): boolean => $$('[data-ct]').some((t) => t.classList.contains('is-live')), { emitEnv } = await import('../../../src/scripts/env.ts');
  expect(live()).toBe(false);
  document.documentElement.dataset.motion = 'full';
  document.documentElement.dataset.tier = 'full';
  emitEnv();
  await looked();
  expect(live()).toBe(true);
  tabHidden(true);
  expect(live()).toBe(false);
  tabHidden(false);
  expect(live()).toBe(true);
  put('<p style="height:3000px">.</p>');
  window.scrollTo({ top: 3000, behavior: 'instant' });
  await looked();
  expect(live()).toBe(false);
  document.documentElement.dataset.motion = 'reduce';
});
