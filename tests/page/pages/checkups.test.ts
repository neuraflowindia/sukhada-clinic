/* The check-ups page: choosing one shows its own sheet and sum, the tray lays out its things, Book everywhere speaks of it, and
   the choice goes along into another language. */
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { checkups } from '../../../src/lib/checkups.ts';
import { putCheckups } from './checkup-page.ts';
import { $, $$, frames, LAPTOP, looked, PHONE, put, shown, size, tabHidden, text } from './helpers.ts';
import { siteAt } from './site.ts';

const bare = location.pathname + location.search;
const choose = async (id: string): Promise<void> => { await userEvent.click($(`#${id}`).closest('label')!); await frames(); };
const sheets = (): string[] => $$('.cs-one').filter(shown).map((a) => a.getAttribute('aria-labelledby')!.slice(3));
const rupees = (s: string): number[] => [...s.matchAll(/₹([\d,]+)/g)].map((m) => Number(m[1]!.replace(/,/g, '')));
const things = (cls: string): string[] => $$(`.ct-place.${cls}`).map((p) => p.dataset.thing!);
const first = 'well';

beforeAll(async () => {
  await size(LAPTOP);
  document.documentElement.dataset.motion = 'reduce';
  putCheckups(await siteAt('/check-ups'));
  window.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) e.preventDefault(); });
  await import('../../../src/components/checkups/checkups.ts');
});
afterEach(async () => { vi.restoreAllMocks(); await size(LAPTOP); await choose(first); history.replaceState(null, '', bare); sessionStorage.clear(); window.scrollTo(0, 0); });

test('the first one is chosen, and only its sheet can be read', () => {
  expect(sheets()).toEqual([first]);
});

test('each choice: its own sheet, the same price on the choice and on the sheet, and that price is visit and tests together', async () => {
  for (const c of checkups(await siteAt('/check-ups'))) {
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

test('the tray: what is new comes down, what is not needed leaves, what stays is not moved', async () => {
  await choose('diabetes');
  const list = checkups(await siteAt('/check-ups')), of = (id: string): string[] => list.find((c) => c.id === id)!.tray.map((p) => p.thing);
  expect(things('is-new').sort()).toEqual(of('diabetes').filter((t) => !of(first).includes(t)).sort());
  expect($$('.ct-place:not(.is-off)').map((p) => p.dataset.thing!).sort()).toEqual(of('diabetes').sort());
});

test('a line of the list picks up its things from the tray', async () => {
  const line = $('.cs-one[data-for="1"] [data-things]');
  await userEvent.hover(line);
  expect(things('is-up')).toEqual(line.dataset.things!.split(' '));
  await userEvent.hover($('.ck-title'));
  expect(things('is-up')).toEqual([]);
});

test('on a phone the chosen one’s price and Book come into view above the bar, also when it is pressed again', async () => {
  await size([390, 520]);
  window.scrollTo(0, 0);
  await choose('diabetes');
  const seen = (): boolean => { const r = $$('.cs-cost').find((x) => (x as HTMLElement).offsetParent)!.getBoundingClientRect(); return r.bottom <= $('[data-sf-bar]').getBoundingClientRect().top && r.top >= 0; };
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
  const live = (): boolean => $('[data-ct]').classList.contains('is-live'), { emitEnv } = await import('../../../src/scripts/env.ts');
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
