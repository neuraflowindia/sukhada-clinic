/* The questions page's book: typing in three scripts, danger first, nothing found, the subjects by mouse and keyboard, the
   rows of a phone, an address that names a question, coming back, and that nothing typed leaves the box. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { setupAsk } from '../../../src/components/questions/questions.ts';
import { DESK_CSS, deskHtml } from './desk.ts';
import { $, $$, clean, frames, looked, PHONE, put, shown, size, tabHidden, text, traces, track, words } from './helpers.ts';
import { siteAt, type SiteState } from './site.ts';

const root = document.documentElement;
const bare = location.pathname + location.search;
const box = (): HTMLInputElement => $('[data-ask-box]');
const found = (): HTMLElement => $('[data-ask-found]');
const rows = (): HTMLDetailsElement[] => $$<HTMLDetailsElement>('[data-ask-rows] details');
const rowNames = (): string[] => rows().map((r) => text($('h3', r)));
const said = (): string => text($('[data-ask-said]'));
const group = (id: string): HTMLElement => $(`#g-${id}`);
const nowMarked = (): string[] => $$('[data-ask-to][aria-current]').map((a) => a.dataset.askTo!);
/** what stands on the page: "most" is "Most asked", the entry a laptop opens with */
const subjectsShown = (): string[] => $$('[data-ask-group]').filter((g) => shown($('summary, .qm-a', g))).map((g) => g.dataset.askGroup!);

async function start({ path = '/questions', screen = [1440, 900] as readonly [number, number], hash = '', state = null as unknown, change = {}, typed = '', alter = (site: SiteState): SiteState => site } = {}): Promise<void> {
  await size(screen);
  root.lang = path.startsWith('/hi/') ? 'hi' : path.startsWith('/hinglish/') ? 'hi-Latn' : 'en';     // as the page itself says it: some measures differ
  history.replaceState(state, '', bare + hash);
  track();
  const el = put(deskHtml(alter(await siteAt(path, change))), DESK_CSS);
  put('<div style="height:900px">.</div>');
  if (typed) box().value = typed;
  setupAsk(el);
  await frames();
}
const type = async (words: string): Promise<void> => { await userEvent.clear(box()); await userEvent.type(box(), words); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); root.dataset.motion = 'reduce'; });
afterEach(() => { clean(); history.replaceState(null, '', bare); delete root.dataset.motion; root.removeAttribute('lang'); });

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
    expect(subjectsShown()).toEqual(['most']);
  });

  test('only a part of the words is answered: it says so', async () => {
    await start();
    await type('parking for a helicopter');
    expect(text($('[data-ask-count]'))).toBe('Close to your question');
    vi.advanceTimersByTime(750);
    expect(said()).not.toMatch(/[{}]/);
  });
});

describe('why an answer is here', () => {
  test('only what was typed is marked: "fee" is no part of "first" or "feel"', async () => {
    await start();
    await type('fee');
    const marks = $$('[data-ask-rows] mark').map(text);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.every((m) => /^fees?$/i.test(m)), marks.join(', ')).toBe(true);
  });

  test('a closed answer shows the line that holds the word; opened, the answer itself says it', async () => {
    await start();
    await type('report');
    const closed = rows().filter((x) => !x.open), line = (x: HTMLElement): HTMLElement => $('.qf-line', x);
    expect(closed.length).toBeGreaterThan(2);
    for (const x of closed) { expect(shown(line(x))).toBe(true); expect(text(line(x)).length).toBeGreaterThan(5); }
    expect(closed.some((x) => $$('mark', line(x)).length > 0)).toBe(true);
    expect(shown(line(rows()[0]!))).toBe(false);
    await userEvent.click($('summary', closed[0]));
    expect(shown(line(closed[0]!))).toBe(false);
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
    expect(wa.dataset.say, 'handed to the dialog that asks which doctor gets it').toContain('tattoo removal');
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
    expect($('[data-ask-ways] [data-ask-wa]').dataset.say).toContain(long);
  });

  test('one doctor alone: the message stands in the link itself', async () => {
    await start({ change: { switches: { 'show.physician': false } } });
    const wa = $<HTMLAnchorElement>('[data-ask-ways] [data-ask-wa]');
    await type('tattoo removal');
    expect(wa.dataset.say).toBeUndefined();
    expect(wa.href).toMatch(/^https:\/\/wa\.me\//);
    expect(decodeURIComponent(wa.href)).toContain('tattoo removal');
    await userEvent.clear(box());
    expect(decodeURIComponent(wa.href)).not.toContain('tattoo');
  });

  test('without WhatsApp the call remains', async () => {
    await start({ change: { switches: { whatsapp: false } } });
    await type('tattoo');
    expect($$('[data-ask-ways] a').filter(shown).map((a) => a.getAttribute('href'))).toEqual(['/visit#call']);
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
    const wa = $<HTMLAnchorElement>('[data-ask-more] [data-ask-wa]'), plain = wa.dataset.say;
    await type('parking');
    expect(wa.dataset.say).not.toBe(plain);
    if (how === 'Escape') await userEvent.keyboard('{Escape}'); else await userEvent.click($('[data-ask-clear]'));
    expect(box().value).toBe('');
    expect(shown(found())).toBe(false);
    expect(shown($('[data-ask-clear]'))).toBe(false);
    expect(subjectsShown()).toEqual(['fees']);
    expect(nowMarked()).toEqual(['fees']);
    expect(wa.dataset.say).toBe(plain);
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
    expect(subjectsShown()).toEqual(['most']);
    expect(nowMarked()).toEqual(['most']);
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

  test('the questions asked most lie open first: every answer can be read, nothing has to be pressed', async () => {
    await start();
    expect($$('[data-most]').map((m) => m.dataset.most)).toEqual(['cost', 'timings', 'getting-here', 'walk-in', 'for-someone-else']);
    expect($$('[data-most] .qm-a :is(p, .qh)').every(shown)).toBe(true);
    expect($$('[data-ask-more-of]').some(shown)).toBe(false);
    await userEvent.click($('[data-ask-to="booking"]'));
    expect($$('[data-most] .qm-a :is(p, .qh)').some(shown)).toBe(false);
    await userEvent.click($('[data-ask-to="most"]'));
    expect(subjectsShown()).toEqual(['most']);
  });

  test('every subject has its own tab past the book’s edge, and the tab is pressed like its name', async () => {
    await start();
    const page = $('[data-ask-left]').getBoundingClientRect();
    for (const a of $$('[data-ask-to]')) {
      const tab = getComputedStyle(a, '::before');
      expect(a.getBoundingClientRect().left + parseFloat(tab.left), a.dataset.askTo).toBeLessThan(page.left - 14);
    }
    const next = $('[data-ask-to="booking"]').getBoundingClientRect();
    (document.elementFromPoint(page.left - 8, next.top + next.height / 2) as HTMLElement).click();
    expect(subjectsShown()).toEqual(['booking']);
  });

  test('the chosen subject is written white on navy, and only that one', async () => {
    await start();
    await userEvent.click($('[data-ask-to="fees"]'));
    await frames();
    const face = $('.ql-face').getBoundingClientRect(), row = $('[data-ask-to="fees"]').getBoundingClientRect();
    expect(Math.abs(face.top - row.top)).toBeLessThan(2);
    await vi.waitFor(() => expect($$('[data-ask-to]').filter((a) => getComputedStyle(a).color === 'rgb(255, 255, 255)').map((a) => a.dataset.askTo)).toEqual(['fees']));
  });

  test('the five answers asked most are alike: each on its own slip, none across another', async () => {
    await start();
    const slips = $$('[data-most]');
    const look = (el: HTMLElement): string => { const c = getComputedStyle(el); return [c.backgroundImage, c.boxShadow, c.borderRadius].join(); };
    expect(slips).toHaveLength(5);
    expect(new Set(slips.map(look)).size).toBe(1);
    expect(getComputedStyle(slips[0]!).backgroundImage).toContain('gradient');
    const boxes = slips.map((x) => x.getBoundingClientRect());
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true)));
    expect(boxes[0]!.top).toBe(boxes[1]!.top);                 // the fee and the hours side by side
  });

  /** the second doctor sits at hours of her own */
  const apart = (site: SiteState): SiteState => ({ ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d, i) => (i ? { ...d, sessions: d.sessions.map((x) => ({ ...x, days: [1, 3, 5], from: x.from.startsWith('1') && x.from < '14' ? '11:00' : '17:30' })) } : d)) } });
  /** both doctors sit at the first one's hours */
  const together = (site: SiteState): SiteState => ({ ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d, _, all) => ({ ...d, sessions: all[0]!.sessions })) } });
  test.each([['at the same hours: one row', together, 1], ['at the clinic’s own hours: a row each', undefined, 2], ['on days of their own: a row each', apart, 2]] as const)('the doctors sit %s, every time on one line', async (_, alter, count) => {
    for (const path of ['/questions', '/hinglish/questions', '/hi/questions']) for (const screen of [[1210, 880], PHONE] as const) {
      await start({ path, screen, alter });
      if (screen === PHONE) await userEvent.click($('[data-ask-more-of="timings"]'));
      const table = $('[data-most="timings"] .qh'), times = $$('b', table);
      expect($$('tr', table), path).toHaveLength(count);
      expect(times).toHaveLength(count * 2);
      for (const b of times) { expect(b.getClientRects().length).toBe(1); expect(b.scrollWidth, text(b)).toBeLessThanOrEqual(b.clientWidth + 1); }
      expect(table.scrollWidth).toBeLessThanOrEqual(table.parentElement!.clientWidth + 1);
      clean();
    }
  });
});

describe('arriving', () => {
  test('an address with a question opens it, on any page size', async () => {
    for (const screen of [[1440, 900], PHONE] as const) {
      await start({ hash: '#how-to-pay', screen });
      expect(subjectsShown().filter((id) => screen !== PHONE || id !== 'most')).toEqual(['fees']);   // on a phone "Most asked" stays above the subjects
      const q = $<HTMLDetailsElement>('#q-how-to-pay');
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
    expect(subjectsShown()).toEqual(['most']);
  });

  test('coming back from another page finds the subject and the opened answers', async () => {
    await start();
    await userEvent.click($('[data-ask-to="fees"]'));
    await userEvent.click($('#q-how-to-pay summary'));
    await frames();
    const state = history.state as unknown, open = $$('details[open]', group('fees')).map((d) => d.id);
    expect(open).toContain('q-how-to-pay');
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
  /** the subjects whose row is open; "Most asked" lies on a sheet of its own and is always there */
  const openRows = (): string[] => subjectsShown().filter((id) => id !== 'most');
  const answered = (): string[] => $$('[data-most]').filter((m) => shown($('.qm-a', m))).map((m) => m.dataset.most!);
  const most = (id: string): HTMLElement => $(`[data-ask-more-of="${id}"]`);

  test('five real questions stand under the box, the first one open; the others open and close one by one', async () => {
    await start({ screen: PHONE });
    expect(answered()).toEqual(['cost']);
    expect(most('cost').getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(most('walk-in'));
    expect(answered()).toEqual(['cost', 'walk-in']);
    expect($('[data-most="walk-in"]').getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight);
    await userEvent.click(most('cost'));
    expect(answered()).toEqual(['walk-in']);
    expect(most('cost').getAttribute('aria-expanded')).toBe('false');
    const state = history.state as unknown;
    clean();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await start({ screen: PHONE, state });
    expect(answered(), 'coming back finds them so').toEqual(['walk-in']);
    await type('parking');
    expect(shown($('#g-most'))).toBe(false);
  });

  test('the subjects are closed rows; one opens at a time and closes again', async () => {
    await start({ screen: PHONE });
    expect(openRows()).toEqual([]);
    await userEvent.click(fold('fees'));
    expect(openRows()).toEqual(['fees']);
    expect(fold('fees').getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(fold('tests'));
    expect(openRows()).toEqual(['tests']);
    expect(fold('fees').getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(fold('tests'));
    expect(openRows()).toEqual([]);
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
    expect(openRows()).toEqual(['fees']);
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
    await vi.waitFor(() => expect($$('[data-most] .qm-a :is(p, .qh)').every(shown)).toBe(true));
    expect(words(group('most')).length).toBeGreaterThan(50);
  });
});

test('the light on the stethoscope rests under a hidden tab, off the screen, and where less motion is asked for', async () => {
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
