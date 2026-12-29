/* An organ, a label or a chip opens its card; the card says what it is and leads to the right doctor. */
import { device, finger, finish, inWindow, LAPTOP, middle, mouse, paint, PHONE, reduceMotion, scrollTo, show, shown, size } from './helpers';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { CHIPS, LABELS } from './hero-data';
import { callout, DOCTOR } from './hero-page';
import { book, books, card, cards, figure, gone, label, lit, name, open, organ, page, settled, state, $, $$, usePage } from './home-page';
import { setupCallout } from '../../../src/components/home/organ-callout';

describe('on a laptop', () => {
  beforeEach(() => open(LAPTOP));
  test('the pointer runs from the organ to the card’s edge', async () => {
    await mouse.click(organ('heart'));
    await settled();
    expect($('[data-oc]').dataset.lead).toBe('on');
    const pin = middle($('.oc-pin')), bead = middle($('.oc-bead')), box = card().getBoundingClientRect(), heart = figure().querySelector('.bf-hit[data-organ="heart"]')!.getBoundingClientRect();
    expect(pin[0]).toBeGreaterThan(heart.left - 12);
    expect(pin[0]).toBeLessThan(heart.right + 12);
    expect(Math.abs(bead[0] - box.right)).toBeLessThan(8);
    expect(bead[1]).toBeGreaterThan(box.top);
    expect(bead[1]).toBeLessThan(box.bottom);
  });
  test('what lies under the card steps back and cannot be reached; it returns when the card closes', async () => {
    await mouse.click(organ('heart'));
    await settled();
    const back = $$('.is-back'), box = card().getBoundingClientRect();
    expect(back.length).toBeGreaterThan(0);
    for (const el of back) expect(el.inert).toBe(true);
    for (const c of $$('.hb-chip').filter((x) => !x.closest('.is-back') && shown(x))) {
      const r = c.getBoundingClientRect();
      expect(r.right < box.left || r.left > box.right || r.bottom < box.top || r.top > box.bottom, c.textContent!).toBe(true);
    }
    await mouse.click(middle(card().querySelector('[data-oc-close]')!));
    await gone();
    expect($$('.is-back')).toEqual([]);
    expect($$('[inert]').filter((x) => x.matches('[data-yield]'))).toEqual([]);
    expect(lit()).toEqual([]);
  });
  test('Escape, the close button and a press outside close it; a press inside does not', async () => {
    const close = [
      () => userEvent.keyboard('{Escape}'),
      () => mouse.click(middle(card().querySelector('[data-oc-close]')!)),
      () => mouse.click([LAPTOP[0] - 6, LAPTOP[1] - 6]),
    ];
    for (const how of close) {
      await mouse.click(organ('stomach'));
      await settled();
      await mouse.click(middle(card().querySelector('.pc-about')!));
      expect(state()).toBe('open');
      await how();
      expect(state()).not.toBe('open');
      await gone();
      expect([card().open, name()]).toEqual([false, undefined]);
    }
  });
  test('a press that began in the card, as when words are marked, does not close it', async () => {
    await mouse.click(organ('stomach'));
    await settled();
    await mouse.down(middle(card().querySelector('.pc-about')!));
    await mouse.drag([LAPTOP[0] - 6, LAPTOP[1] - 6]);
    await mouse.up([LAPTOP[0] - 6, LAPTOP[1] - 6]);
    expect(state()).toBe('open');
  });
  test('another organ swaps the card in place, from what is on the screen; the same organ keeps it', async () => {
    await mouse.click(organ('heart'));
    await settled();
    const first = card();
    await mouse.click(organ('kidney-l'));
    expect([card() === first, cards(), name()]).toEqual([true, 1, 'Kidney and urine problems']);
    const ghost = $('.oc-ghost');
    expect([ghost.getAttribute('aria-hidden'), ghost.inert, ghost.querySelectorAll('[id]').length]).toEqual(['true', true, 0]);
    await mouse.click(organ('stomach'));                   // before the first swap has ended
    expect($$('.oc-ghost')).toHaveLength(1);
    await settled();
    expect([$$('.oc-ghost').length, name(), books()]).toEqual([0, 'Acidity and stomach', book('physician')]);
    await mouse.click(organ('stomach'));
    expect([state(), $$('.oc-ghost').length]).toEqual(['open', 0]);
    await mouse.click(organ('womb'));
    await settled();
    expect(books()).toEqual(book('gynaecologist'));
  });
  test('opening again while it is still closing brings it straight back', async () => {
    await mouse.click(organ('heart'));
    await settled();
    await userEvent.keyboard('{Escape}');
    await mouse.click(organ('thyroid'));
    await new Promise((done) => setTimeout(done, 400));
    expect([state(), card().open, name()]).toEqual(['open', true, 'Thyroid']);
  });
  test('80 px of scrolling closes it; less does not', async () => {
    await mouse.click(organ('heart'));
    await settled();
    const y = window.scrollY;
    await scrollTo(y + 40);
    expect(state()).toBe('open');
    await scrollTo(y + 90);
    expect(state()).not.toBe('open');
    await gone();
  });
  test('a window made smaller keeps the card in it; one made narrow closes it', async () => {
    await mouse.click(organ('kidney-l'));
    await settled();
    await size([1400, 900]);
    await paint(3);
    await settled();
    expect([state(), inWindow(card())]).toEqual(['open', true]);
    await size([1000, 900]);
    await paint(3);
    expect(state()).not.toBe('open');
    await gone();
  });
  test('a problem with no one organ opens beside its chip, without a pointer', async () => {
    label('fever').click();
    await settled();
    expect([name(), $('[data-oc]').dataset.lead, lit(), books()]).toEqual(['Fever', 'off', [], book('physician')]);
  });
  test('pictures of a card are fetched when it is likely to be asked for, not before', async () => {
    const asked: string[] = [];
    const take = document.importNode.bind(document);
    vi.spyOn(document, 'importNode').mockImplementation(((n: Node, deep?: boolean) => { const c = take(n, deep); asked.push((c as DocumentFragment).querySelector('.pc-h')!.textContent!); return c; }) as typeof document.importNode);
    await mouse.move(organ('heart'));
    await mouse.move(organ('heart'));
    expect(asked).toEqual(['BP and heart']);
    await mouse.click(organ('heart'));
    expect(asked).toEqual(['BP and heart']);
  });
  test('less motion turned on while the card is open keeps it open', async () => {
    await mouse.click(organ('heart'));
    await reduceMotion(true);
    await paint();
    expect([state(), name()]).toEqual(['open', 'BP and heart']);
  });
});

describe('by keyboard', () => {
  beforeEach(() => open(LAPTOP));
  const key = async (keys: string): Promise<void> => { await userEvent.keyboard(keys); await paint(); };
  const focus = async (k: string): Promise<void> => { label(k).focus({ preventScroll: true }); await paint(); };
  test('Enter opens the card with its name in focus; Escape gives the focus back to the label', async () => {
    await focus('heart');
    await key('{Enter}');
    expect([name(), document.activeElement]).toEqual(['BP and heart', card().querySelector('.pc-h')]);
    await key('{Escape}');
    expect(document.activeElement).toBe(label('heart'));
    await gone();
  });
  test('Tab reaches the card’s own links and buttons; past its end it goes on from the label', async () => {
    await focus('heart');
    await key('{Enter}');
    await settled();
    const visited: string[] = [];
    for (let i = 0; i < 12 && state() === 'open'; i++) { await key('{Tab}'); visited.push(document.activeElement!.textContent!.trim()); }
    expect(visited.some((v) => v.includes(DOCTOR.physician))).toBe(true);
    expect(visited).toContain('112');
    expect(state()).not.toBe('open');
    expect(card().contains(document.activeElement)).toBe(false);
    expect($('.hb-frame').contains(document.activeElement)).toBe(true);
    await gone();
  });
  test('Shift and Tab from the card’s name goes back to the label', async () => {
    await focus('stomach');
    await key('{Enter}');
    await key('{Shift>}{Tab}{/Shift}');
    expect(state()).not.toBe('open');
    expect(document.activeElement).toBe(label('stomach'));
    await gone();
  });
  test('the names under the button step through the same doctor’s list, round its ends, and are read out', { timeout: 60_000 }, async () => {
    await focus('sugar');
    await key('{Enter}');
    await settled();
    const next = $('[data-oc-step="1"]'), previous = $('[data-oc-step="-1"]'), step = (b: HTMLElement): string => b.querySelector('[data-oc-step-name]')!.textContent!;
    const list = [...LABELS, ...CHIPS].filter((x) => x.role === 'physician').map((x) => x.name);
    expect([step(previous), step(next)]).toEqual([list.at(-1), list[1]]);
    next.focus();
    for (let i = 1; i <= list.length; i++) {
      await key('{Enter}');
      await settled();
      expect([name(), $('[data-oc-say]').textContent, document.activeElement === next, books()]).toEqual([list[i % list.length], list[i % list.length], true, book('physician')]);
    }
    await key('{Escape}');
    expect(document.activeElement).toBe(label('sugar'));
    await gone();
  });
  test('a label in focus lights its organ', async () => {
    await focus('kidneys');
    await key('{Shift>}{Tab}{/Shift}{Tab}');
    expect(document.activeElement).toBe(label('kidneys'));
    expect(new Set(lit())).toEqual(new Set(['kidney-l', 'kidney-r']));
    (document.activeElement as HTMLElement).blur();
    expect(lit()).toEqual([]);
  });
});

describe('on a phone', () => {
  beforeEach(() => open(PHONE));
  const openHeart = async (): Promise<void> => { await finger.tap(organ('heart')); await settled(); };
  const grip = (): readonly [number, number] => { const r = card().getBoundingClientRect(); return [r.left + r.width / 2, r.top + 10]; };
  /** A finger drawn from `from`, down by `dy` in `ms`. */
  const pull = async (from: readonly [number, number], dy: number, slow = false): Promise<void> => {
    await finger.down(from);
    for (let i = 1; i <= 6; i++) { await finger.move([from[0], from[1] + (dy * i) / 6]); if (slow) await paint(2); }
    if (slow) await new Promise((done) => setTimeout(done, 120));
    await finger.up();
    await paint();
  };
  test('the sheet stands at the bottom, over the page, and the organ still shows above it', async () => {
    await openHeart();
    expect(card().matches(':modal')).toBe(true);
    const box = card().getBoundingClientRect();
    expect(box.bottom).toBeGreaterThan(PHONE[1] - 24);
    expect(box.width).toBeGreaterThan(PHONE[0] * 0.9);
    if (box.top > 200) expect(organ('heart')[1]).toBeLessThan(box.top);
  });
  test('a tap beside the sheet, and the close button, close it', async () => {
    await openHeart();
    await finger.tap([PHONE[0] / 2, 20]);
    await gone();
    await openHeart();
    await finger.tap(middle(card().querySelector('[data-oc-close]')!));
    await gone();
    expect(cards()).toBe(0);
  });
  test('pulled down by its handle it follows the finger; past a third it closes', async () => {
    await openHeart();
    const [x, y] = grip(), top = card().getBoundingClientRect().top;
    await finger.down([x, y]);
    await finger.move([x, y + 30]);
    await finger.move([x, y + 110]);
    await paint();
    expect(card().getBoundingClientRect().top).toBeCloseTo(top + 80, -1);
    await new Promise((done) => setTimeout(done, 120));
    await finger.up();
    await finish(card());
    expect([state(), Math.round(card().getBoundingClientRect().top)]).toEqual(['open', Math.round(top)]);     // too short a pull: it goes back
    await pull(grip(), card().offsetHeight * 0.5, true);
    expect(state()).not.toBe('open');
    await gone();
  });
  test('pushed up it gives a little only, and a call that comes in between changes nothing', async () => {
    await openHeart();
    const [x, y] = grip(), top = card().getBoundingClientRect().top;
    await finger.down([x, y]);
    await finger.move([x, y + 30]);
    await finger.move([x, y - 120]);
    await paint();
    expect(top - card().getBoundingClientRect().top).toBeLessThanOrEqual(15);
    await finger.move([x, y + 400]);
    await finger.cancel();
    await finish(card());
    expect(state()).toBe('open');
  });
  test('a quick flick down closes it, however short', async () => {
    await openHeart();
    await finger.flick(grip(), 90, 70);
    expect(state()).not.toBe('open');
    await gone();
  });
  test('its words scroll before the sheet moves', async () => {
    await size([393, 480]);
    await openHeart();
    const words = card().querySelector<HTMLElement>('[data-oc-body]')!;
    expect(card().hasAttribute('data-more')).toBe(true);
    words.scrollTop = 80;
    await paint();
    await pull(middle(words), 60, true);
    expect(state()).toBe('open');
    words.scrollTop = words.scrollHeight;
    await paint();
    expect(card().hasAttribute('data-more')).toBe(false);
  });
  test('the focus returns to the label it was opened from', async () => {
    const a = label('fever');
    a.scrollIntoView({ block: 'center', behavior: 'instant' });
    await paint();
    await finger.tap(middle(a));
    await settled();
    expect(document.activeElement).toBe(card().querySelector('.pc-h'));
    await userEvent.keyboard('{Escape}');
    await gone();
    expect(document.activeElement).toBe(a);
  });
  test('a finger that starts on an organ and scrolls away opens nothing', async () => {
    const at = organ('stomach');
    await finger.down(at);
    expect(lit()).toEqual(['stomach']);
    await finger.cancel();
    expect([lit(), state()]).toEqual([[], 'shut']);
  });
});

describe('on a low laptop, where the two sections follow each other', () => {
  const LOW = [1280, 700] as const;
  beforeEach(() => open(LOW));
  test('the card and its pointer move with the page until they close', async () => {
    label('stomach').click();
    await settled();
    const y = window.scrollY, chip = label('stomach').getBoundingClientRect().top, box = card().getBoundingClientRect().top;
    expect(inWindow(card())).toBe(true);
    await scrollTo(y + 30);
    expect(card().getBoundingClientRect().top - box).toBeCloseTo(label('stomach').getBoundingClientRect().top - chip, 0);
    await scrollTo(y + 120);
    expect(state()).not.toBe('open');
    await gone();
  });
  test('a label of the second section takes the card over from the hero’s figure', async () => {
    const [first, second] = $$('[data-bf]') as [HTMLElement, HTMLElement];
    await scrollTo($('.hb-case').getBoundingClientRect().top + window.scrollY - 80);
    await mouse.click(middle(first.querySelector('.bf-hit[data-organ="heart"]')!));
    await settled();
    expect([state(), first.dataset.pin, second.dataset.pin]).toEqual(['open', 'heart', undefined]);
    label('kidneys').click();
    await settled();
    expect([name(), first.dataset.pin, second.dataset.pin]).toEqual(['Kidney and urine problems', undefined, 'kidney-l kidney-r']);
  });
});

test('a tablet turned while its sheet closes opens the next one as the laptop’s card', async () => {
  await open([834, 1112]);
  await finger.tap(organ('heart'));
  await settled();
  expect(card().matches(':modal')).toBe(true);
  await size([1112, 834]);
  await paint(3);
  label('stomach').click();
  await settled();
  expect([state(), card().open, card().matches(':modal'), name()]).toEqual(['open', true, false, 'Acidity and stomach']);
});

test('with less motion a phone’s page jumps to the organ instead of gliding', async () => {
  await open([412, 915], { reduce: true });
  const womb = (): readonly [number, number] => middle($('.hb-case .bf-hit[data-organ="womb"]'));
  await scrollTo(womb()[1] + window.scrollY - 835);
  const glide = vi.spyOn(window, 'scrollBy');
  await finger.tap(womb());
  await settled();
  expect([state(), name()]).toEqual(['open', 'Periods']);
  expect(glide.mock.calls.every(([to]) => (to as ScrollToOptions).behavior === 'instant')).toBe(true);
  expect(glide).toHaveBeenCalled();
  expect(womb()[1]).toBeLessThan(card().getBoundingClientRect().top);
});

test('with less motion the card is simply there, swaps at once and closes soon', async () => {
  await open(LAPTOP, { reduce: true });
  await scrollTo($('.hb-band').getBoundingClientRect().top + window.scrollY - 64);
  await mouse.click(organ('heart'));
  await settled();
  expect([state(), shown(card()), inWindow(card())]).toEqual(['open', true, true]);
  await mouse.click(organ('stomach'));
  expect([$$('.oc-ghost').length, name()]).toEqual([0, 'Acidity and stomach']);
  await userEvent.keyboard('{Escape}');
  await gone();
});

describe('beside the rest of the page', () => {
  beforeEach(() => open(LAPTOP));
  const booking = (): HTMLDialogElement => { const d = document.createElement('dialog'); d.innerHTML = '<button>Close</button>'; page.append(d); return d; };
  test('the booking window takes the card’s place, and gives the focus back to the card’s label', async () => {
    label('heart').focus({ preventScroll: true });
    await userEvent.keyboard('{Enter}');
    await settled();
    const panel = booking();
    card().close();
    panel.showModal();
    await paint();
    expect([state(), $$('.is-back').length, lit()]).toEqual(['shut', 0, []]);
    panel.close();
    await paint();
    expect(document.activeElement).toBe(label('heart'));
  });
  test('a window above the card has Escape and the presses for itself', async () => {
    await mouse.click(organ('heart'));
    await settled();
    const above = booking();
    above.showModal();
    await userEvent.keyboard('{Escape}');
    await paint();
    expect([above.open, state()]).toEqual([false, 'open']);
    above.showModal();
    await mouse.click([LAPTOP[0] - 6, LAPTOP[1] - 6]);
    expect(state()).toBe('open');
    above.close();
  });
  test('leaving the page by a link in the card puts it away, so Back finds the page free', async () => {
    label('heart').focus({ preventScroll: true });
    await userEvent.keyboard('{Enter}');
    await settled();
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    expect([state(), card().open, document.activeElement]).toEqual(['shut', false, label('heart')]);
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    expect(state()).toBe('shut');
  });
  test('a click meant for a new tab stays a plain link', () => {
    const stop = (e: Event): void => e.preventDefault();
    window.addEventListener('click', stop);
    label('heart').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(state()).toBe('shut');
    label('stomach').click();
    label('heart').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    window.removeEventListener('click', stop);
    expect([state(), name()]).toEqual(['open', 'Acidity and stomach']);
  });
});

test('with one doctor only, every organ of hers opens her cards and the others open nothing', async () => {
  await open(LAPTOP, { roles: ['gynaecologist'] });
  await mouse.click(organ('womb'));
  await settled();
  expect([name(), books()]).toEqual(['Periods', book('gynaecologist')]);
  await userEvent.keyboard('{Escape}');
  await gone();
  await mouse.click(organ('heart'));
  expect(state()).toBe('shut');
});

describe('on a doctor’s own page, without the figure', () => {
  beforeEach(async () => {
    await device();
    await size(LAPTOP);
    usePage(show(`<main><ul>${LABELS.filter((l) => l.role === 'physician').map((l) => `<li><a href="/x" data-problem="physician.${l.key}">${l.name}</a></li>`).join('')}</ul>${callout(['physician'], false)}<div style="height:2000px"></div></main>`));
  });
  test('the card is the sheet, on a laptop too, and steps through his list', async () => {
    const cards_ = setupCallout({ root: page })!;
    expect(cards_.openId).toBeNull();
    expect(cards_.open('physician.heart', label('heart'), null)).toBe(true);
    await settled();
    expect([card().matches(':modal'), cards_.openId, name(), inWindow(card())]).toEqual([true, 'physician.heart', 'BP and heart', true]);
    await mouse.click(middle($('[data-oc-step="1"]')));
    await settled();
    expect(name()).toBe('Acidity and stomach');
    cards_.close();
    await gone();
    expect(document.activeElement).toBe(label('stomach'));
  });
  test('a list of one problem has no neighbours to step to', async () => {
    page.querySelectorAll('template:not([data-oc-tpl="physician.heart"])').forEach((t) => t.remove());
    const card_ = setupCallout({ root: page })!;
    card_.open('physician.heart', label('heart'), null);
    await settled();
    expect($$('[data-oc-step]').filter(shown)).toEqual([]);
    card_.close();
    await gone();
  });
  test('a problem without a card leaves its link to work as a link', () => {
    expect(setupCallout({ root: page })!.open('physician.nothing', null, null)).toBe(false);
  });
  test('a page without the card has nothing to set up', () => {
    expect(setupCallout({ root: document.createElement('div') })).toBeNull();
  });
});
