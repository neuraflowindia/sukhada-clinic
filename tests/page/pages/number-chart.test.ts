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
import { $, $$, clean, LAPTOP, lessMotion, looked, PHONE, put, shown, size, stylesOf, text, traces, words } from './helpers.ts';
import { siteAt, type SiteState } from './site.ts';

const css = `${tokens} ${danger} ${stylesOf(file)}`;
const GENERAL = 'condition:general';
const out = (): string => words($('[data-nc-out]')).replace(/\u2060/g, '');
/** the large sentence alone */
const line = (): string => { const b = $$('[data-nc-out] .nc-line b')[0]; return b ? text(b) : ''; };
const input = (name: string): HTMLInputElement => $(`[data-nc-in="${name}"]`);
const raised = (): string[] => $$('.nc-row[data-on]').map((r) => r.dataset.band!);
/** the one button the answer offers: "Book a visit", "Call the clinic" or none */
const act = (): string => { const a = $$('[data-nc-out] .nc-act')[0]; return a ? text(a) : ''; };
/** "Call 112" inside the answer */
const callButton = (): HTMLElement | null => $$('[data-nc-out] a[href="tel:112"]')[0] ?? null;

function chart(site: SiteState, kind: 'sugar' | 'bp', pregnant = false): HTMLElement {
  const root = put(pregnant ? numberChart(site, 'bp', 'condition:women', 'pregnancyNumbers', BP_PREGNANCY) : numberChart(site, kind, GENERAL, kind === 'sugar' ? 'sugar' : 'heart'), css);
  setupNumberChart(root);
  return root;
}
/** types as a person does, and waits until the page answers */
async function type(name: string, value: string): Promise<void> {
  await userEvent.clear(input(name));
  await userEvent.type(input(name), value);
  vi.advanceTimersByTime(950);                    // a low number waits longest: 32 may become 320
}
const choose = (value: string): Promise<void> => userEvent.click($(`[data-nc-tests] input[value="${value}"]`), { force: true });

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
      expect(line().startsWith(`${name} ${n}${kind === 'hba1c' ? '%' : ''}: ${row.toLowerCase()}. `), line()).toBe(true);
      expect($$('.nc-row[data-on] .nc-name b').map(text), n).toEqual([row]);
      expect(text($('[data-nc-bead]')), 'the marker on the scale shows the number').toBe(n);
    }
  });

  test('nothing is chosen for the reader: where the test makes a difference, the number waits for it', async () => {
    const root = chart(await siteAt('/internal-medicine'), 'sugar');
    expect($$<HTMLInputElement>('[data-nc-tests] input').filter((x) => x.checked)).toEqual([]);
    await type('sugar', '162');
    expect(out()).toBe('Which test is it?');
    expect(root.hasAttribute('data-ask'), 'the three tests ask to be chosen').toBe(true);
    expect(raised()).toEqual([]);
    await choose('fasting');
    expect(root.hasAttribute('data-ask')).toBe(false);
    expect(out()).toBe('Fasting 162: diabetes range. Come this week. Bring the report. We repeat the test before we call it diabetes. Book a visit');
    await choose('after');
    expect(out()).toMatch(/^2 hours after food 162: borderline\. Come within a month\./);
  });

  test.each([['69', 'low. If this is now, take sugar.', 'low'], ['21', 'low. If this is now, take sugar.', 'low'], ['300', 'very high. Come today.', 'veryHigh'], ['900', 'very high. Come today.', 'veryHigh']])(
    '%s says the same whichever test it was: the answer and the call are there before one is chosen', async (n, says, band) => {
      chart(await siteAt('/internal-medicine'), 'sugar');
      await type('sugar', n);
      expect(line()).toBe(`Blood sugar ${n}: ${says}`);
      expect(raised()).toEqual([band]);
      expect(shown(callButton()!)).toBe(true);
      await choose('fasting');
      expect(line()).toBe(`Fasting ${n}: ${says}`);
    });

  test('where the tests differ, or the number may be a HbA1c, it still asks; where no test can be right, it says so', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    for (const n of ['70', '299', '6.8', '20']) { await type('sugar', n); expect(out(), n).toBe('Which test is it?'); }
    await type('sugar', '901');
    expect(out()).toBe('Please check the number.');
  });

  test('a small number waits: on the way to 320 nobody is told to take sugar', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    const said: string[] = [];
    new MutationObserver(() => said.push(out())).observe($('[data-nc-out]'), { childList: true });
    await userEvent.type(input('sugar'), '32');
    vi.advanceTimersByTime(800);
    expect(out()).toBe('');
    await userEvent.type(input('sugar'), '0');
    vi.advanceTimersByTime(250);
    await looked();
    expect(line()).toBe('Blood sugar 320: very high. Come today.');
    expect(said).toHaveLength(1);
  });

  test('a blood sugar typed as HbA1c is asked about, not called impossible', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('hba1c');
    await type('sugar', '162');
    expect(out()).toBe('HbA1c is a % number, like 6.8. Was it another test?');
    expect(input('sugar').getAttribute('aria-invalid')).toBe('true');
    await choose('fasting');
    expect(line()).toBe('Fasting 162: diabetes range. Come this week.');
    expect(input('sugar').hasAttribute('aria-invalid')).toBe(false);
  });

  test('one way to act, only where the row asks for one', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    for (const [n, says] of [['54', ''], ['90', ''], ['110', 'Book a visit'], ['162', 'Book a visit'], ['320', 'Call the clinic']] as const) { await type('sugar', n); expect(act(), n).toBe(says); }
  });

  test('the unit follows the test', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('hba1c');
    expect(text($('[data-nc-unit]'))).toBe('%');
    await choose('after');
    expect(text($('[data-nc-unit]'))).toBe('mg/dL');
  });

  test('low: three numbered steps, and the number to call on a line of its own', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    expect(callButton()).toBeNull();
    await type('sugar', '54');
    expect(line()).toBe('Fasting 54: low. If this is now, take sugar.');
    expect($$('[data-nc-out] details'), 'the steps are open in the answer').toEqual([]);
    expect($$('[data-nc-out] .nc-steps li').map(text)).toEqual(['3 teaspoons of glucose powder, or 6 of sugar, in water.', 'Check again in 15 minutes. Still low: once more, and call 112.', 'Better: eat something.']);
    expect(out()).toMatch(/Too drowsy to swallow\? Nothing by mouth\. Call 112$/);
    expect(shown(callButton()!)).toBe(true);
    await expect.element(page.elementLocator(callButton()!)).toHaveAttribute('href', 'tel:112');
    await type('sugar', '90');
    expect(callButton()).toBeNull();
  });

  test('very high: when to call at once, and to come today', async () => {
    await size(PHONE);
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('after');
    await type('sugar', '412');
    expect(line()).toBe('2 hours after food 412: very high. Come today.');
    expect(out()).toMatch(/Vomiting, drowsiness or fast breathing\? Call 112 If we are closed, go to a hospital\. Call the clinic$/);
    expect(shown(callButton()!)).toBe(true);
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
    await type('sugar', '1000');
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
    expect(out()).toMatch(/^HbA1c 6\.1%: borderline\./);
  });

  test('before a number it shows an example, on the instrument too; taken away again, that is back and no row is raised', async () => {
    const root = chart(await siteAt('/internal-medicine'), 'sugar');
    const rest = (): void => {
      expect(root.hasAttribute('data-rest')).toBe(true);
      expect(text($('.nc-rest'))).toBe('For example, fasting 96: in range. Test again in a year.');
      expect(shown($('.nc-rest'))).toBe(true);
      expect(text($('[data-nc-figure="sugar"]'))).toBe('96');
      expect(out()).toBe('');
      expect(raised()).toEqual([]);
      expect(root.dataset.band).toBeUndefined();
    };
    rest();
    await choose('fasting');
    await type('sugar', '162');
    expect(root.dataset.band).toBe('diabetes');
    expect(root.hasAttribute('data-rest')).toBe(false);
    expect(shown($('.nc-rest'))).toBe(false);
    expect(text($('[data-nc-figure="sugar"]'))).toBe('162');
    await userEvent.clear(input('sugar'));
    vi.advanceTimersByTime(250);
    rest();
  });

  test.each(['/internal-medicine', '/hinglish/internal-medicine', '/hi/internal-medicine'])('%s: low and very high name the number to call', async (path) => {
    chart(await siteAt(path), 'sugar');
    await choose('fasting');
    for (const [n, urgent] of [['50', true], ['85', false], ['110', false], ['180', false], ['400', true]] as const) {
      await type('sugar', n);
      expect(out().includes('112'), n).toBe(urgent);
      expect(callButton() !== null, n).toBe(urgent);
    }
  });
});

describe('BP', () => {
  const reading = async (upper: string, lower: string): Promise<string> => { await type('upper', upper); await type('lower', lower); return out(); };

  /* each edge of each row at a clinic, and the worse of the two numbers decides */
  test.each([
    ['89', '60', 'Low'], ['90', '60', 'In range'], ['119', '79', 'In range'], ['120', '79', 'A little high'], ['119', '80', 'A little high'], ['139', '89', 'A little high'],
    ['140', '80', 'High'], ['130', '90', 'High'], ['179', '109', 'High'], ['180', '90', 'Very high'], ['150', '110', 'Very high'], ['280', '180', 'Very high'],
  ] as Array<[string, string, string]>)('at a clinic %s/%s is "%s"', async (upper, lower, row) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await choose('clinic');
    expect(await reading(upper, lower)).toContain(`At a clinic ${upper}/${lower}: ${row.toLowerCase()}.`);
    expect($$('.nc-row[data-on] .nc-name b').map(text)).toEqual([row]);
  });

  test.each([
    ['89', '60', 'Low'], ['119', '79', 'In range'], ['120', '79', 'A little high'], ['134', '84', 'A little high'], ['135', '80', 'High'], ['130', '85', 'High'], ['179', '109', 'High'], ['180', '90', 'Very high'], ['150', '110', 'Very high'],
  ] as Array<[string, string, string]>)('at home the line is lower: %s/%s is "%s"', async (upper, lower, row) => {
    chart(await siteAt('/internal-medicine'), 'bp');
    await choose('home');
    expect(await reading(upper, lower)).toContain(`At home ${upper}/${lower}: ${row.toLowerCase()}.`);
  });

  test('where it was measured is asked only when that changes the answer', async () => {
    const root = chart(await siteAt('/internal-medicine'), 'bp');
    for (const [u, l] of [['137', '82'], ['128', '87'], ['135', '85']] as const) { expect(await reading(u, l), `${u}/${l}`).toBe('Where was it measured?'); expect(raised()).toEqual([]); }
    expect(root.hasAttribute('data-ask')).toBe(true);
    await choose('home');
    expect(line()).toBe('At home 135/85: high. Come this week.');
    await choose('clinic');
    expect(line()).toBe('At a clinic 135/85: a little high. Measure again in a month.');
  });

  test('one way to act: book for "high", call for "low"; "very high" has its own number to call', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    for (const [u, l, says] of [['84', '55', 'Call the clinic'], ['118', '76', ''], ['150', '95', 'Book a visit'], ['192', '104', '']] as const) { await reading(u, l); expect(act(), `${u}/${l}`).toBe(says); }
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
    expect(callButton()).toBeNull();
  });

  test('very high names what cannot wait and the number to call', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading('192', '104')).toMatch(/^192\/104: very high\. Sit quietly for five minutes, then measure again\. Chest pain, breathlessness.*\? Call 112 Still this high: come today/);
    expect(callButton()).not.toBeNull();
  });

  test('low, when dizzy: lie down and call us', async () => {
    chart(await siteAt('/internal-medicine'), 'bp');
    expect(await reading('84', '55')).toMatch(/^84\/55: low\. Dizzy or faint\? Lie down and call us now\. If we are closed, go to a hospital\..* Call the clinic$/);
  });

  test('in pregnancy the limits are lower, wherever it was measured: 160 or 110 is hospital now', async () => {
    chart(await siteAt('/womens-health'), 'bp', true);
    expect($$('[data-nc-tests]')).toEqual([]);
    expect(await reading('139', '89')).toMatch(/^139\/89: usual\./);
    expect(await reading('140', '80')).toMatch(/^140\/80: high in pregnancy\. Call us the same day.* Call the clinic$/);
    expect(await reading('138', '90')).toMatch(/high in pregnancy/);
    expect(await reading('159', '109')).toMatch(/high in pregnancy/);
    expect(callButton()).toBeNull();
    for (const [u, l] of [['160', '90'], ['150', '110']]) expect(await reading(u!, l!)).toMatch(/very high\. Go to hospital now\. Even if you feel well\. Call 112$/);
    expect(callButton()).not.toBeNull();
    expect(await reading('85', '55')).toMatch(/^85\/55: usual\./);      // pregnancy has no "low" row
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
    expect(said[0]).toMatch(/^Fasting 126: diabetes range/);
  });

  test('Enter goes to the second number, then ends; the answer comes into view on a phone', async () => {
    await size([390, 420]);
    chart(await siteAt('/internal-medicine'), 'bp');
    await lessMotion(true);
    document.documentElement.dataset.motion = 'reduce';
    await userEvent.type(input('upper'), '182{Enter}');
    expect(document.activeElement).toBe(input('lower'));
    await userEvent.type(input('lower'), '95{Enter}');
    expect(document.activeElement).not.toBe(input('lower'));
    vi.advanceTimersByTime(200);
    expect(raised()).toEqual(['veryHigh']);
    await vi.waitFor(() => { const r = $('[data-nc-out] .nc-line').getBoundingClientRect(); expect(r.top).toBeLessThan(window.innerHeight); expect(r.bottom).toBeGreaterThan(0); });
    delete document.documentElement.dataset.motion;
  });

  test('the first sentence is the largest line, and a new number replaces the answer', async () => {
    chart(await siteAt('/internal-medicine'), 'sugar');
    await choose('fasting');
    await type('sugar', '168');
    expect(line()).toBe('Fasting 168: diabetes range. Come this week.');
    const px = (el: Element): number => parseFloat(getComputedStyle(el).fontSize);
    expect(px($('[data-nc-out] .nc-line b'))).toBeGreaterThan(px($('[data-nc-out]')) * 1.2);
    await type('sugar', '110');
    expect($$('[data-nc-out] .nc-line')).toHaveLength(1);
    expect($$('[data-nc-out] .nc-more').map(text)).toEqual(['Food and walking matter most now.']);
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
    expect(out()).toMatch(/^150\/95: high\./);
    clean();
    const again = put(numberChart(await siteAt('/internal-medicine'), 'sugar', GENERAL, 'sugar'), css);
    $<HTMLInputElement>('[data-nc-tests] input[value="hba1c"]').checked = true;
    setupNumberChart(again);
    expect(text($('[data-nc-unit]')), 'a test the browser kept has its unit').toBe('%');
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
