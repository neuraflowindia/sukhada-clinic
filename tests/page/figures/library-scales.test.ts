/* The two scales of the articles (sugar, haemoglobin): the reader sets a number with the keys, a press or a drag, and the row it
   stands in comes forward. Every answer is on the page without any of that. */
import { device, dress, finger, LAPTOP, middle, mouse, paint, pass, PHONE, root, show, shown, size, start, stopClock, tab } from './helpers';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import scaleCss from '../../../src/components/library/Scale.astro?raw';
import sugarCss from '../../../src/components/library/SugarScale.astro?raw';
import bloodCss from '../../../src/components/library/BloodScale.astro?raw';
import toggleCss from '../../../src/components/ui/Toggle.astro?raw';
import { BLOOD_RANGE, BLOOD_ROWS, BLOOD_ROWS_PREGNANT } from '../../../src/components/library/figure-data-blood-scale';
import { SUGAR_RANGE, SUGAR_ROWS } from '../../../src/components/library/figure-data-fasting-day';
import { heightOf, numberAt, rowOf, type Ruler } from '../../../src/components/library/scale';

type Rows = readonly { id: string; from: number; tone: string }[];
type Range = { min: number; max: number; step: number; start: number };
/** A scale as Scale.astro writes it. */
const scale = (cls: string, unit: string, range: Range, sets: Rows[], things: string, choice = '', answer = ''): string => `<div class="sc ${cls}" data-scale data-enter="scale" role="group" aria-label="Your number">${choice}
  <div class="sc-body" data-scale-body><div class="sc-lane" data-scale-lane><div class="sc-things" aria-hidden="true">${things}</div>
    <input class="sc-range" type="range" min="${range.min}" max="${range.max}" step="${range.step}" value="${range.start}" aria-label="Your number" data-unit="${unit}" data-scale-range></div>
    ${sets.map((rows) => `<dl class="sc-rows" data-scale-rows>${rows.map((r) => `<div class="sc-row" data-tone="${r.tone}" data-row="${r.id}" data-from="${r.from}" data-say="what ${r.id} means"><dt class="sc-when">From ${r.from}</dt><dd class="sc-do">what ${r.id} means</dd></div>`).join('')}</dl>`).join('')}</div>${answer}</div>`;
const sugar = scale('ss', 'mg/dL', SUGAR_RANGE, [SUGAR_ROWS], `<span class="ss-bar"></span><span class="ss-knob" data-scale-grip></span><span data-scale-number>${SUGAR_RANGE.start}</span>`);
const blood = scale('bs', 'g/dL', BLOOD_RANGE, [BLOOD_ROWS, BLOOD_ROWS_PREGNANT], `<span class="bs-tag" data-scale-grip><b><span data-scale-number>${BLOOD_RANGE.start}</span></b></span>`,
  '<label class="va-switch-row bs-choice"><span class="va-switch-text"><b>Pregnant</b></span><input class="va-switch" type="checkbox" role="switch" data-scale-choice></label>',
  // what stands under it, as BloodScale.astro writes it
  `<div class="bs-answer ls-words"><div class="bs-says">${['normal', 'little', 'low', 'veryLow', 'fine'].map((id) => `<p id="a-${id}" data-for="${id}"><b data-scale-number>${BLOOD_RANGE.start}</b> is what it is.</p>`).join('')}</div>
    <div class="bs-next"><div id="b-book" data-for="little low veryLow"><a class="va-btn" href="/book">Book</a><a class="bs-call" id="b-call" data-for="veryLow" href="tel:1">Call</a></div><div id="b-other" data-for="normal fine"><a class="bs-other" href="#other">When it is not iron</a></div></div></div>`);

let page: HTMLElement;
const of = (cls: string) => {
  const box = page.querySelector<HTMLElement>(`.${cls}`)!, $ = <T extends HTMLElement = HTMLElement>(s: string): T => box.querySelector<T>(s)!;
  return {
    box, range: $<HTMLInputElement>('[data-scale-range]'), grip: $('[data-scale-grip]'), lane: $('[data-scale-lane]'), choice: box.querySelector<HTMLInputElement>('[data-scale-choice]'),
    row: (id: string) => [...box.querySelectorAll<HTMLElement>(`[data-row="${id}"]`)].find((r) => shown(r))!,
    now: () => ({ n: $('[data-scale-number]').textContent, row: box.dataset.now, raised: [...box.querySelectorAll<HTMLElement>('.is-now')].filter((r) => shown(r)).map((r) => r.dataset.row).join(), spoken: $('[data-scale-range]').getAttribute('aria-valuetext') }),
  };
};
const fresh = async (): Promise<void> => {
  page?.remove();
  page = show(`<main style="max-width:640px;padding:80px 20px 400px">${sugar}${blood}</main>`);
  await start('library/Scale');
  await paint();
};
const press = async (el: Element): Promise<void> => { el.scrollIntoView({ block: 'center', behavior: 'instant' }); await paint(); await mouse.click(middle(el)); };

beforeAll(async () => { dress(scaleCss, sugarCss, bloodCss, toggleCss); root.dataset.js = 'on'; await device(); });
beforeEach(async () => { await device(); await size(LAPTOP); await fresh(); });
afterAll(() => page.remove());

describe('a number and its height', () => {
  const r: Ruler = { at: [50, 70, 91, 250, 301, 350], y: [500, 400, 300, 150, 80, 0] };
  test('a number belongs to the row that begins at it', () => {
    expect([50, 69, 70, 90, 91, 249, 250, 300, 301, 350].map((n) => rowOf(r, n))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  test('each border stands at its row\u2019s foot, and what lies between is shared out evenly', () => {
    expect([50, 60, 70, 250, 350].map((n) => heightOf(r, n))).toEqual([500, 450, 400, 150, 0]);
    expect([10, 900].map((n) => heightOf(r, n))).toEqual([500, 0]);
  });
  test('a height gives back its number, in whole steps, and stops at the two ends', () => {
    for (const n of [50, 55, 70, 90, 91, 170, 249, 250, 300, 301, 349, 350]) expect(numberAt(r, heightOf(r, n), 1)).toBe(n);
    expect([numberAt(r, 9999, 1), numberAt(r, -50, 1)]).toEqual([50, 350]);
    const hb: Ruler = { at: [6, 8, 11, 12, 15], y: [280, 210, 140, 70, 0] };
    for (const n of [6, 7.9, 8, 10.9, 11, 11.9, 12, 14.7]) expect(numberAt(hb, heightOf(hb, n), 0.1)).toBe(n);
  });
});

describe('the scale', () => {
  test('every answer is on the page; the one of the number it stands at is raised', () => {
    const s = of('ss');
    for (const r of SUGAR_ROWS) expect(shown(s.row(r.id))).toBe(true);
    expect(s.now()).toEqual({ n: '140', row: 'ok', raised: 'ok', spoken: '140 mg/dL: what ok means' });
  });
  test('the arrow keys move it one step, and it says the number with its answer', async () => {
    const s = of('ss');
    s.range.value = '89';
    s.range.dispatchEvent(new Event('input'));
    s.range.focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(s.now()).toEqual({ n: '90', row: 'near', raised: 'near', spoken: '90 mg/dL: what near means' });
    await userEvent.keyboard('{ArrowUp}');
    expect(s.now()).toMatchObject({ n: '91', raised: 'ok' });
    await userEvent.keyboard('{Home}');
    expect(s.now()).toMatchObject({ n: '50', raised: 'low' });
    await userEvent.keyboard('{End}');
    expect(s.now()).toMatchObject({ n: '350', raised: 'over' });
  });
  test('a press on an answer goes there', async () => {
    const s = of('ss');
    await press(s.row('high'));
    await vi.waitFor(() => expect(s.now()).toMatchObject({ row: 'high', raised: 'high' }));
    expect(Number(s.range.value)).toBeGreaterThanOrEqual(250);
    expect(Number(s.range.value)).toBeLessThanOrEqual(300);
  });
  test('it is dragged by the thing that rides on it, and stops at its two ends', async () => {
    const s = of('ss');
    s.grip.scrollIntoView({ block: 'center', behavior: 'instant' });
    await paint();
    const [x, y] = middle(s.grip), low = middle(s.row('low'));
    await finger.down([x, y]);
    expect(s.box.hasAttribute('data-held')).toBe(true);
    const drag = async (to: number): Promise<void> => { await finger.move([x, to]); await paint(); };
    await drag(low[1]);
    expect(s.now()).toMatchObject({ raised: 'low' });
    await drag(low[1] + 300);
    expect(s.now()).toMatchObject({ n: '50' });
    await drag(y - 320);
    expect(s.now()).toMatchObject({ n: '350', raised: 'over' });
    await finger.up();
    await paint();
    expect(s.box.hasAttribute('data-held')).toBe(false);
    // the number stays where it was let go
    expect(s.now().n).toBe('350');
  });
  test('\u201cPregnant\u201d brings the other limits, for the same number', async () => {
    const s = of('bs');
    expect(s.now()).toEqual({ n: '11.4', row: 'little', raised: 'little', spoken: '11.4 g/dL: what little means' });
    await press(s.choice!);
    await paint();
    expect(s.now()).toEqual({ n: '11.4', row: 'fine', raised: 'fine', spoken: '11.4 g/dL: what fine means' });
    expect(s.row('normal')).toBeUndefined();
    await press(s.choice!);
    expect(s.now()).toMatchObject({ n: '11.4', row: 'little' });
  });
  test('on a phone, and when the page changes its width, the number stays in its own row', async () => {
    const s = of('ss');
    await size(PHONE);
    await paint(4);
    const y = s.lane.getBoundingClientRect().top + parseFloat(s.lane.style.getPropertyValue('--y')), r = s.row('ok').getBoundingClientRect();
    expect(y).toBeGreaterThan(r.top);
    expect(y).toBeLessThan(r.bottom);
    expect(s.now().n).toBe('140');
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE[0]);
  });
});

describe('a number that a link brings', () => {
  const there = window.location.href;
  const open = async (query: string): Promise<void> => { window.history.replaceState(null, '', query); await fresh(); };
  afterEach(() => window.history.replaceState(null, '', there));
  test('is where the scale stands, and its answer with it', async () => {
    await open('?number=10');
    expect(of('bs').now()).toMatchObject({ n: '10.0', row: 'low', raised: 'low' });
    // the other scale has no such number and stays as it is
    expect(of('ss').now()).toMatchObject({ n: '140', row: 'ok' });
  });
  test.each(['?number=4', '?number=99999', '?number=', '?number=ten', '?other=10'])('%s changes nothing', async (query) => {
    await open(query);
    expect([of('bs').now().n, of('ss').now().n]).toEqual(['11.4', '140']);
  });
});

describe('the answer under the tube', () => {
  /** which of the answers can be seen */
  const seen = () => [...page.querySelectorAll<HTMLElement>('.bs-says [data-for], .bs-next > [data-for], .bs-call')].filter((x) => shown(x)).map((x) => x.id);
  const set = async (n: string) => { const s = of('bs'); s.range.value = n; s.range.dispatchEvent(new Event('input')); await paint(); };
  test('is the one of the number: its line, and booking, a call or the other part of the article', async () => {
    for (const [n, want] of [['13', ['a-normal', 'b-other']], ['11.4', ['a-little', 'b-book']], ['9', ['a-low', 'b-book']], ['7', ['a-veryLow', 'b-book', 'b-call']]] as const) { await set(n); expect(seen(), n).toEqual(want); }
    await press(of('bs').choice!);
    await set('11.4');
    expect(seen()).toEqual(['a-fine', 'b-other']);
    expect(page.querySelector('#a-fine [data-scale-number]')!.textContent).toBe('11.4');
  });
  test('changing the number moves nothing below it', async () => {
    const low = () => page.querySelector('.bs-answer')!.getBoundingClientRect().height;
    await set('13');
    const h = low();
    await set('7');
    expect(low()).toBe(h);
  });
  test('without scripts it is not there: the rows say it all', async () => {
    delete root.dataset.js;
    await paint();
    expect(shown(page.querySelector('.bs-answer')!)).toBe(false);
    root.dataset.js = 'on';
  });
});

describe('when it is first reached', () => {
  const reach = (s: ReturnType<typeof of>): boolean => s.box.dispatchEvent(new CustomEvent('site:enter'));
  test('it runs up to its number once', async () => {
    const s = of('ss');
    tab('shown');
    stopClock();
    reach(s);
    expect(s.now().n).toBe('50');
    await pass(400);
    const on = Number(s.now().n);
    expect(on).toBeGreaterThan(50);
    expect(on).toBeLessThanOrEqual(140);
    await pass(1200);
    expect(s.now()).toMatchObject({ n: '140', raised: 'ok' });
    reach(s);
    expect(s.now().n).toBe('140');
  });
  test('not when the reader was there first, and not with less motion', async () => {
    const s = of('ss');
    s.range.value = '66';
    s.range.dispatchEvent(new Event('input'));
    reach(s);
    expect(s.now()).toMatchObject({ n: '66', raised: 'low' });
    await device({ reduce: true });
    await fresh();
    const calm = of('ss');
    reach(calm);
    expect(calm.now().n).toBe('140');
    await press(calm.row('low'));
    await paint();
    expect(calm.now().raised).toBe('low');
  });
});

test('without scripts nothing offers to move: the rows are the chart', async () => {
  delete root.dataset.js;
  await paint();
  for (const cls of ['ss', 'bs']) {
    const s = of(cls);
    expect([shown(s.grip), shown(s.range)]).toEqual([false, false]);
    expect(shown(s.box.querySelector('.sc-row')!)).toBe(true);
  }
  root.dataset.js = 'on';
});
