/* "What does your number mean?": a tap on a range answers with its printed row. Every range of every test, what is urgent, that
   there is nothing to type and nothing leaves the page. The ranges asked for here are written out by hand from the doctors'
   sources, not read from the code. */
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import file from '../../../src/components/condition/NumberChart.astro?raw';
import danger from '../../../src/styles/danger.css?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupNumberChart } from '../../../src/components/condition/number-chart.ts';
import { BP_PREGNANCY } from '../../../src/data/women-bands.ts';
import { numberChart } from './condition.ts';
import { $, $$, clean, LAPTOP, lessMotion, looked, PHONE, put, shown, size, stylesOf, text, traces, words } from './helpers.ts';
import { callHref } from '../../../src/lib/switches.ts';
import { siteAt, type SiteState } from './site.ts';

const css = `${tokens} ${danger} ${stylesOf(file)}`;
const GENERAL = 'condition:general';
const out = (): string => words($('[data-nc-out]')).replace(/\u2060/g, '');
/** the large sentence alone */
const line = (): string => text($('[data-nc-out] .nc-line b'));
const raised = (): string[] => $$('.nc-row[data-on]').map((r) => r.dataset.band!);
/** the one button the answer offers: "Book a visit", "Call" with the doctor’s name, or none */
const act = (): string => { const a = $$('[data-nc-out] .nc-act')[0]; return a ? text(a) : ''; };
/** "Call 112" inside the answer */
const callButton = (): HTMLElement | null => $$('[data-nc-out] a[href="tel:112"]')[0] ?? null;
/** the ranges a reader sees on the scale, top to bottom, and the one that is chosen */
const scale = (): string[] => $$('.nc-seg').filter(shown).map((l) => words($$('[data-col]', l).find(shown)!));
const picked = (): string => $<HTMLInputElement>('.nc-seg input:checked').value;
/** what the instrument shows */
const meter = (): string => $$('[data-nc-figure]').map(text).join('/');

function chart(site: SiteState, kind: 'sugar' | 'bp', pregnant = false): HTMLElement {
  const root = put(pregnant ? numberChart(site, 'bp', 'condition:women', 'pregnancyNumbers', BP_PREGNANCY) : numberChart(site, kind, GENERAL, kind === 'sugar' ? 'sugar' : 'heart'), css);
  setupNumberChart(root);
  return root;
}
const choose = (value: string): Promise<void> => userEvent.click($(`[data-nc-tests] input[value="${value}"]`), { force: true });
/** taps a range as it is printed on the scale */
const tap = (range: string): Promise<void> => userEvent.click($$('.nc-seg').find((l) => shown(l) && words($$('[data-col]', l).find(shown)!) === range)!);

/** presses the line over the table */
const openAll = async (): Promise<void> => { await userEvent.click($('.nc-all > summary')); await looked(); };

beforeEach(async () => { await size(LAPTOP); });
afterEach(async () => { document.documentElement.dataset.js = 'on'; clean(); await lessMotion(false); });

test.each(['sugar', 'bp'] as const)('%s: there is nothing to type, and nothing to press but the choices', async (kind) => {
  const root = chart(await siteAt('/internal-medicine'), kind);
  expect([...root.querySelectorAll<HTMLInputElement>('input, textarea, select, [contenteditable]')].map((x) => x.type).filter((x) => x !== 'radio')).toEqual([]);
  expect(root.querySelector('.nc-form button')).toBeNull();
});

describe('sugar', () => {
  /* [test, each range with its row and the reading the instrument shows for it] */
  test.each([
    ['fasting', [['under 70', 'Low'], ['70 to 99', 'In range'], ['100 to 125', 'Borderline'], ['126 to 249', 'Diabetes range'], ['250 or more', 'Very high']]],
    ['after', [['under 70', 'Low'], ['70 to 139', 'In range'], ['140 to 199', 'Borderline'], ['200 to 299', 'Diabetes range'], ['300 or more', 'Very high']]],
    ['hba1c', [['under 5.7%', 'In range'], ['5.7 to 6.4%', 'Borderline'], ['6.5% or more', 'Diabetes range']]],
  ] as Array<[string, Array<[string, string]>]>)('%s: each range answers with its own row', async (kind, ranges) => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose(kind);
    expect(scale()).toEqual(ranges.map(([range]) => range));
    for (const [range, row] of ranges) {
      await tap(range);
      expect(line().startsWith(row), `${range}: ${line()}`).toBe(true);
      expect($$('.nc-row[data-on] .nc-name b').map(text), range).toEqual([row]);
      expect(text($('[data-nc-bead]')), 'the marker beside the chart shows what the instrument shows').toBe(meter());
      const n = Number(meter()), [a, b] = range.match(/[\d.]+/g)!.map(Number);
      expect(/under/.test(range) ? n < a! : n >= a! && (b === undefined || n <= b), `${range}: the instrument shows ${n}`).toBe(true);
    }
  });

  test('it opens on fasting and the usual range, already answered; the chart is untouched until the first tap', async () => {
    const root = chart(await siteAt('/internal-medicine'), 'sugar');
    expect($<HTMLInputElement>('[data-nc-tests] input:checked').value).toBe('fasting');
    expect(picked()).toBe('inRange');
    expect(out()).toBe('In range Test again in a year.');
    expect(meter()).toBe('96');
    expect(raised()).toEqual([]);
    expect(root.dataset.band).toBeUndefined();
    await tap('126 to 249');
    expect(root.dataset.band).toBe('diabetes');
    expect(out()).toBe('Diabetes range Come this week. Bring the report. The test is repeated before it is called diabetes. Book a visit');
  });

  test('another test keeps the row and brings its own ranges, unit and reading', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await tap('126 to 249');
    expect(text($('[data-nc-unit]'))).toBe('mg/dL');
    await choose('after');
    expect([picked(), meter(), line()]).toEqual(['diabetes', '236', 'Diabetes range Come this week.']);
    await choose('hba1c');
    expect([picked(), meter(), text($('[data-nc-unit]'))]).toEqual(['diabetes', '7.8', '%']);
  });

  test('HbA1c has no "low" and no "very high": the nearest row takes over', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await tap('under 70');
    await choose('hba1c');
    expect([picked(), ...raised()]).toEqual(['inRange', 'inRange']);
    await choose('fasting');
    await tap('250 or more');
    await choose('hba1c');
    expect([picked(), ...raised()]).toEqual(['diabetes', 'diabetes']);
    expect(callButton()).toBeNull();
  });

  test('one way to act, only where the row asks for one', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    for (const [range, says] of [['under 70', ''], ['70 to 99', ''], ['100 to 125', 'Book a visit'], ['126 to 249', 'Book a visit'], ['250 or more', 'Call Dr. Sanjay']] as const) { await tap(range); expect(act(), range).toBe(says); }
  });

  test('low: three numbered steps, and the number to call on a line of its own', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    expect(callButton()).toBeNull();
    await tap('under 70');
    expect(line()).toBe('Low If this is now, take sugar.');
    expect($$('[data-nc-out] details'), 'the steps are open in the answer').toEqual([]);
    expect($$('[data-nc-out] .nc-steps li').map(text)).toEqual(['3 teaspoons of glucose powder, or 6 of sugar, in water.', 'Check again in 15 minutes. Still low: once more, and call 112.', 'Better: eat something.']);
    expect(out()).toMatch(/Too drowsy to swallow\? Nothing by mouth\. Call 112$/);
    expect(shown(callButton()!)).toBe(true);
    await expect.element(page.elementLocator(callButton()!)).toHaveAttribute('href', 'tel:112');
    await tap('70 to 99');
    expect(callButton()).toBeNull();
  });

  test('very high: when to call at once, and to come today', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('after');
    await tap('300 or more');
    expect(line()).toBe('Very high Come today.');
    expect(out()).toMatch(/Vomiting, drowsiness or fast breathing\? Call 112 If we are closed, go to a hospital\. Call Dr\. Sanjay$/);
    expect(shown(callButton()!)).toBe(true);
  });

  test.each(['/internal-medicine', '/hinglish/internal-medicine', '/hi/internal-medicine'])('%s: low and very high name the number to call', async (path) => {
    chart(await siteAt(path), 'sugar');
    for (const [band, urgent] of [['low', true], ['inRange', false], ['borderline', false], ['diabetes', false], ['veryHigh', true]] as const) {
      await userEvent.click($(`.nc-seg input[value="${band}"]`), { force: true });
      expect(raised()).toEqual([band]);
      expect(out().includes('112'), band).toBe(urgent);
      expect(callButton() !== null, band).toBe(urgent);
    }
  });
});

describe('BP', () => {
  const ROWS = ['Low', 'In range', 'A little high', 'High', 'Very high'];
  test.each([
    ['home', ['Upper under 90', 'Upper 90 to 119 and lower under 80', 'Upper 120 to 134 or lower 80 to 84', 'Upper 135 to 179 or lower 85 to 109', 'Upper 180 or more or lower 110 or more']],
    ['clinic', ['Upper under 90', 'Upper 90 to 119 and lower under 80', 'Upper 120 to 139 or lower 80 to 89', 'Upper 140 to 179 or lower 90 to 109', 'Upper 180 or more or lower 110 or more']],
  ])('at %s: each range answers with its own row, and at home the line is lower', async (place, ranges) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await choose(place);
    expect(scale()).toEqual(ranges);
    for (const [i, range] of ranges.entries()) {
      await tap(range);
      expect(line().startsWith(ROWS[i]!), `${range}: ${line()}`).toBe(true);
      expect($$('.nc-row[data-on] .nc-name b').map(text)).toEqual([ROWS[i]]);
      expect(meter()).toMatch(/^\d{2,3}\/\d{2,3}$/);
    }
  });

  test('it opens on "At home", the lower line, and says which row counts when two fit', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect($<HTMLInputElement>('[data-nc-tests] input:checked').value).toBe('home');
    expect(text($('.nc-two'))).toBe('Two rows fit? Take the one for higher BP.');
    expect(meter()).toBe('118/76');
    expect(line()).toBe('In range Measure again in a year.');
  });

  test('one way to act: book for "high", call for "low"; "very high" has its own number to call', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    for (const [band, says] of [['low', 'Call Dr. Sanjay'], ['inRange', ''], ['high', 'Book a visit'], ['veryHigh', '']] as const) { await userEvent.click($(`.nc-seg input[value="${band}"]`), { force: true }); expect(act(), band).toBe(says); }
  });

  test('very high names what cannot wait and the number to call', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await tap('Upper 180 or more or lower 110 or more');
    expect(out()).toMatch(/^Very high Sit quietly for five minutes, then measure again\. Chest pain, breathlessness.*\? Call 112 Still this high: come today/);
    expect(callButton()).not.toBeNull();
  });

  test('low, when dizzy: lie down and call us', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await tap('Upper under 90');
    expect(out()).toMatch(/^Low Dizzy or faint\? Lie down and call us now\. If we are closed, go to a hospital\..* Call Dr\. Sanjay$/);
  });

  test('in pregnancy the limits are lower, wherever it was measured: 160 or 110 is hospital now', async () => {
    chart(await siteAt('/womens-health'), 'bp', true);
    expect($$('[data-nc-tests]')).toEqual([]);
    expect(scale()).toEqual(['Upper under 140 and lower under 90', 'Upper 140 to 159 or lower 90 to 109', 'Upper 160 or more or lower 110 or more']);
    expect(out()).toMatch(/^Usual /);
    await tap('Upper 140 to 159 or lower 90 to 109');
    expect(out()).toMatch(/^High in pregnancy Call us the same day.* Call Dr\. Parul$/);
    expect($('[data-nc-out] .nc-act').getAttribute('href'), 'her number, not his').toBe(callHref(await siteAt('/womens-health'), 'gynaecologist'));
    expect(callButton()).toBeNull();
    await tap('Upper 160 or more or lower 110 or more');
    expect(out()).toMatch(/^Very high Go to hospital now\. Even if you feel well\. Call 112$/);
    expect(callButton()).not.toBeNull();
  });
});

describe('the table under it', () => {
  test('one line, closed; a press opens it, and the chosen row is raised there', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    expect($$('.nc-row').filter(shown)).toEqual([]);
    expect(text($('.nc-all > summary'))).toBe('See all ranges');
    expect($('.nc-all > summary').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await tap('250 or more');
    await openAll();
    expect($$('.nc-row').filter(shown)).toHaveLength(5);
    expect(raised()).toEqual(['veryHigh']);
    expect(parseFloat($('[data-nc-face]').style.getPropertyValue('--h'))).toBeCloseTo($<HTMLElement>('.nc-row[data-on]').offsetHeight, 0);
  });

  test('the steps for low sugar are printed, once at a time: beside the notes, in the answer or in the open table', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    const seen = (): number => $$('.nc-steps').filter(shown).length;
    expect(words($('.nc-low'))).toMatch(/^Under 70 right now\? Take sugar\. 3 teaspoons of glucose powder.*Nothing by mouth\. Call 112$/);
    expect(seen()).toBe(1);
    await openAll();
    expect(shown($('.nc-low'))).toBe(false);
    expect(seen()).toBe(1);
    await openAll();
    expect(shown($('.nc-low'))).toBe(true);
    await tap('under 70');
    expect(shown($('.nc-low'))).toBe(false);
    expect(seen()).toBe(1);
  });

  test.each(['', '/hinglish', '/hi'])('%s: the answer gives the whole of every row, its call and "if we are closed" too', async (l) => {
    for (const [path, kind, pregnant] of [['/internal-medicine', 'sugar', false], ['/internal-medicine', 'bp', false], ['/womens-health', 'bp', true]] as const) {
      const root = chart(await siteAt(l + path), kind, pregnant);
      for (const r of $$('.nc-row', root)) {
        await userEvent.click($(`.nc-seg input[value="${r.dataset.band}"]`, root), { force: true });
        const said = text($('[data-nc-out]', root));
        for (const part of $$('.nc-name b, .nc-soon, .nc-steps li, .nc-urgent, .nc-more', r)) expect(said, `${l}${path} ${kind} ${r.dataset.band}`).toContain(text(part));
      }
      root.remove();
    }
  });

  test('without scripts it stands open and the tool is away', async () => {
    put(numberChart(await siteAt('/internal-medicine'), 'sugar', GENERAL, 'sugar'), css);
    document.documentElement.dataset.js = 'off';
    expect($$('.nc-row').filter(shown)).toHaveLength(5);
    expect([shown($('.nc-all > summary')), shown($('.nc-form')), shown($('.nc-low'))]).toEqual([false, false, false]);
  });
});

describe('the scale', () => {
  test('a choice is not kept, sent or put into the address', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    expect(await traces(async () => {
      await choose('after');
      await tap('300 or more');
      await userEvent.keyboard('{Enter}');
    })).toEqual([]);
    expect($<HTMLFormElement>('[data-nc-form]').autocomplete).toBe('off');
  });

  test('the arrow keys walk along it', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await tap('100 to 125');
    await userEvent.keyboard('{ArrowDown}');
    expect(raised()).toEqual(['diabetes']);
    expect(document.activeElement).toBe($('.nc-seg input:checked'));
  });

  test('on a small phone the answer comes into view', async () => {
    await size([390, 420]);
    chart(await siteAt('/internal-medicine'), 'bp');
    await lessMotion(true);
    document.documentElement.dataset.motion = 'reduce';
    await tap('Upper 180 or more or lower 110 or more');
    expect(raised()).toEqual(['veryHigh']);
    await expect.poll(() => { const r = $('[data-nc-out] .nc-line').getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }).toBe(true);
    delete document.documentElement.dataset.motion;
  });

  test('the first sentence is the largest line, and a new choice replaces the answer', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await tap('126 to 249');
    const px = (el: Element): number => parseFloat(getComputedStyle(el).fontSize);
    expect(px($('[data-nc-out] .nc-line b'))).toBeGreaterThan(px($('[data-nc-out]')) * 1.2);
    await tap('100 to 125');
    expect($$('[data-nc-out] .nc-line')).toHaveLength(1);
    expect($$('[data-nc-out] .nc-more').map(text)).toEqual(['Food and walking matter most now.']);
  });

  test('every range is large enough for a thumb, and the chosen one is marked by more than its colour', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    for (const l of $$('.nc-seg').filter(shown)) expect(l.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await tap('100 to 125');
    const [on, off] = [$('.nc-seg:has(input:checked)'), $('.nc-seg:not(:has(input:checked))')].map((l) => getComputedStyle(l).fontWeight);
    expect(Number(on)).toBeGreaterThan(Number(off));
  });

  test('the raised face and the bead stand on the chosen row, also after the page changes its width', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await tap('250 or more');
    await openAll();
    const inside = (): void => {
      const row = $('.nc-row[data-on]').getBoundingClientRect(), paper = $('[data-nc-paper]').getBoundingClientRect().top;
      expect(parseFloat($('[data-nc-face]').style.getPropertyValue('--y'))).toBeCloseTo(row.top - paper, 0);
      const bead = parseFloat($('[data-nc-bead]').style.getPropertyValue('--by')) + paper;
      expect(bead).toBeGreaterThan(row.top);
      expect(bead).toBeLessThan(row.bottom);
    };
    inside();
    await size(PHONE);
    await looked();
    inside();
  });

  test('a choice the browser kept is answered when the page comes back', async () => {
    const root = put(numberChart(await siteAt('/internal-medicine'), 'sugar', GENERAL, 'sugar'), css);
    $<HTMLInputElement>('[data-nc-tests] input[value="hba1c"]').checked = true;
    $<HTMLInputElement>('.nc-seg input[value="borderline"]').checked = true;
    setupNumberChart(root);
    expect([raised(), text($('[data-nc-unit]')), meter()]).toEqual([['borderline'], '%', '6.1']);
  });

  test('a chart without its readings stays a printed chart', async () => {
    const root = put(numberChart(await siteAt('/internal-medicine'), 'sugar', GENERAL, 'sugar'), css);
    delete root.dataset.shows;
    setupNumberChart(root);
    await tap('250 or more');
    expect(raised()).toEqual([]);
  });
});
