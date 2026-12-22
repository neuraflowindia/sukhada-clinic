/* "What does your number mean?": every edge of every row, numbers that cannot be right, what is urgent, and that nothing
   typed leaves the box. The limits asked for here are written out by hand from the doctors' sources, not read from the code. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import file from '../../../src/components/condition/NumberChart.astro?raw';
import danger from '../../../src/styles/danger.css?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupNumberChart } from '../../../src/components/condition/number-chart.ts';
import { BP_PREGNANCY } from '../../../src/data/women-bands.ts';
import { numberChart } from './condition.ts';
import { $, $$, clean, LAPTOP, lessMotion, looked, PHONE, put, shown, size, stylesOf, text, traces } from './helpers.ts';
import { siteAt, type SiteState } from './site.ts';

const css = `${tokens} ${danger} ${stylesOf(file)}`;
const GENERAL = 'condition:general';
const out = (): string => text($('[data-nc-out]'));
const input = (name: string): HTMLInputElement => $(`[data-nc-in="${name}"]`);
const raised = (): string[] => $$('.nc-row[data-on]').map((r) => r.dataset.band!);
const callButton = (): HTMLElement => $('[data-nc-call]');

function chart(site: SiteState, kind: 'sugar' | 'bp', pregnant = false): HTMLElement {
  const root = put(pregnant ? numberChart(site, 'bp', 'condition:women', 'pregnancyNumbers', BP_PREGNANCY) : numberChart(site, kind, GENERAL, kind === 'sugar' ? 'sugar' : 'heart'), css);
  setupNumberChart(root);
  return root;
}
/** types as a person does, and waits until the page answers */
async function type(name: string, value: string): Promise<void> {
  await userEvent.clear(input(name));
  await userEvent.type(input(name), value);
  vi.advanceTimersByTime(250);
}
const choose = (value: string): Promise<void> => userEvent.click($(`[data-nc-heads] input[value="${value}"]`), { force: true });

beforeEach(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); await size(LAPTOP); });
afterEach(async () => { clean(); await lessMotion(false); });

describe('sugar', () => {
  /* [test, the lowest and the highest number of each row] */
  test.each([
    ['fasting', 'Fasting', [['20', '69', 'Low'], ['70', '99', 'In range'], ['100', '125', 'Borderline'], ['126', '249', 'Diabetes range'], ['250', '900', 'Very high']]],
    ['after', '2 hours after food', [['20', '69', 'Low'], ['70', '139', 'In range'], ['140', '199', 'Borderline'], ['200', '299', 'Diabetes range'], ['300', '900', 'Very high']]],
    ['hba1c', 'HbA1c', [['3', '5.6', 'In range'], ['5.7', '6.4', 'Borderline'], ['6.5', '20', 'Diabetes range']]],
  ].flatMap(([kind, name, edges]) => (edges as string[][]).map(([from, to, row]) => ({ kind: kind as string, name, from: from!, to: to!, row: row! }))))('$kind: "$row" is from $from to $to', async ({ kind, name, from, to, row }) => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose(kind);
    for (const n of [from, to]) {
      await type('sugar', n);
      expect(out(), n).toContain(`${name} ${n}${kind === 'hba1c' ? '%' : ''}: ${row}.`);
      expect($$('.nc-row[data-on] .nc-name').map(text), n).toEqual([row]);
    }
  });

  test('which test it was is asked first; the number waits for the answer', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await type('sugar', '162');
    expect(out()).toBe('Which test is it?');
    expect(raised()).toEqual([]);
    await choose('fasting');
    expect(out()).toMatch(/^Fasting 162: Diabetes range\. One report is not the last word\. Come this week and bring it\.$/);
    await choose('after');
    expect(out()).toMatch(/^2 hours after food 162: Borderline\./);
  });

  test('the unit follows the test', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('hba1c');
    expect(text($('[data-nc-unit]'))).toBe('%');
    await choose('after');
    expect(text($('[data-nc-unit]'))).toBe('mg/dL');
  });

  test('low: glucose now, and the number to call, on a phone as a button of its own', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    expect(shown(callButton())).toBe(false);
    await type('sugar', '54');
    expect(out()).toMatch(/^Fasting 54: Low\. If this is now: 3 teaspoons of glucose powder.*nothing by mouth\. Call 112\.$/);
    expect(shown(callButton())).toBe(true);
    await expect.element(page.elementLocator(callButton())).toHaveAttribute('href', 'tel:112');
    await type('sugar', '90');
    expect(shown(callButton())).toBe(false);
  });

  test('very high: when to call at once, and to come today', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('after');
    await type('sugar', '412');
    expect(out()).toBe('2 hours after food 412: Very high. With vomiting, drowsiness or fast breathing: Call 112. Otherwise come today; if we are closed, go to a hospital.');
    expect(shown(callButton())).toBe(true);
  });

  test('a number that cannot be right is never judged: too high says so at once, too low when it is finished', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    await type('sugar', '901');
    expect(out()).toBe('Please check the number.');
    expect(input('sugar').getAttribute('aria-invalid')).toBe('true');
    expect(raised()).toEqual([]);
    await type('sugar', '19');
    expect(out()).toBe('');                       // may still become 190
    expect(input('sugar').hasAttribute('aria-invalid')).toBe(false);
    await userEvent.tab();
    expect(out()).toBe('Please check the number.');
    await choose('hba1c');
    await type('sugar', '20.1');
    expect(out()).toBe('Please check the number.');
    await type('sugar', '6.1.2');
    expect(out()).toBe('Please check the number.');
  });

  test.each([['१६२', '162'], ['१२६ ', '126'], ['162mg', '162']])('"%s" is read as %s', async (typed, n) => {
    chart(await siteAt('/hi/internal-medicine'), 'sugar');
    await choose('fasting');
    await type('sugar', typed);
    expect(out()).toContain(` ${n}: `);
    expect(raised()).toEqual(['diabetes']);
  });

  test('a comma is a decimal point', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('hba1c');
    await type('sugar', '6,1');
    expect(out()).toMatch(/^HbA1c 6\.1%: Borderline\./);
  });

  test('taken away again, the chart is as it was printed', async () => {
    const root = chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    await type('sugar', '162');
    expect(root.dataset.band).toBe('diabetes');
    await userEvent.clear(input('sugar'));
    vi.advanceTimersByTime(250);
    expect(out()).toBe('');
    expect(raised()).toEqual([]);
    expect(root.dataset.band).toBeUndefined();
    expect(text($('[data-nc-figure="sugar"]'))).toBe('');
  });

  test.each(['/internal-medicine', '/hinglish/internal-medicine', '/hi/internal-medicine'])('%s: low and very high name the number to call', async (path) => {
    chart(await siteAt(path), 'sugar');
    await choose('fasting');
    for (const [n, urgent] of [['50', true], ['85', false], ['110', false], ['180', false], ['400', true]] as const) {
      await type('sugar', n);
      expect(out().includes('112'), n).toBe(urgent);
      expect(callButton().hidden, n).toBe(!urgent);
    }
  });
});

describe('BP', () => {
  const reading = async (upper: string, lower: string): Promise<string> => { await type('upper', upper); await type('lower', lower); return out(); };

  /* each edge of each row, and the worse of the two numbers decides */
  test.each([
    ['89', '60', 'Low'], ['90', '60', 'In range'], ['119', '79', 'In range'], ['120', '79', 'A little high'], ['119', '80', 'A little high'], ['139', '89', 'A little high'],
    ['140', '80', 'High'], ['130', '90', 'High'], ['179', '109', 'High'], ['180', '90', 'Very high'], ['150', '110', 'Very high'], ['280', '180', 'Very high'],
  ] as Array<[string, string, string]>)('%s/%s is "%s"', async (upper, lower, row) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading(upper, lower)).toContain(`${upper}/${lower}: ${row}.`);
  });

  test('one number alone is not judged', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await type('upper', '190');
    expect(out()).toBe('');
    await userEvent.tab();                        // on to the second box: not finished
    expect(document.activeElement).toBe(input('lower'));
    expect(out()).toBe('');
  });

  test.each([['281', '90'], ['120', '181']])('%s/%s cannot be right', async (upper, lower) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading(upper, lower)).toBe('Please check the number.');
    expect(raised()).toEqual([]);
  });

  test.each([['80', '120'], ['120', '120'], ['49', '30'], ['120', '24']])('%s/%s is asked again once it is finished', async (upper, lower) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading(upper, lower)).toBe('');
    await userEvent.tab();
    expect(out()).toBe('Please check the number.');
    expect(callButton().hidden).toBe(true);
  });

  test('very high names what cannot wait and the number to call', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading('192', '104')).toMatch(/^192\/104: Very high\. With chest pain, breathlessness.*Call 112\. Otherwise sit quietly/);
    expect(callButton().hidden).toBe(false);
  });

  test('low, when dizzy: lie down and call us', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading('84', '55')).toMatch(/^84\/55: Low\. Dizzy or faint: lie down and call us now; if we are closed, go to a hospital\./);
  });

  test('in pregnancy the limits are lower: 160 or 110 is hospital now', async () => {
    chart(await siteAt('/womens-health'), 'bp', true);
    expect(await reading('139', '89')).toMatch(/^139\/89: Usual\./);
    expect(await reading('140', '80')).toMatch(/^140\/80: High in pregnancy\. Call us the same day/);
    expect(await reading('138', '90')).toMatch(/High in pregnancy/);
    expect(await reading('159', '109')).toMatch(/High in pregnancy/);
    expect(callButton().hidden).toBe(true);
    for (const [u, l] of [['160', '90'], ['150', '110']]) expect(await reading(u!, l!)).toMatch(/Very high\. Go to hospital now, even if you feel well\. Call 112\.$/);
    expect(callButton().hidden).toBe(false);
    expect(await reading('85', '55')).toMatch(/^85\/55: Usual\./);      // pregnancy has no "low" row
  });
});

describe('the box', () => {
  test('nothing typed is kept, sent or put into the address', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    expect(await traces(async () => {
      await choose('fasting');
      await type('sugar', '412');
      await userEvent.keyboard('{Enter}');
      vi.advanceTimersByTime(500);
    })).toEqual([]);
    expect($<HTMLFormElement>('[data-nc-form]').autocomplete).toBe('off');
  });

  test('typing in a hurry: only the last number is answered', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    const said: string[] = [];
    new MutationObserver(() => said.push(out())).observe($('[data-nc-out]'), { childList: true });
    await userEvent.type(input('sugar'), '126');
    expect(out()).toBe('');
    vi.advanceTimersByTime(250);
    await looked();
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^Fasting 126: Diabetes range/);
  });

  test('Enter goes to the second number, then ends; the row comes into view on a phone', async () => {
    await size([390, 420]);
    chart(await siteAt('/internal-medicine'), 'bp');
    await lessMotion(true);
    document.documentElement.dataset.motion = 'reduce';
    await userEvent.type(input('upper'), '182{Enter}');
    expect(document.activeElement).toBe(input('lower'));
    await userEvent.type(input('lower'), '95{Enter}');
    expect(document.activeElement).not.toBe(input('lower'));
    vi.advanceTimersByTime(200);
    const row = $('.nc-row[data-on]');
    expect(row.dataset.band).toBe('veryHigh');
    await vi.waitFor(() => { const r = row.getBoundingClientRect(); expect(r.top).toBeLessThan(window.innerHeight); expect(r.bottom).toBeGreaterThan(0); });
    delete document.documentElement.dataset.motion;
  });

  test('the raised face and the bead stand on the reader’s own row, also after the page changes its width', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    await type('sugar', '250');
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

  test('a number the browser kept is answered when the page comes back', async () => {
    const root = put(numberChart(await siteAt('/internal-medicine'), 'bp', GENERAL, 'heart'), css);
    input('upper').value = '150';
    input('lower').value = '95';
    setupNumberChart(root);
    expect(out()).toMatch(/^150\/95: High\./);
  });

  test('a chart without its words, or without a field, stays a printed chart', async () => {
    const root = put(numberChart(await siteAt('/internal-medicine'), 'sugar', GENERAL, 'sugar'), css);
    delete root.dataset.say;
    setupNumberChart(root);
    await choose('fasting');
    await type('sugar', '400');
    expect(out()).toBe('');
  });
});
