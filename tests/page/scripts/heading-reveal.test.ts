import { afterEach, beforeEach, expect, test } from 'vitest';
import { LAPTOP, PHONE, device, paint, pass, scrollTo, show, shown, size, stopClock } from '../figures/helpers';
import { setupHeadingReveal } from '../../../src/scripts/heading-reveal';

beforeEach(async () => { await size(LAPTOP); await device(); });
afterEach(async () => { document.body.replaceChildren(); await scrollTo(0); });
const TITLE = 'What is <em class="w-life">troubling</em> you?';
/** A title (or a paragraph) two screens down. */
function below(html: string): HTMLElement {
  show('<div style="height:2400px"></div>');
  const el = show(html);
  show('<div style="height:2400px"></div>');
  return el;
}
const arrive = async (el: HTMLElement): Promise<void> => {
  const top = el.getBoundingClientRect().top + window.scrollY;
  await scrollTo(top - LAPTOP[1] - 40); await paint();
  await scrollTo(top - 500); await paint();
};

test('a title rises as it is reached, and afterwards its words are exactly as they were', async () => {
  const h = below(`<h2 data-reveal="head">${TITLE}</h2>`);
  setupHeadingReveal();
  await paint();
  expect(shown(h)).toBe(true);
  stopClock();
  await arrive(h);
  expect(h.querySelector('.va-line')).not.toBeNull();
  expect(h.textContent).toBe('What is troubling you?');    // whole for a screen reader all the while
  await pass(40);
  expect(shown(h)).toBe(true);
  await pass(1000);
  expect(h.innerHTML).toBe(TITLE);
  expect(h.className).toBe('');
});

test('a title whose lines are marked rises line by line and keeps its lines', async () => {
  const line = (i: number, t: string): string => `<span class="va-line"><span class="va-line-in" style="--i:${i}">${t}</span></span>`;
  const h = below(`<h2 data-reveal="head">${line(0, 'Two doctors.')}${line(1, 'One roof.')}</h2>`);
  setupHeadingReveal();
  stopClock();
  await arrive(h);
  await pass(1000);
  expect(h.querySelectorAll('.va-line')).toHaveLength(2);
  expect(h.className).toBe('');
});

test('a title on the screen already, or jumped past, stays readable', async () => {
  const first = show(`<h2 data-reveal="head">${TITLE}</h2>`), h = below(`<h2 data-reveal="head">${TITLE}</h2>`);
  setupHeadingReveal();
  await paint();
  await scrollTo(document.documentElement.scrollHeight); await paint();
  expect([first, h].map((x) => [shown(x), x.className])).toEqual([[true, ''], [true, '']]);
});

test('the page’s main title and one that asks to be left alone never move', async () => {
  const h = below(`<div><h1 class="t-display" data-reveal="head">${TITLE}</h1><div data-reveal="none"><h2 data-reveal="head">${TITLE}</h2></div></div>`);
  setupHeadingReveal();
  await arrive(h);
  expect(h.querySelectorAll('.va-head-pre, .va-head-go, .va-head-run, .va-line')).toHaveLength(0);
});

test('on a phone titles stand still; a paragraph fades in once', async () => {
  await size(PHONE);
  const box = below(`<div><h2 data-reveal="head">${TITLE}</h2><p data-reveal="fade">Come in the morning.</p></div>`);
  const [h, p] = [box.querySelector('h2')!, box.querySelector('p')!];
  setupHeadingReveal();
  setupHeadingReveal();
  await paint();
  const top = p.getBoundingClientRect().top;
  await scrollTo(top - PHONE[1] - 20); await paint();
  expect(h.className).toBe('');
  expect(shown(p)).toBe(false);
  await scrollTo(top - 300); await paint();
  p.getAnimations().forEach((a) => a.finish());
  expect(shown(p)).toBe(true);
});

test('with less motion nothing waits at all', async () => {
  await device({ reduce: true });
  const box = below(`<div><h2 data-reveal="head">${TITLE}</h2><p data-reveal="fade">Come in the morning.</p></div>`);
  setupHeadingReveal();
  await scrollTo(2400 - LAPTOP[1] - 40); await paint();
  expect([...box.children].map((x) => [shown(x), x.className])).toEqual([[true, ''], [true, '']]);
});
