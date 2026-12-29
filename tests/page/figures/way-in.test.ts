/* From the gate to the doctor's room: the way draws from number to number, once; and it is never in anyone's way. */
import { device, dress, finish, LAPTOP, paint, pass, PHONE, reduceMotion, root, scrollTo, show, shown, size, start, stopClock } from './helpers';
import { afterEach, beforeEach, expect, test } from 'vitest';
import css from '../../../src/components/visit/WayIn.astro?raw';
import { mountWayIn } from '../../../src/components/visit/way-in';

const PLACES = [['The gate', 400, 4 / 3], ['The waiting area', 612, 16 / 9], ['The glass doors', 375, 5 / 4]] as const;
const markup = `
<section class="va-section va-band band--porcelain wi" aria-labelledby="wi-title" data-wi>
  <div class="wi-in"><h2 class="t-h1 wi-title" id="wi-title">From the gate to the doctor’s room</h2>
    <div class="wi-scene" data-live><ol class="wi-places" role="list" style="--cols:${PLACES.map(([, w]) => `minmax(0, ${w}fr)`).join(' ')}">
      ${PLACES.map(([name, w, shape], i) => `<li class="wi-item wi-item--${i + 1}" style="--c:${i + 1}"><span class="wi-n wi-n--${i + 1}" aria-hidden="true"><b>${i + 1}</b></span><h3 class="wi-place">${name}</h3><picture class="wi-photo"><img alt="How it looks there" width="${w}" height="${Math.round(w / shape)}"></picture><p class="wi-text">What stands there.</p></li>`).join('')}
      <li class="wi-way" role="presentation" aria-hidden="true"><i></i></li></ol></div></div>
</section>`;
let page: HTMLElement, section: HTMLElement;
const state = (): string => ['is-wait', 'is-play'].filter((c) => section.classList.contains(c)).join() || 'whole';
const words = (): boolean => [...section.querySelectorAll('.wi-title, .wi-place, .wi-text, .wi-photo')].every(shown);
const top = (): number => section.querySelector('.wi-scene')!.getBoundingClientRect().top + window.scrollY;
const drawn = (): number => Number(getComputedStyle(section.querySelector('.wi-way')!).getPropertyValue('--wi-r'));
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

test('it waits below the screen, plays once as the photographs come into view, and stays whole', async () => {
  await open();
  expect([state(), words()]).toEqual(['is-wait', true]);
  stopClock();
  await scrollTo(top() - window.innerHeight * 0.9);          // only its top edge
  expect(state()).toBe('is-wait');
  await scrollTo(top() - 100);
  expect([state(), words()]).toEqual(['is-play', true]);
  await pass(1400);
  expect(state()).toBe('is-play');
  await pass(200);
  expect(state()).toBe('whole');
  await scrollTo(0);
  await scrollTo(top() - 100);
  expect(state()).toBe('whole');
});

test('the way draws to the last number once, the numbers fill as it goes, and then all stands', async () => {
  await open();
  const filled = (): string[] => [1, 2, 3].map((n) => getComputedStyle(section.querySelector(`.wi-n--${n}`)!, '::before').opacity);
  expect([drawn(), filled()]).toEqual([0, ['0', '0', '0']]);  // nothing of it before it is seen
  await scrollTo(top() - 100);
  expect(state()).toBe('is-play');
  await finish(section);
  expect([drawn(), filled()]).toEqual([1, ['1', '1', '1']]);
  page.remove();
  await device({ reduce: true });
  await open();
  expect([drawn(), filled()]).toEqual([1, ['1', '1', '1']]);
});

test.each([['laptop', LAPTOP], ['phone', PHONE]] as const)('on a %s the way goes through every number and ends at the last', async (_, screen) => {
  await size(screen);
  await open();
  const box = (what: string): DOMRect => section.querySelector(what)!.getBoundingClientRect(), way = box('.wi-way'), last = box('.wi-n--3');
  const along = way.width > way.height;
  for (const n of [1, 2]) {
    const d = box(`.wi-n--${n}`), [x, y] = [d.left + d.width / 2, d.top + d.height / 2];
    expect(Math.abs(along ? y - (way.top + way.height / 2) : x - (way.left + way.width / 2)), `number ${n}`).toBeLessThan(1.5);
    expect(along ? x > way.left && x < way.right : y >= way.top - 1 && y < way.bottom, `number ${n}`).toBe(true);
  }
  expect(along ? way.right : way.bottom).toBeGreaterThan(along ? last.left : last.top - 1);
  expect(along ? way.right : way.bottom).toBeLessThan(along ? last.right : last.bottom);
  expect(along).toBe(screen === LAPTOP);
});

test('on a laptop the photographs stand on one line, the first and the last alike in height', async () => {
  await open();
  await finish(section);
  const boxes = [...section.querySelectorAll('.wi-photo')].map((p) => p.getBoundingClientRect());
  for (const b of boxes) expect(Math.abs(b.bottom - boxes[0]!.bottom)).toBeLessThan(1);
  expect(Math.abs(boxes[0]!.height - boxes[2]!.height)).toBeLessThan(6);
  expect(boxes[1]!.height).toBeGreaterThan(boxes[0]!.height);
  expect(boxes[0]!.width).toBeLessThan(window.innerWidth / 3);      // the board's small print is not for reading here
});

test('leaving before the end, or jumping past it, finishes it', async () => {
  await open();
  await scrollTo(top() - 100);
  expect(state()).toBe('is-play');
  await scrollTo(0);
  expect(state()).toBe('whole');
  page.remove();
  await open();
  await scrollTo(top() + 1600);                              // a link to a part further down
  await scrollTo(top() + section.querySelector<HTMLElement>('.wi-scene')!.offsetHeight - 120);
  expect(state()).toBe('whole');                             // back from below: nothing waits any more
});

test('a page opened at the section, the lighter tier and less motion show it whole at once', async () => {
  await open('300px');
  expect(state()).toBe('whole');
  page.remove();
  await device({ cores: 2 });
  await open();
  expect(state()).toBe('whole');
  page.remove();
  await device({ reduce: true });
  await open();
  expect([state(), words()]).toEqual(['whole', true]);
});

test('turning on less motion while it waits makes it whole', async () => {
  await open();
  expect(state()).toBe('is-wait');
  await reduceMotion(true);
  expect(state()).toBe('whole');
});

test('a page without this section has nothing to start', () => {
  page.remove();
  expect(mountWayIn).not.toThrow();
});
