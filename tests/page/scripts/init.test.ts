/* The one script every page loads: what it finds in the markup, it wires. */
import { beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { LAPTOP, device, finger, loops, middle, mouse, paint, root, scrollTo, show, shown, size, tab } from '../figures/helpers';

const card = (n: number, live = true): string => `<article class="va-card ${live ? 'va-card--live' : ''}" style="position:absolute;left:${n * 320}px;top:0;width:300px;height:200px">
  <span class="vc-fx" aria-hidden="true"><i class="vc-sheen"></i><span class="vc-edge"><i></i></span></span><p>Card ${n}</p></article>`;
/** The clinic of a page whose clock is held at a Tuesday, 10 in the morning; Dr. Sanjay is in till 1:30 pm. */
const clock = { fixedAt: '2026-12-22T10:00', input: { lang: 'en', live: true, holidays: [], doctors: [{ role: 'physician', name: 'Dr. Sanjay', leave: [], sessions: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '10:00', to: '13:30' }] }],
  templates: { openNow: 'Open now', doctorTill: '{doctor} till {time}', hereTill: 'here till {time}', row: '{doctor} · {when}', line: '{doctor}: {when}', weekly: '{days}, {times}' } } };
let engines: typeof import('../../../src/scripts/init');

beforeAll(async () => {
  await size(LAPTOP); await device();
  await mouse.move([5, 1000]);
  const fetched = vi.spyOn(console, 'error');
  show(`<main>
    <script type="application/json" data-clock-input>${JSON.stringify(clock)}</script>
    <p data-clock="when:physician"></p>
    <section style="position:relative;height:220px">${card(1)}${card(2)}${card(3, false)}</section>
    <section class="va-section" style="position:relative;height:200px"><div class="va-living"><i class="lg-pool"></i></div><h2 data-reveal="head">Near the top</h2></section>
    <div class="bg-grid bg-grid--live" style="height:100px"><span class="bg-grid-lens"><i></i></span></div>
    <button type="button" data-text-size-set="large">Large letters</button>
    <figure class="va-plate" data-plate="heart" tabindex="0" style="width:80px;height:80px"><div class="va-plate-stage"></div></figure>
    <div style="height:2000px"></div>
    <section data-enter="rise" id="later" style="height:200px">Later</section>
    <h2 data-reveal="head" id="title">A title <em class="w-life">below</em></h2>
    <div style="height:2000px"></div></main>`);
  tab('hidden');                                           // no measuring of this machine's frames (helpers.ts)
  engines = await import('../../../src/scripts/init');
  tab('shown');
  await document.fonts.ready;
  await vi.waitFor(() => expect(document.querySelector('#title')).toBeTruthy());
  await paint(8);
  expect(fetched).not.toHaveBeenCalled();
});

test('the time lines are right for the hour in India', () => {
  expect(document.querySelector('[data-clock]')!.textContent).toBe('here till 1:30\u00a0pm');
  expect(root.dataset.clockOpen).toBe('true');
});

test('the settings, the plates and the living light answer', async () => {
  await userEvent.click(document.querySelector('[data-text-size-set]')!);
  expect(root.dataset.textSize).toBe('large');
  engines.setTextSize('normal');
  document.querySelector<HTMLElement>('.va-plate')!.focus();
  expect(document.querySelector('.va-plate')!.classList.contains('is-examined')).toBe(true);
  expect(loops(document.querySelector('.va-living')!)).toHaveLength(1);
});

test('all live cards of a section are made ready while the mouse is in it, never for a finger', async () => {
  const cards = [...document.querySelectorAll('.va-card')], ready = (): boolean[] => cards.map((c) => c.hasAttribute('data-warm'));
  await finger.tap(middle(cards[0]!));
  expect(ready()).toEqual([false, false, false]);
  await mouse.move(middle(cards[0]!));
  expect(ready()).toEqual([true, true, false]);
  await vi.waitFor(() => expect((cards[0]!.querySelector('.vc-sheen') as HTMLElement).style.transform).toContain('translate3d'));
  await mouse.move([5, 1000]);
  expect(ready()).toEqual([false, false, false]);
});

test('sections and titles further down wait for their entrance', async () => {
  const later = document.querySelector<HTMLElement>('#later')!;
  await vi.waitFor(() => expect(document.querySelector<HTMLElement>('#title')!.dataset.revealArmed).toBe('1'));
  const top = later.getBoundingClientRect().top + window.scrollY;
  await scrollTo(top - LAPTOP[1] - 80);
  expect(shown(later)).toBe(false);
  await scrollTo(top - 400); await paint(5);
  expect(later.classList.contains('is-in')).toBe(true);
  await scrollTo(0);
});

test('markup added later is wired by the same call, once', async () => {
  const more = show(`<div style="position:absolute;top:600px;left:0;width:1000px;height:220px">${card(1)}</div>`);
  engines.wire(more); engines.wire(more);
  expect((more.firstElementChild as HTMLElement).dataset.lightWired).toBe('1');
  await mouse.move(middle(more.firstElementChild!));
  expect(more.firstElementChild!.hasAttribute('data-warm')).toBe(true);
});
