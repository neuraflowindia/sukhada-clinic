/* From the gate to the blue door: the driver arrives, the lift rises, the door opens. Once; and it is never in anyone's way. */
import { device, dress, finish, LAPTOP, paint, pass, reduceMotion, root, scrollTo, show, shown, size, start, stopClock } from './helpers';
import { afterEach, beforeEach, expect, test } from 'vitest';
import css from '../../../src/components/visit/WayIn.astro?raw';
import meta from '../../../src/assets/entrance/entrance-meta.json';
import { mountWayIn } from '../../../src/components/visit/way-in';

const u = (n: number): string => `calc(${n} * var(--u))`;
const at = (b: { x: number; y: number; w: number; h: number }): string => `left:${u(b.x)};top:${u(b.y)};width:${u(b.w)};height:${u(b.h)}`;
const place = (n: number): string => `<span class="wi-n wi-n--${n}" aria-hidden="true"><b>${n}</b></span>`;
const markup = `
<section class="va-section va-band band--porcelain wi" aria-labelledby="wi-title" data-wi style="--cw:${meta.canvas.w};--ch:${meta.canvas.h};--phone-x:${meta.phone.x};--phone-w:${meta.phone.w};--rise:${u(meta.rise)}">
  <div class="wi-scene" data-live><div class="wi-stage" role="img" aria-label="The clinic from the gate to the blue door"><div class="wi-model">
    ${(['door', 'leaf', 'glow', 'lift', 'auto'] as const).map((n) => `<picture class="wi-piece wi-${n}" style="${at(meta.pieces[n])}"><img alt="" width="${meta.pieces[n].w}" height="${meta.pieces[n].h}"></picture>`).join('')}
    <svg class="wi-way" viewBox="0 0 ${meta.canvas.w} ${meta.canvas.h}" aria-hidden="true"><path class="wi-way-line" d="M404 898H768L1236 548" pathLength="1" /></svg>
  </div>${[1, 2, 3].map((n) => place(n).replace('wi-n ', 'wi-n wi-spot ')).join('')}</div></div>
  <div class="wi-in"><h2 class="t-h1 wi-title" id="wi-title">Up to the blue door</h2>
    <ol class="wi-places" role="list">${['The gate', 'The lift', 'The door'].map((name, i) => `<li>${place(1 + i)}<div><h3 class="wi-place">${name}</h3><p><span>How it looks there.</span></p></div></li>`).join('')}</ol></div>
</section>`;
let page: HTMLElement, section: HTMLElement;
const state = (): string => ['is-wait', 'is-play'].filter((c) => section.classList.contains(c)).join() || 'open';
const words = (): boolean => [...section.querySelectorAll('.wi-title, .wi-place, .wi-places p')].every(shown);
const top = (): number => section.querySelector('.wi-scene')!.getBoundingClientRect().top + window.scrollY;
/** The page as a visitor opens it, with a screen and a half above the section. */
const open = async (above = '1700px'): Promise<void> => {
  page = show(`<main><div style="height:${above}"></div>${markup}<div style="height:2400px"></div></main>`);
  section = page.querySelector('[data-wi]')!;
  await start('visit/WayIn');
  await paint();
};
dress(css);
beforeEach(async () => { root.dataset.js = 'on'; await device(); await size(LAPTOP); await scrollTo(0); });
afterEach(async () => { page?.remove(); await scrollTo(0); });

test('it waits below the screen, plays once when half of it is seen, and stays open', async () => {
  await open();
  expect([state(), words()]).toEqual(['is-wait', true]);
  stopClock();
  await scrollTo(top() - window.innerHeight * 0.8);          // only its top edge
  expect(state()).toBe('is-wait');
  await scrollTo(top() - 100);
  expect([state(), words()]).toEqual(['is-play', true]);
  await pass(3000);
  expect(state()).toBe('is-play');
  await pass(200);
  expect(state()).toBe('open');
  await scrollTo(0);
  await scrollTo(top() - 100);
  expect(state()).toBe('open');
});

test('the auto rolls in, and at the end the door stands open', async () => {
  await open();
  const auto = section.querySelector('.wi-auto')!, before = auto.getBoundingClientRect().left;
  await scrollTo(top() - 100);
  expect(state()).toBe('is-play');
  await finish(section);
  expect(auto.getBoundingClientRect().left).toBeGreaterThan(before + 100);
  expect(getComputedStyle(section.querySelector('.wi-glow')!).opacity).not.toBe('0');
});

test('the way draws from the auto to the blue door once, and then stands whole', async () => {
  await open();
  const left = (): number => parseFloat(getComputedStyle(section.querySelector('.wi-way-line')!).strokeDashoffset);
  expect(left()).toBe(1);                                    // nothing of it before the auto has come
  await scrollTo(top() - 100);
  expect(state()).toBe('is-play');
  await finish(section);
  expect(left()).toBe(0);
  page.remove();
  await device({ reduce: true });
  await open();
  expect(left()).toBe(0);
});

test('leaving before the end, or jumping past it, finishes it', async () => {
  await open();
  await scrollTo(top() - 100);
  expect(state()).toBe('is-play');
  await scrollTo(0);
  expect(state()).toBe('open');
  page.remove();
  await open();
  await scrollTo(top() + 1600);                              // a link to a part further down
  await scrollTo(top() + section.querySelector<HTMLElement>('.wi-scene')!.offsetHeight - 120);
  expect(state()).toBe('open');                              // back from below: nothing waits any more
});

test('a page opened at the section, the lighter tier and less motion show it open at once', async () => {
  await open('300px');
  expect(state()).toBe('open');
  page.remove();
  await device({ cores: 2 });
  await open();
  expect(state()).toBe('open');
  page.remove();
  await device({ reduce: true });
  await open();
  expect([state(), words()]).toEqual(['open', true]);
});

test('turning on less motion while it waits opens it', async () => {
  await open();
  expect(state()).toBe('is-wait');
  await reduceMotion(true);
  expect(state()).toBe('open');
});

test('a page without this section has nothing to start', () => {
  page.remove();
  expect(mountWayIn).not.toThrow();
});
