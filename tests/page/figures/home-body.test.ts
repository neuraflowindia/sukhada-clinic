/* Home's first two sections around the figure: the labels stand at their organs, and nobody is left at a place they cannot see. */
import { finish, inWindow, LAPTOP, middle, mouse, paint, PHONE, scrollTo, SMALL_LAPTOP, size } from './helpers';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import meta from '../../../src/assets/body/body-meta.json';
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

const box = (el: Element): DOMRect => el.getBoundingClientRect();
/** The hero's still view: the whole head under the case's top, the heart alight in it, and the figure running on below its foot. */
const close = (): void => {
  const c = box($('.hb-case')), f = box($('.hb-case [data-bf]')), heart = middle($('.hb-case .bf-hit[data-organ="heart"]'));
  expect(f.top + meta.headTop.y * f.height, 'the head is inside the case').toBeGreaterThan(c.top);
  expect(f.bottom, 'the figure runs on below').toBeGreaterThan(c.bottom + 0.2 * f.height);
  expect(heart[1], 'the heart is in the picture').toBeLessThan(c.bottom - 0.1 * c.height);
  expect(Number(getComputedStyle($('.hb-case .bf-heart')).opacity)).toBeGreaterThan(0.9);
};

describe('one figure, one journey', () => {
  test.each([['1920', LAPTOP], ['1210', SMALL_LAPTOP]] as const)('%s wide: it opens close with its heart alight and draws back to its full height', async (_, window_) => {
    await open(window_);
    const fig = $('.hb-plate [data-bf]'), at = top('.hb-track'), whole = box(fig);
    const light = (): number => Number(getComputedStyle(fig.querySelector('.bf-heart')!).opacity);
    expect($$('[data-bf]').filter((f) => f.checkVisibility())).toEqual([fig]);
    expect(light()).toBeLessThan(0.05);
    expect(whole.bottom).toBeLessThan(window_[1] + 1);
    await scrollTo(0);
    await finish(page);
    const near = box(fig);
    expect(near.height / whole.height).toBeGreaterThan(1.45);
    expect(near.height / whole.height).toBeLessThan(1.65);
    expect(light()).toBeGreaterThan(0.9);
    const heights: number[] = [];
    for (let s = 0; s <= 10; s += 1) { await scrollTo(at + (s / 10) * window_[1]); heights.push(box(fig).height); }
    heights.slice(1).forEach((h, i) => expect(h, `step ${i + 1}`).toBeLessThan(heights[i]! + 1));      // it only ever draws back
  });
  test('with less motion a laptop has two still pictures: close in the hero, whole below', async () => {
    await open(SMALL_LAPTOP, { reduce: true });
    close();
    expect(box($('.hb-plate [data-bf]')).height).toBeLessThan(box($('.hb-case [data-bf]')).height / 1.3);
    expect($('.hb-plate .bf-heart').checkVisibility()).toBe(false);
  });
  test.each([['a phone', PHONE], ['a tablet', [768, 1024]]] as const)('%s has one body, large, with every organ in its case, and the choices follow it, sugar first', async (_, window_) => {
    await open(window_);
    const c = box($('.hb-case')), one = $('.hb-case [data-bf]');
    expect($$('[data-bf]').filter((f) => f.checkVisibility())).toEqual([one]);
    expect(box(one).height).toBeGreaterThan(c.height * 0.95);
    for (const hit of one.querySelectorAll('.bf-hit')) {
      const [x, y] = middle(hit);
      expect(x > c.left && x < c.right && y > c.top && y < c.bottom - 20, (hit as HTMLElement).dataset.organ).toBe(true);
    }
    expect(box($('.hb-h2')).top).toBeGreaterThan(c.bottom);
    expect(box($('.hb-group')).top - box($('.hb-h2')).bottom, 'nothing stands between the question and the choices').toBeLessThan(60);
    expect($('.hb-chip').dataset.problem).toBe('physician.sugar');
    for (const chip of $$('.hb-chip')) expect(box(chip).height).toBeGreaterThanOrEqual(44);
  });
});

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
