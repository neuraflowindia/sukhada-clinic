/* Closed rows on a phone (condition-rows.ts) with the list that follows the reader (condition-contents.ts), put together as
   ConditionPage puts them: one open at a time, opened by a tap, a link, an address with #, the browser's own search and
   Back; the bar's list with keyboard and touch; all open on a laptop. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import problemFile from '../../../src/components/condition/ConditionProblem.astro?raw';
import lossFile from '../../../src/components/condition/LossSection.astro?raw';
import contentsFile from '../../../src/components/condition/ConditionContents.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { setupContents } from '../../../src/components/condition/condition-contents.ts';
import { setupRows } from '../../../src/components/condition/condition-rows.ts';
import { chaptersOf } from '../../../src/lib/condition.ts';
import { conditionBody, lossSection } from './condition.ts';
import { $, $$, clean, frames, LAPTOP, looked, PHONE, put, shown, size, stylesOf, text, track, words } from './helpers.ts';
import { siteAt } from './site.ts';

const css = `${tokens} ${stylesOf(problemFile, contentsFile, lossFile)} .filler { height: 900px; margin: 0; }`;
const row = (id: string): HTMLElement => $(`#${id}`);
const tap = (id: string): Promise<void> => userEvent.click($('[data-cnp-tap]', row(id)));
const openRows = (): string[] => $$('[data-cnp][data-open]').map((r) => r.id);
const readable = (): string[] => $$('[data-cnp]').filter((r) => $$('[data-cnp-part]', r).every((p) => !p.hidden)).map((r) => r.id);
const bar = (): HTMLButtonElement => $('[data-cnc-bar]');
const list = (): HTMLElement => $('[data-cnc-list]');
const marked = (): string[] => $$('[data-cnc-to][aria-current]').map((a) => a.dataset.cncTo!);
const at = (id: string): number => row(id).getBoundingClientRect().top;
const bare = location.pathname + location.search;

async function start({ path = '/internal-medicine', hash = '', state = null as unknown, screen = PHONE as readonly [number, number], lead = 300, title = false } = {}): Promise<string[]> {
  await size(screen);
  history.replaceState(state, '', bare + hash);
  track();
  const site = await siteAt(path), women = path.includes('womens');
  const chapters = chaptersOf(site, women ? 'women' : 'general');
  const box = put(`<div><p style="height:${lead}px">.</p>${conditionBody(site, `condition:${women ? 'women' : 'general'}`, chapters, (id) => `<p class="filler">Inside ${id} <span id="${id}-deep">deep</span></p>`)}${women ? lossSection(site) : ''}<a href="/hi/internal-medicine" hreflang="hi">हिन्दी</a><p style="height:900px">.</p></div>`, css);
  if (title) { $('h2', box).classList.add('cn-title'); $('[data-cnc]', box).dataset.rest = ''; }
  setupContents($('[data-cnc]', box));
  setupRows($('[data-cn-body]', box), box.querySelector<HTMLElement>('[data-ls]'));
  await looked();
  return chapters.flatMap((c) => c.sections.map((s) => s.id));
}
beforeEach(() => { $$('a[hreflang]').forEach((a) => a.remove()); });
afterEach(() => { clean(); history.replaceState(null, '', bare); sessionStorage.clear(); });

describe('on a phone', () => {
  test('every problem starts as a closed row that says so', async () => {
    const ids = await start();
    expect(ids.length).toBeGreaterThan(6);
    expect(openRows()).toEqual([]);
    expect($$('[data-cnp-tap]').map((t) => t.getAttribute('aria-expanded'))).toEqual(ids.map(() => 'false'));
    expect(row(ids[0]!).offsetHeight).toBeLessThan(200);
  });

  test('a tap opens it, a tap on another closes the first, a second tap closes it again', async () => {
    const [a, b] = await start() as [string, string];
    await tap(a);
    expect(openRows()).toEqual([a]);
    expect($('[data-cnp-tap]', row(a)).getAttribute('aria-expanded')).toBe('true');
    expect(words(row(a))).toContain(`Inside ${a}`);
    await tap(b);
    expect(openRows()).toEqual([b]);
    expect(readable()).toEqual([b]);
    await tap(b);
    expect(openRows()).toEqual([]);
  });

  test('the section after a pregnancy loss is one more closed row, opened by a tap, a link or its address', async () => {
    const [a] = await start({ path: '/womens-health' }) as [string];
    const loss = row('pregnancy-loss');
    expect(loss.hasAttribute('data-open')).toBe(false);
    expect($('[data-cnp-part]', loss).getAttribute('hidden')).toBe('until-found');
    expect(words($('.ls-top', loss))).toBe('After a pregnancy loss');
    await tap(a);
    await tap('pregnancy-loss');
    expect(openRows()).toEqual(['pregnancy-loss']);
    expect(words(loss)).toContain('We are sorry.');
    await tap('pregnancy-loss');
    expect(openRows()).toEqual([]);
    clean();
    await start({ path: '/womens-health', hash: '#pregnancy-loss' });
    expect(openRows()).toEqual(['pregnancy-loss']);
  });

  test('the keyboard opens and closes a row, and focus stays on it', async () => {
    const [a] = await start() as [string];
    const button = $('[data-cnp-tap]', row(a));
    button.focus();
    await userEvent.keyboard('{Enter}');
    expect(openRows()).toEqual([a]);
    expect(document.activeElement).toBe(button);
    await userEvent.keyboard(' ');
    expect(openRows()).toEqual([]);
  });

  test('when a longer row above closes, the tapped row stays under the finger', async () => {
    const [a, b] = await start() as [string, string];
    await tap(a);
    row(b).scrollIntoView({ block: 'start', behavior: 'instant' });
    window.scrollBy({ top: -200, behavior: 'instant' });
    const was = at(b);
    await tap(b);
    expect(Math.abs(at(b) - was)).toBeLessThan(3);
  });

  test('a row opened low on the screen comes up to be read', async () => {
    const ids = await start(), last = ids.at(-1)!;
    row(last).scrollIntoView({ block: 'end', behavior: 'instant' });
    expect(at(last)).toBeGreaterThan(window.innerHeight * 0.4);
    await tap(last);
    await vi.waitFor(() => expect(at(last)).toBeLessThan(120));
    expect(at(last)).toBeGreaterThan(-40);
  });

  test('a tap never writes the problem into the address; a reload finds the row again', async () => {
    const [a, b] = await start() as [string, string];
    await tap(b);
    expect(location.pathname + location.search + location.hash).toBe(bare);
    const kept = history.state as unknown;
    clean();
    await start({ state: kept });
    expect(openRows()).toEqual([b]);
    expect(openRows()).not.toContain(a);
  });

  test('an address with # opens that problem; a kept closed page stays closed', async () => {
    const [, , c] = await start() as string[];
    clean();
    await start({ hash: `#${c}` });
    expect(openRows()).toEqual([c]);
    clean();
    await start({ hash: `#${c}`, state: { cnp: { row: '', y: 0 } } });
    expect(openRows()).toEqual([]);
  });

  test('a link to a tool inside a problem opens that problem and lands on the tool; its address does too', async () => {
    const [, b] = await start() as [string, string];
    const link = Object.assign(document.createElement('a'), { href: `#${b}-deep`, textContent: 'What does my sugar mean?' });
    document.body.prepend(link);
    link.click();
    await vi.waitFor(() => expect(openRows()).toEqual([b]));
    await vi.waitFor(() => { const y = $(`#${b}-deep`).getBoundingClientRect().top; expect(y).toBeGreaterThanOrEqual(-1); expect(y).toBeLessThan(window.innerHeight); });
    link.remove();
    clean();
    await start({ hash: `#${b}-deep` });
    expect(openRows()).toEqual([b]);
  });

  test('an address with a name the page does not have opens nothing', async () => {
    await start({ hash: '#no-such-problem' });
    expect(openRows()).toEqual([]);
  });

  test('the browser’s own search reaches the words of a closed row and opens it', async () => {
    const [a, b] = await start() as [string, string];
    await tap(a);
    expect($('[data-cnp-part]', row(b)).getAttribute('hidden')).toBe('until-found');
    location.hash = `#${b}-deep`;                    // the browser shows found words by the same steps as a place inside a closed part
    await vi.waitFor(() => expect(openRows()).toEqual([b]));
    expect(shown($(`#${b}-deep`))).toBe(true);
  });

  test('a link in the list opens its row, and Back closes it and returns to the place', async () => {
    const ids = await start(), c = ids[3]!;
    window.scrollTo({ top: 320, behavior: 'instant' });
    await userEvent.click(bar());
    await userEvent.click($(`[data-cnc-to="${c}"]`));
    await vi.waitFor(() => expect(location.hash).toBe(`#${c}`));
    expect(openRows()).toEqual([c]);
    expect(list().checkVisibility({ visibilityProperty: true })).toBe(false);
    await vi.waitFor(() => { expect(at(c)).toBeGreaterThan(-40); expect(at(c)).toBeLessThan(120); });
    await new Promise((r) => { setTimeout(r, 420); });   // the browser says "popstate" for the followed link itself; a person goes back later than that
    history.back();
    await vi.waitFor(() => expect(openRows()).toEqual([]));
    await vi.waitFor(() => expect(Math.abs(window.scrollY - 320)).toBeLessThan(3));
    expect(location.hash).toBe('');
  });

  test('a link to another place of the page, or to another page, leaves the rows as they are', async () => {
    const [a] = await start() as [string];
    await tap(a);
    const go = async (href: string): Promise<void> => {
      const link = Object.assign(document.createElement('a'), { href, textContent: 'link' });
      link.addEventListener('click', (e) => { if (link.pathname !== location.pathname) e.preventDefault(); });
      $('[data-cn-body]').append(link);
      link.click();
      await frames();
    };
    await go('#cn-while');
    expect(openRows()).toEqual([a]);
    await go('/visit-us#timings');
    expect(openRows()).toEqual([a]);
    $('h2').click();
    expect(openRows()).toEqual([a]);
  });

  test('Back to an address without a kept row opens the address’s own', async () => {
    const [a, b] = await start() as [string, string];
    await tap(a);
    history.replaceState(null, '', `${bare}#${b}`);
    vi.spyOn(performance, 'now').mockReturnValue(1e9);
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(openRows()).toEqual([b]);
  });

  test('the other language opens the same problem', async () => {
    const [a] = await start() as [string];
    sessionStorage.setItem('site.langPlace', '1:0.4');
    const other = $<HTMLAnchorElement>('a[hreflang="hi"]');
    other.addEventListener('click', (e) => e.preventDefault());
    other.click();
    expect(other.hash).toBe('');
    await tap(a);
    other.click();
    expect(other.hash).toBe(`#${a}`);
    expect(sessionStorage.getItem('site.langPlace')).toBeNull();
  });

  test('the other language does not jump to an open row the reader has long left', async () => {
    const [a] = await start() as [string];
    await tap(a);
    window.scrollTo({ top: 5000, behavior: 'instant' });
    expect(row(a).getBoundingClientRect().bottom).toBeLessThan(window.innerHeight * 0.2);
    const other = $<HTMLAnchorElement>('a[hreflang="hi"]');
    other.addEventListener('click', (e) => e.preventDefault());
    other.click();
    expect(other.hash).toBe('');
  });

  test('turned to a wide screen everything is open; back on the phone only the reader’s own row', async () => {
    const ids = await start();
    await tap(ids[1]!);
    await size(LAPTOP);
    await vi.waitFor(() => expect(readable()).toEqual(ids));
    await size(PHONE);
    await vi.waitFor(() => expect(readable()).toEqual([ids[1]]));
  });
});

describe('the slim bar and its list', () => {
  test('it carries its own label until a row is read, then that problem’s name', async () => {
    const [a] = await start() as [string];
    expect(words(bar())).toBe('On this page');
    expect(marked()).toEqual([]);
    await tap(a);
    window.scrollTo({ top: window.scrollY + at(a) - 100, behavior: 'instant' });
    await looked();
    expect(text($('[data-cnc-now]'))).toBe(text($('.cnp-h', row(a))));
    expect(marked()).toEqual([a]);
    await tap(a);
    await looked();
    expect(text($('[data-cnc-now]'))).toBe('On this page');
  });

  test('it waits until the first heading has gone by, and waits again after a jump back to the top', async () => {
    await start({ lead: 700, title: true });
    const nav = $('[data-cnc]');
    expect(nav.hasAttribute('data-rest')).toBe(true);
    expect(getComputedStyle(bar()).pointerEvents).toBe('none');
    $('.cn-title').scrollIntoView({ block: 'end', behavior: 'instant' });
    await looked();
    expect(nav.hasAttribute('data-rest'), 'the heading is on the screen').toBe(true);
    window.scrollTo({ top: 3000, behavior: 'instant' });
    await looked();
    expect(nav.hasAttribute('data-rest')).toBe(false);
    expect(getComputedStyle(bar()).pointerEvents).toBe('auto');
    window.scrollTo({ top: 0, behavior: 'instant' });
    await looked();
    expect(nav.hasAttribute('data-rest')).toBe(true);
  });

  test('opens and closes by the bar; Escape closes it and gives the focus back', async () => {
    await start();
    expect(bar().getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(bar());
    expect(bar().getAttribute('aria-expanded')).toBe('true');
    expect(shown($('[data-cnc-to]'))).toBe(true);
    await userEvent.tab();
    expect(document.activeElement).toBe($('[data-cnc-to]'));
    await userEvent.keyboard('{Escape}');
    expect(bar().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(bar());
    await userEvent.click(bar());
    await userEvent.click(bar());
    expect(bar().getAttribute('aria-expanded')).toBe('false');
  });

  test('a touch beside it, or tabbing out of it, closes it', async () => {
    await start();
    await userEvent.click(bar());
    await userEvent.click($('#cn-while'), { force: true });
    expect(bar().getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(bar());
    $$('[data-cnc-to]').at(-1)!.focus();
    expect(bar().getAttribute('aria-expanded')).toBe('true');
    await userEvent.tab();
    expect(bar().getAttribute('aria-expanded')).toBe('false');
  });
});

describe('on a laptop', () => {
  test('every problem is open and the list marks the one being read', async () => {
    const ids = await start({ screen: LAPTOP, path: '/womens-health' });
    expect(readable()).toEqual([...ids, 'pregnancy-loss']);
    expect(marked()).toEqual([ids[0]]);
    row(ids[2]!).scrollIntoView({ block: 'start', behavior: 'instant' });
    await looked();
    expect(marked()).toEqual([ids[2]]);
    const link = $(`[data-cnc-to="${ids[2]}"]`), face = $('[data-cnc-face]');
    expect(parseFloat(face.style.getPropertyValue('--y'))).toBeCloseTo(link.getBoundingClientRect().top - list().getBoundingClientRect().top + list().scrollTop, 0);
  });

  test.each([['top', 0, 0], ['end', 1e6, -1]])('jumping from a problem to the %s of the page marks the one there', async (_, to, which) => {
    const ids = await start({ screen: LAPTOP, lead: 700 });
    row(ids[2]!).scrollIntoView({ block: 'start', behavior: 'instant' });
    await looked();
    expect(marked()).toEqual([ids[2]]);
    window.scrollTo({ top: to, behavior: 'instant' });
    await looked();
    expect(marked()).toEqual([ids.at(which)]);
  });

  test('a problem reached by a link shows its name once more warmly, except where less motion is asked for', async () => {
    const ids = await start({ screen: LAPTOP, hash: '#diabetes' }), here = row('diabetes');
    expect(here.classList.contains('is-here')).toBe(true);
    here.dispatchEvent(new AnimationEvent('animationend'));
    expect(here.classList.contains('is-here')).toBe(false);
    $(`[data-cnc-to="diabetes"]`).click();               // the same address again
    expect(here.classList.contains('is-here')).toBe(true);
    here.dispatchEvent(new AnimationEvent('animationend'));
    document.documentElement.dataset.motion = 'reduce';
    location.hash = `#${ids[1]}`;
    await frames(4);
    expect(row(ids[1]!).classList.contains('is-here')).toBe(false);
    delete document.documentElement.dataset.motion;
  });
});

test('a page whose problems are not there leaves the list as printed', async () => {
  await size(PHONE);
  const nav = put('<nav data-cnc><button data-cnc-bar><b data-cnc-now>Problems</b></button><div data-cnc-list><a href="#gone" data-cnc-to="gone">Gone</a></div></nav>');
  setupContents(nav);
  await userEvent.click($('[data-cnc-bar]', nav));
  expect(nav.hasAttribute('data-open')).toBe(false);
});
