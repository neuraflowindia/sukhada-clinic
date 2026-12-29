/* On a phone the questions stay a book: one cover round both pages, a tab at the edge of every subject, and the chosen subject's
   strip in place of its tab. */
import { userEvent } from 'vitest/browser';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { setupAsk } from '../../../src/components/questions/questions.ts';
import { DESK_CSS, deskHtml } from './desk.ts';
import { $, $$, clean, frames, PHONE, put, size } from './helpers.ts';
import { siteAt } from './site.ts';

const root = document.documentElement;
beforeEach(async () => {
  root.dataset.motion = 'reduce';
  await size(PHONE);
  setupAsk(put(deskHtml(await siteAt('/questions')), DESK_CSS));
  await frames();
});
afterEach(() => { clean(); root.removeAttribute('data-motion'); });
const tab = (id: string): CSSStyleDeclaration => getComputedStyle($(`#g-${id} .qs-head`), '::after');

test('the cover shows on all four sides, and both pages lie inside it', () => {
  const book = $('.qd-book'), cover = getComputedStyle(book), inside = book.getBoundingClientRect();
  for (const width of [cover.borderTopWidth, cover.borderRightWidth, cover.borderBottomWidth, cover.borderLeftWidth]) expect(parseFloat(width)).toBeGreaterThanOrEqual(8);
  for (const page of ['.qm', '.qs-rows']) {
    const at = $(page).getBoundingClientRect();
    expect(at.left - inside.left).toBeGreaterThanOrEqual(8);
    expect(inside.right - at.right).toBeGreaterThanOrEqual(8);
  }
  expect(root.scrollWidth).toBe(root.clientWidth);
});

test('every subject has its tab past the cover, and the opened one a strip instead', async () => {
  const left = $('.qd-book').getBoundingClientRect().left, subjects = $$('.qs-rows [data-ask-group]').map((g) => g.dataset.askGroup!);
  expect(subjects).toHaveLength(9);
  for (const id of subjects) {
    expect($(`#g-${id} .qs-head`).getBoundingClientRect().left + parseFloat(tab(id).left), id).toBeLessThan(left);
    expect(tab(id).opacity, id).toBe('1');
  }
  await userEvent.click($('#g-fees [data-ask-fold]'));
  expect([tab('fees').opacity, getComputedStyle($('#g-fees .qs-head'), '::before').opacity, tab('booking').opacity]).toEqual(['0', '1', '1']);
});
