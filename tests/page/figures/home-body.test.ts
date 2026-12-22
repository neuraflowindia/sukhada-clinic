/* Home's first two sections around the figure: the labels stand at their organs, and nobody is left at a place they cannot see. */
import { finish, inWindow, LAPTOP, middle, mouse, paint, scrollTo, SMALL_LAPTOP, size } from './helpers';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { LABELS } from './hero-data';
import { $, $$, label, lit, open, page, settled, top } from './home-page';

const pointers = async (): Promise<void> => {
  await settled();
  for (const l of LABELS) {
    const dot = middle(label(l.key).closest('.hb-l')!.querySelector('.hb-dot')!), body = $('.hb-plate [data-bf]').getBoundingClientRect();
    expect(Math.abs(dot[0] - (body.left + l.ax * body.width)), l.key).toBeLessThan(4);
    expect(Math.abs(dot[1] - (body.top + l.ay * body.height)), l.key).toBeLessThan(14);     // two labels on one organ stand 7 px apart
  }
};

describe('on a tall laptop', () => {
  beforeEach(() => open(LAPTOP));
  test('every label’s dot lies on its organ, also after the window has changed', async () => {
    await pointers();
    await size(SMALL_LAPTOP);
    await paint(4);
    await scrollTo(top('.hb-track') + SMALL_LAPTOP[1] * 1.02);
    await pointers();
  });
  test('the keyboard brings the band when it reaches a label, and the words when it goes back', async () => {
    const start = top('.hb-track');
    await scrollTo(start);
    $$('.hb-doc').at(-1)!.focus({ preventScroll: true });
    await userEvent.keyboard('{Tab}{Tab}');
    expect($('.hb-frame').contains(document.activeElement)).toBe(true);
    await vi.waitFor(() => expect(Math.abs(window.scrollY - start - LAPTOP[1])).toBeLessThan(4), 5000);
    await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}');
    expect($('.hb-words').contains(document.activeElement)).toBe(true);
    await vi.waitFor(() => expect(Math.abs(window.scrollY - Math.max(0, start))).toBeLessThan(4), 5000);
  });
  test('an organ under the mouse brightens its labels, and a label lights its organ', async () => {
    await mouse.move(middle($('.hb-plate .bf-hit[data-organ="womb"]')));
    expect($$('.hb-chip.is-near').map((c) => c.dataset.problem)).toEqual(['gynaecologist.periods', 'gynaecologist.pregnancy', 'gynaecologist.tryingForBaby']);
    await mouse.move(middle(label('kidneys')));
    expect([$$('.hb-chip.is-near').length, lit().sort()]).toEqual([0, ['kidney-l', 'kidney-r']]);
    await mouse.move([4, 4]);
    expect(lit()).toEqual([]);
  });
  test('the lamp follows the mouse over the open band, not over the closed one', async () => {
    await mouse.move([700, 500]);
    await paint();
    expect($('.hb-band').classList.contains('is-lamp')).toBe(true);
    await scrollTo(0);
    await mouse.move([702, 500]);
    await paint();
    expect($('.hb-band').classList.contains('is-lamp')).toBe(false);
  });
});

test('a doctor’s row leads to that doctor, with the focus on her name', async () => {
  await open(SMALL_LAPTOP, { reduce: true });
  await scrollTo(0);
  await mouse.click(middle($('.hb-doc--gynaecologist')));
  await finish(page);
  const name = document.querySelector('#dc-gynaecologist-name')!;
  expect(document.activeElement).toBe(name);
  await vi.waitFor(() => expect(inWindow(name)).toBe(true), 5000);
});
