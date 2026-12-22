import { afterEach, beforeEach, expect, test } from 'vitest';
import { PHONE, device, framesAsked, loops, paint, reduceMotion, root, scrollTo, show, size, tab } from '../figures/helpers';
import { setupLivingLight } from '../../../src/scripts/living-light';

const GROUND = '<div class="va-living" aria-hidden="true"><i class="lg-pool lg-pool--1"></i><i class="lg-pool lg-pool--2"></i><i class="lg-pool lg-pool--t"></i></div>';
let band: HTMLElement;
beforeEach(async () => {
  await size(PHONE); await device();
  band = show(`<section class="va-section" style="position:relative;height:400px">${GROUND}</section>`);
  show('<div style="height:3000px"></div>');
  setupLivingLight();
  await paint();
});
afterEach(async () => { document.body.replaceChildren(); await scrollTo(0); });

test('the light drifts while the band is on the screen, without a single frame from a script', async () => {
  expect(loops(band)).toHaveLength(3);
  expect(await framesAsked()).toBe(0);
});
test('it rests off the screen and comes back', async () => {
  await scrollTo(2500); await paint();
  expect(loops(band)).toHaveLength(0);
  await scrollTo(0); await paint();
  expect(loops(band)).toHaveLength(3);
});
test('it rests in a hidden tab', () => {
  tab('hidden');
  expect(loops(band)).toHaveLength(0);
  tab('shown');
  expect(loops(band)).toHaveLength(3);
});
test('it stands still when the device asks for less motion, or turns out to be slow, also after the page has opened', async () => {
  await reduceMotion(true);
  expect(loops(band)).toHaveLength(0);
  await device(); await paint();
  expect(loops(band)).toHaveLength(3);
  root.dataset.tier = 'lite';
  await paint();
  expect(loops(band)).toHaveLength(0);
});
test('a band added later drifts too', async () => {
  const more = show(`<section class="va-section" style="position:absolute;inset:0 0 auto;height:200px">${GROUND}</section>`);
  setupLivingLight(more);
  await paint();
  expect(loops(more)).toHaveLength(3);
});
test('a browser that cannot say what is on the screen shows the light at rest', async () => {
  const more = show(`<section class="va-section" style="position:absolute;inset:0 0 auto;height:200px">${GROUND}</section>`);
  const had = Object.getOwnPropertyDescriptor(window, 'IntersectionObserver')!;
  delete (window as Partial<typeof window>).IntersectionObserver;
  setupLivingLight(more);
  Object.defineProperty(window, 'IntersectionObserver', had);
  await paint();
  expect(loops(more)).toHaveLength(0);
});
