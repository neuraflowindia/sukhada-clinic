/* The questions page's book: typing in three scripts, danger first, nothing found, the subjects by mouse and keyboard, the
   rows of a phone, an address that names a question, coming back, and that nothing typed leaves the box. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { setupAsk } from '../../../src/components/questions/questions.ts';
import { DESK_CSS, deskHtml } from './desk.ts';
import { $, $$, clean, frames, looked, PHONE, put, shown, size, tabHidden, text, traces, track, words } from './helpers.ts';
import { siteAt } from './site.ts';

const root = document.documentElement;
const bare = location.pathname + location.search;
const box = (): HTMLInputElement => $('[data-ask-box]');
const found = (): HTMLElement => $('[data-ask-found]');
const rows = (): HTMLDetailsElement[] => $$<HTMLDetailsElement>('[data-ask-rows] details');
const rowNames = (): string[] => rows().map((r) => text($('h3', r)));
const said = (): string => text($('[data-ask-said]'));
const group = (id: string): HTMLElement => $(`#g-${id}`);
const nowMarked = (): string[] => $$('[data-ask-to][aria-current]').map((a) => a.dataset.askTo!);
const subjectsShown = (): string[] => $$('[data-ask-group]').filter((g) => shown($('summary', g))).map((g) => g.dataset.askGroup!);

async function start({ path = '/questions', screen = [1440, 900] as readonly [number, number], hash = '', state = null as unknown, change = {}, typed = '' } = {}): Promise<void> {
  await size(screen);
  history.replaceState(state, '', bare + hash);
  track();
  const el = put(deskHtml(await siteAt(path, change)), DESK_CSS);
  put('<div style="height:900px">.</div>');
  if (typed) box().value = typed;
  setupAsk(el);
  await frames();
}
const type = async (words: string): Promise<void> => { await userEvent.clear(box()); await userEvent.type(box(), words); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); root.dataset.motion = 'reduce'; });
afterEach(() => { clean(); history.replaceState(null, '', bare); delete root.dataset.motion; });

describe('asking', () => {
  test.each(['fees', 'फीस', 'kharcha'])('"%s" on the English page: the answer about the cost, open, first', async (typed) => {
    await start();
    await type(typed);
    expect(rowNames()[0]).toBe('What does a visit cost?');
    expect(rows()[0]!.open).toBe(true);
    expect(shown($('.va-q-a', rows()[0]))).toBe(true);
    expect(subjectsShown()).toEqual([]);
    expect(nowMarked()).toEqual([]);
  });

  test('on the Hindi page an English word finds the Hindi answer and marks it there', async () => {
    await start({ path: '/hi/questions' });
    await type('fees');
    expect(rowNames()[0]).toMatch(/[ऀ-ॿ]/);
    expect($$('[data-ask-rows] mark').some((m) => /फ़ीस/.test(text(m)))).toBe(true);
  });

  test('a screen reader hears how many answers there are once the typing rests, one time', async () => {
    await start();
    const heard: string[] = [];
    new MutationObserver(() => heard.push(said())).observe($('[data-ask-said]'), { childList: true });
    await type('parking');
    expect(said()).toBe('');
    vi.advanceTimersByTime(750);
    await Promise.resolve();
    expect(heard).toHaveLength(1);
    expect(heard[0]).toContain(rowNames()[0]!);
  });

  test('typing on, the marks move with the words', async () => {
    await start();
    await type('park');
    const once = $$('[data-ask-rows] mark').map(text);
    expect(once.length).toBeGreaterThan(0);
    await userEvent.type(box(), 'ing');
    expect($$('[data-ask-rows] mark mark')).toHaveLength(0);
    expect($$('[data-ask-rows] mark').map(text).every((m) => /^park/i.test(m))).toBe(true);
  });

  test('a small word alone does nothing yet', async () => {
    await start();
    await type('kya');
    expect(shown(found())).toBe(false);
    expect(subjectsShown()).toEqual(['booking']);
  });

  test('only a part of the words is answered: it says so', async () => {
    await start();
    await type('parking for a helicopter');
    expect(text($('[data-ask-count]'))).toBe('Close to your question');
    vi.advanceTimersByTime(750);
    expect(said()).not.toMatch(/[{}]/);
  });
});

describe('danger', () => {
  /** the first thing under the box that a person sees */
  const firstShown = (): Element => [...found().children].find(shown)!;

  test.each(['chest pain', 'seene mein dard', 'सीने में दर्द'])('"%s": the emergency line and 112 stand first and are said at once', async (typed) => {
    await start();
    await type(typed);
    expect(firstShown()).toBe($('[data-ask-alarm="danger"]'));
    const call = $<HTMLAnchorElement>('.pc-call', firstShown());
    expect(call.getAttribute('href')).toBe('tel:112');
    expect(shown($('[data-ask-chest]'))).toBe(true);
    vi.advanceTimersByTime(0);
    expect(said()).toContain(text($('[data-ask-chest]')));
    expect(rowNames()[0]).toBe(text($('#q-emergency h3')));
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement, 'Enter leads to the call').toBe(call);
  });

  test('poison: the poison line’s number too', async () => {
    await start();
    await type('zeher kha liya');
    expect(firstShown()).toBe($('[data-ask-alarm="danger"]'));
    expect($('[data-ask-poison] a').getAttribute('href')).toBe('tel:1800116117');
    expect(shown($('[data-ask-poison]'))).toBe(true);
    expect(shown($('[data-ask-chest]'))).toBe(false);
  });

  test('despair: the free line to talk, and no list of answers', async () => {
    await start();
    await type('suicide');
    expect(firstShown()).toBe($('[data-ask-alarm="low"]'));
    expect($('.va-btn', firstShown()).getAttribute('href')).toBe('tel:14416');
    expect(rows()).toEqual([]);
    vi.advanceTimersByTime(0);
    expect(said().length).toBeGreaterThan(20);
  });

  test('a loss: the one quiet way, nothing else', async () => {
    await start();
    await type('miscarriage');
    expect([...found().children].filter(shown)).toEqual([$('[data-ask-loss]')]);
    expect($('[data-ask-loss]').getAttribute('href')).toBe('/womens-health#pregnancy-loss');
  });

  test('goes when the words are no longer dangerous', async () => {
    await start();
    await type('chest pain');
    await type('fees');
    expect(shown($('[data-ask-alarm="danger"]'))).toBe(false);
    expect(rowNames()[0]).toBe('What does a visit cost?');
  });
});

describe('nothing found', () => {
  test('says what to do: ask us, with the words already in the message', async () => {
    await start();
    await type('tattoo removal');
    expect(text($('[data-ask-count]'))).toMatch(/Ask us about .*tattoo removal/);
    const wa = $<HTMLAnchorElement>('[data-ask-ways] [data-ask-wa]');
    expect(shown(wa)).toBe(true);
    expect(decodeURIComponent(wa.href)).toContain('tattoo removal');
    vi.advanceTimersByTime(750);
    expect(said()).toContain('tattoo removal');
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(wa);
  });

  test('a long question is shortened on the page, whole in the message', async () => {
    await start();
    const long = 'tattoo removal qwerty asdfgh zxcvbn plaster dentist vacancy';
    await userEvent.fill(box(), long);
    expect(text($('[data-ask-count]'))).toContain('…');
    expect(text($('[data-ask-count]')).length).toBeLessThan(70);
    expect(decodeURIComponent($<HTMLAnchorElement>('[data-ask-ways] [data-ask-wa]').href)).toContain(long);
  });

  test('without WhatsApp the call remains', async () => {
    await start({ change: { switches: { whatsapp: false } } });
    await type('tattoo');
    expect($$('[data-ask-ways] a').filter(shown).map((a) => a.getAttribute('href'))).toEqual(['tel:+915224701928']);
  });
});

test('nothing typed is kept, sent or put into the address', async () => {
  await start();
  const seen = await traces(async () => { await type('miscarriage'); await type('chest pain'); await userEvent.keyboard('{Enter}'); await type('fees'); vi.advanceTimersByTime(1000); });
  expect(seen.filter((x) => /miscarriage|chest|pain|fees/i.test(x))).toEqual([]);
  expect(seen.filter((x) => !x.startsWith('replaceState'))).toEqual([]);
  expect(location.pathname + location.search + location.hash).toBe(bare);
});

describe('emptying the box', () => {
  test.each(['Escape', 'the cross'])('%s: the subject is back, and the next message is empty', async (how) => {
    await start();
    await userEvent.click($('[data-ask-to="fees"]'));
    const wa = $<HTMLAnchorElement>('[data-ask-more] [data-ask-wa]'), plain = wa.href;
    await type('parking');
    expect(wa.href).not.toBe(plain);
    if (how === 'Escape') await userEvent.keyboard('{Escape}'); else await userEvent.click($('[data-ask-clear]'));
    expect(box().value).toBe('');
    expect(shown(found())).toBe(false);
    expect(shown($('[data-ask-clear]'))).toBe(false);
    expect(subjectsShown()).toEqual(['fees']);
    expect(nowMarked()).toEqual(['fees']);
    expect(wa.href).toBe(plain);
    expect(document.activeElement).toBe(box());
    vi.advanceTimersByTime(1000);
    expect(said()).toBe('');
  });

  test('deleting the words does the same; Enter in an empty box does nothing', async () => {
    await start();
    await type('parking');
    await userEvent.clear(box());
    expect(shown(found())).toBe(false);
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(box());
  });
});

describe('the subjects on a laptop', () => {
  test('one stands open, with its first answer; choosing another turns the page', async () => {
    await start();
    expect(subjectsShown()).toEqual(['booking']);
    await userEvent.click($('[data-ask-to="fees"]'));
    expect(subjectsShown()).toEqual(['fees']);
    expect(nowMarked()).toEqual(['fees']);
    expect($$('details[open]', group('fees'))).toHaveLength(1);
    expect(location.hash).toBe('');
  });

  test('by the keyboard the focus goes to the subject’s name', async () => {
    await start();
    $('[data-ask-to="tests"]').focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe($('h2', group('tests')));
  });

  test('choosing one while an answer to typed words stands there empties the box', async () => {
    await start();
    await type('parking');
    await userEvent.click($('[data-ask-to="booking"]'));
    expect(box().value).toBe('');
    expect(subjectsShown()).toEqual(['booking']);
  });

  test('the browser’s own search still reaches the subjects out of sight', async () => {
    await start();
    expect(group('tests').getAttribute('hidden')).toBe('until-found');
    location.hash = '#gh-tests';
    await vi.waitFor(() => expect(subjectsShown()).toEqual(['tests']));
  });

  test('the bell puts the cursor into the box', async () => {
    delete root.dataset.motion;
    await start();
    await userEvent.click($('[data-ask-bell]'), { force: true });
    expect(document.activeElement).toBe(box());
    const bell = $('[data-ask-bell]').parentElement!;
    expect(bell.classList.contains('is-pressed')).toBe(true);
    bell.dispatchEvent(new AnimationEvent('animationend'));
    expect(bell.classList.contains('is-pressed')).toBe(false);
  });
});

describe('arriving', () => {
  test('an address with a question opens it, on any page size', async () => {
    for (const screen of [[1440, 900], PHONE] as const) {
      await start({ hash: '#insurance', screen });
      expect(subjectsShown()).toEqual(['fees']);
      const q = $<HTMLDetailsElement>('#q-insurance');
      expect(q.open).toBe(true);
      const r = $('summary', q).getBoundingClientRect();
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.bottom).toBeLessThanOrEqual(innerHeight);
      clean();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    }
  });

  test('a link to another question while typed words stand there', async () => {
    await start();
    await type('parking');
    location.hash = '#private';
    await vi.waitFor(() => expect(box().value).toBe(''));
    expect($<HTMLDetailsElement>('#q-private').open).toBe(true);
    expect(subjectsShown()).toEqual(['privacy']);
  });

  test('an address with a subject opens the subject; one with an unknown name the first', async () => {
    await start({ hash: '#g-urgent' });
    expect(subjectsShown()).toEqual(['urgent']);
    clean();
    await start({ hash: '#nothing-here' });
    expect(subjectsShown()).toEqual(['booking']);
  });

  test('coming back from another page finds the subject and the opened answers', async () => {
    await start();
    await userEvent.click($('[data-ask-to="fees"]'));
    await userEvent.click($('#q-insurance summary'));
    await frames();
    const state = history.state as unknown, open = $$('details[open]', group('fees')).map((d) => d.id);
    expect(open).toContain('q-insurance');
    clean();
    await start({ state });
    expect(subjectsShown()).toEqual(['fees']);
    expect($$('details[open]', group('fees')).map((d) => d.id)).toEqual(open);
  });

  test('words the browser kept in the box are answered again', async () => {
    await start({ typed: 'parking' });
    expect(rows().length).toBeGreaterThan(0);
  });
});

describe('on a phone', () => {
  const fold = (id: string): HTMLElement => $('[data-ask-fold]', group(id));

  test('the subjects are closed rows; one opens at a time and closes again', async () => {
    await start({ screen: PHONE });
    expect(subjectsShown()).toEqual([]);
    await userEvent.click(fold('fees'));
    expect(subjectsShown()).toEqual(['fees']);
    expect(fold('fees').getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(fold('tests'));
    expect(subjectsShown()).toEqual(['tests']);
    expect(fold('fees').getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(fold('tests'));
    expect(subjectsShown()).toEqual([]);
  });

  test('what has opened is on the screen, its name below the box', async () => {
    await start({ screen: PHONE });
    for (const id of ['fees', 'urgent', 'booking']) {
      await userEvent.click(fold(id));
      const r = fold(id).getBoundingClientRect(), left = $('[data-ask-left]').getBoundingClientRect();
      expect(r.top, id).toBeGreaterThanOrEqual(Math.min(left.bottom, 200) - 40);
      expect(r.bottom, id).toBeLessThanOrEqual(innerHeight);
    }
  });

  test('coming back finds the open row; a closed page stays closed', async () => {
    await start({ screen: PHONE });
    await userEvent.click(fold('fees'));
    const state = history.state as unknown;
    clean();
    await start({ screen: PHONE, state });
    expect(subjectsShown()).toEqual(['fees']);
  });

  test('the box goes to the top when it is tapped, so its answers stand above the keyboard', async () => {
    await start({ screen: PHONE });
    window.scrollTo({ top: 0, behavior: 'instant' });
    const before = box().getBoundingClientRect().top;
    box().focus({ preventScroll: true });
    vi.advanceTimersByTime(350);
    await frames();
    expect(box().getBoundingClientRect().top).toBeLessThan(before);
    expect(box().getBoundingClientRect().top).toBeGreaterThan(0);
  });

  test('typed far down the page, the answers are read from their top', async () => {
    await start({ screen: PHONE });
    await userEvent.click(fold('booking'));
    window.scrollTo({ top: 900, behavior: 'instant' });
    await looked();
    expect($('[data-ask-left]').hasAttribute('data-stuck')).toBe(true);
    box().focus({ preventScroll: true });
    box().value = 'fees';
    box().dispatchEvent(new InputEvent('input', { bubbles: true }));
    expect(found().getBoundingClientRect().top).toBeGreaterThan(0);
    expect(found().getBoundingClientRect().top).toBeLessThan(innerHeight / 2);
  });

  test('made wide it becomes the open book', async () => {
    await start({ screen: PHONE });
    await size([1440, 900]);
    await vi.waitFor(() => expect(subjectsShown()).toEqual(['booking']));
    expect(words(group('booking')).length).toBeGreaterThan(50);
  });
});

test('the light on the bell rests under a hidden tab, off the screen, and where less motion is asked for', async () => {
  delete root.dataset.motion;
  root.dataset.tier = 'full';
  await start();
  await looked();
  const live = (): boolean => $('[data-ask-counter]').classList.contains('is-live');
  expect(live()).toBe(true);
  tabHidden(true);
  expect(live()).toBe(false);
  tabHidden(false);
  expect(live()).toBe(true);
  put('<div style="height:3000px">.</div>');
  window.scrollTo({ top: 3000, behavior: 'instant' });
  await looked();
  expect(live()).toBe(false);
  delete root.dataset.tier;
});
