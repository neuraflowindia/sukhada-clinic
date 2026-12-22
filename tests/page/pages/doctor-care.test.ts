/* The problems on a doctor's page: on a laptop a list of tabs with one card, by mouse and keyboard; on a phone each row opens a
   sheet; the two change places with the window's width. */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { setupCare } from '../../../src/components/doctor/doctor-care.ts';
import { LOST, start } from './care.ts';
import { $, $$, clean, frames, LAPTOP, PHONE, shown, size, text } from './helpers.ts';

const rows = (): HTMLAnchorElement[] => $$<HTMLAnchorElement>('[data-problem]');
const standing = (): string[] => $$('.dcare-panel').filter((p) => shown($('.pc-h', p))).map((p) => p.dataset.panel!);
const selected = (): string[] => rows().filter((r) => r.getAttribute('aria-selected') === 'true').map((r) => r.dataset.problem!);
const id = (i: number): string => rows().at(i)!.dataset.problem!;

afterEach(() => { $$<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()); clean(); });

describe('on a laptop', () => {
  test('the first problem’s card stands open, and the list says it is a list of tabs', async () => {
    await start(LAPTOP);
    expect(rows().length).toBeGreaterThan(5);
    expect(standing()).toEqual([id(0)]);
    expect($('[data-dcare-list]').getAttribute('role')).toBe('tablist');
    expect(selected()).toEqual([id(0)]);
    rows().forEach((r) => { const panel = document.getElementById(r.getAttribute('aria-controls')!)!; expect(panel.getAttribute('role')).toBe('tabpanel'); expect(panel.getAttribute('aria-labelledby')).toBe(r.id); });
  });

  test('a click changes the card and names it; the address stays', async () => {
    await start(LAPTOP);
    await userEvent.click(rows()[3]!);
    expect(standing()).toEqual([id(3)]);
    expect(selected()).toEqual([id(3)]);
    expect(location.hash).toBe('');
    expect(text($('.dcare-panel[data-open] .pc-h'))).toBe(text(rows()[3]!));
    await userEvent.click(rows()[3]!);
    expect(standing()).toEqual([id(3)]);
  });

  test('changing one’s mind quickly ends with the last one alone', async () => {
    await start(LAPTOP);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const i of [1, 2, 1]) await userEvent.click(rows()[i]!);
    expect(standing()).toEqual([id(1)]);
    expect($(`[data-panel="${id(1)}"]`).hasAttribute('data-out')).toBe(false);
    vi.advanceTimersByTime(200);
    expect($$('[data-out]')).toEqual([]);
  });

  test('the keyboard: one stop for Tab, arrows go round, Home and End', async () => {
    await start(LAPTOP);
    expect(rows().filter((r) => r.tabIndex === 0)).toHaveLength(1);
    rows()[0]!.focus();
    for (const [key, at] of [['{ArrowDown}', 1], ['{ArrowUp}', 0], ['{ArrowUp}', -1], ['{ArrowDown}', 0], ['{End}', -1], ['{Home}', 0]] as const) {
      await userEvent.keyboard(key);
      expect(document.activeElement, key).toBe(rows().at(at));
      expect(standing(), key).toEqual([id(at)]);
    }
    await userEvent.keyboard('a');
    expect(standing()).toEqual([id(0)]);
  });

  test('a picture that is late, or lost, never keeps its card away', async () => {
    const root = await start(LAPTOP, { picture: LOST });
    await userEvent.hover(rows()[2]!);
    await userEvent.click(rows()[2]!);
    expect(shown($('.dcare-panel[data-open] .pc-about'))).toBe(true);
    await vi.waitFor(() => expect($$('[data-wait]', root)).toEqual([]));
  });

  test('a click meant for a new tab is left to the browser', async () => {
    await start(LAPTOP);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    window.addEventListener('click', (e) => { expect(e.defaultPrevented).toBe(false); e.preventDefault(); }, { once: true });
    rows()[2]!.dispatchEvent(click);
    expect(standing()).toEqual([id(0)]);
  });

  test('set up twice, it still answers once', async () => {
    const root = await start(LAPTOP);
    setupCare(root);
    await userEvent.click(rows()[1]!);
    expect(standing()).toEqual([id(1)]);
  });
});

describe('on a phone', () => {
  const sheet = (): HTMLDialogElement => $('[data-oc-card]');

  test('a tap opens the sheet of that problem; Escape closes it and the focus is back on its row', async () => {
    await start(PHONE, { path: '/hi', role: 'gynaecologist' });
    expect($('[data-dcare-list]').getAttribute('role')).toBe('list');
    expect(rows()[1]!.getAttribute('aria-haspopup')).toBe('dialog');
    await userEvent.click(rows()[1]!);
    await vi.waitFor(() => expect(sheet().matches(':modal')).toBe(true));
    expect(text($('.pc-h', sheet()))).toBe(text(rows()[1]!));
    expect(rows()[1]!.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(sheet().open).toBe(false));
    await vi.waitFor(() => expect(document.activeElement).toBe(rows()[1]));
  });

  test('turned wide the rows are tabs again, and back', async () => {
    await start(PHONE);
    await size(LAPTOP);
    await vi.waitFor(() => expect($('[data-dcare-list]').getAttribute('role')).toBe('tablist'));
    await frames();
    expect(rows().some((r) => r.hasAttribute('aria-haspopup'))).toBe(false);
    await size(PHONE);
    await vi.waitFor(() => expect($('[data-dcare-list]').getAttribute('role')).toBe('list'));
    expect(rows()[0]!.hasAttribute('aria-selected')).toBe(false);
    rows()[0]!.focus();
    await userEvent.keyboard('{ArrowDown}');
    await frames();
    expect(document.activeElement).toBe(rows()[0]);
  });
});
