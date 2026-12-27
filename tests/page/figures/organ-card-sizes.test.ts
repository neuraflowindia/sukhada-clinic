/* At every width, every organ, label and chip opens its own card, whole inside the window, leading to the right doctor. */
import { finger, inWindow, LAPTOP, middle, mouse, paint, PHONE, shown, SMALL_LAPTOP } from './helpers';
import { describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { CHIPS, LABELS, OPENS, family, organs, type Role } from './hero-data';
import { wordsOf } from './hero-page';
import { book, books, card, cards, gone, label, lit, name, open, organ, settled, state, toFigure, $$ } from './home-page';

describe.each([['1920', LAPTOP], ['1210', SMALL_LAPTOP], ['phone', PHONE]] as const)('%s wide', (_, window_) => {
  test('every organ opens its own card, inside the window, with its doctor’s Book', { timeout: 60_000 }, async () => {
    await open(window_);
    const touch = window_ === PHONE;
    for (const o of organs.filter((x) => !x.name.endsWith('-r') && OPENS[family(x.name)])) {
      const [role, key] = OPENS[family(o.name)]!.split('.') as [Role, string];
      if (touch) { await toFigure(); await finger.tap(organ(o.name)); } else await mouse.click(organ(o.name));
      await settled();
      expect([state(), name()], o.name).toEqual(['open', LABELS.find((l) => l.key === key)!.name]);
      expect(books(), o.name).toEqual(book(role));
      expect(card().innerText, o.name).toContain(wordsOf(role, key).when);
      expect(inWindow(card()), o.name).toBe(true);
      expect(shown(card().querySelector('[data-oc-close]')!), o.name).toBe(true);
      expect(new Set(lit()), o.name).toEqual(new Set(LABELS.find((l) => l.key === key)!.organs));
      expect(cards()).toBe(1);
      if (touch) { await userEvent.keyboard('{Escape}'); await gone(); }
    }
  });
  test('every label and chip opens its own card, inside the window', { timeout: 60_000 }, async () => {
    await open(window_);
    for (const c of [...LABELS, ...CHIPS]) {
      const a = label(c.key);
      if (window_ === PHONE) { a.scrollIntoView({ block: 'center', behavior: 'instant' }); await paint(); await finger.tap(middle(a)); } else a.click();
      await settled();
      expect([state(), name(), books()], c.key).toEqual(['open', c.name, book(c.role)]);
      expect(inWindow(card()), c.key).toBe(true);
      expect($$('a[aria-expanded="true"]').map((x) => x.textContent!.trim())).toEqual([c.name]);
      if (window_ === PHONE) { await userEvent.keyboard('{Escape}'); await gone(); }
    }
  });
});
