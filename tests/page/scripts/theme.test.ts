import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { device, paint, root, show } from '../figures/helpers';
import { setSound, setTheme, settings, setupSettings } from '../../../src/scripts/theme';

const head = document.head;
head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#FAF7F2"><meta name="color-scheme" content="light">');
const meta = (name: string): string => head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)!.content;
const controls = `<div>
  <button type="button" role="switch" aria-checked="false" data-theme-toggle>Night</button>
  <button type="button" data-theme-set="day">Day look</button><button type="button" data-theme-set="night">Night look</button>
  <button type="button" data-text-size-set="normal">Usual letters</button><button type="button" data-text-size-set="large">Large letters</button>
  <button type="button" role="switch" aria-checked="false" data-sound-toggle><span>Sound</span></button>
  <button type="button" data-theme-set="purple">Nothing</button>
</div>`;
const button = (name: string) => page.getByRole('button', { name, exact: true });
const lever = (name: string) => page.getByRole('switch', { name, exact: true });

beforeEach(async () => { localStorage.setItem('site.theme', 'day'); await device(); show(controls); setupSettings(); });
afterEach(async () => { root.removeAttribute('data-theme-forced'); await paint(); document.body.replaceChildren(); localStorage.clear(); });

test('Night turns the page dark, is remembered, and every control says so', async () => {
  const told = vi.fn();
  document.addEventListener('site:settings', told, { once: true });
  await userEvent.click(lever('Night'));
  await expect.poll(() => root.dataset.theme).toBe('night');
  await expect.element(lever('Night')).toBeChecked();
  await expect.element(button('Night look')).toHaveAttribute('aria-pressed', 'true');
  await expect.element(button('Day look')).toHaveAttribute('aria-pressed', 'false');
  expect(localStorage.getItem('site.theme')).toBe('night');
  expect([meta('theme-color'), meta('color-scheme')]).toEqual(['#14182A', 'dark']);
  expect((told.mock.calls[0]![0] as CustomEvent).detail).toMatchObject({ theme: 'night', textSize: 'normal', sound: false });
  await userEvent.click(lever('Night'));
  await expect.poll(() => root.dataset.theme).toBe('day');
  expect([meta('theme-color'), meta('color-scheme')]).toEqual(['#FAF7F2', 'light']);
});

test('the keyboard changes the look as well', async () => {
  button('Night look').element().focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => root.dataset.theme).toBe('night');
  await userEvent.keyboard('{Enter}');                     // the look that is on already stays
  expect(settings.theme).toBe('night');
});

test('the change of look cross-fades, except where the device asks for less motion', async () => {
  const fade = vi.spyOn(document, 'startViewTransition');
  await userEvent.click(button('Night look'));
  expect(fade).toHaveBeenCalledTimes(1);
  await fade.mock.results[0]!.value.finished;
  await expect.poll(() => root.classList.contains('is-theme-swap')).toBe(false);
  await device({ reduce: true });
  await userEvent.click(button('Day look'));
  expect(fade).toHaveBeenCalledTimes(1);
  expect(root.dataset.theme).toBe('day');
});

test('large letters are remembered and can be put back', async () => {
  await userEvent.click(button('Large letters'));
  expect(root.dataset.textSize).toBe('large');
  expect(localStorage.getItem('site.textSize')).toBe('large');
  await expect.element(button('Large letters')).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(button('Usual letters'));
  expect(settings.textSize).toBe('normal');
  expect(localStorage.getItem('site.textSize')).toBe('normal');
});

test('sound goes on and off, also by a press on the words inside the switch', async () => {
  await userEvent.click(page.getByText('Sound'));
  expect(settings.sound).toBe(true);
  await expect.element(lever('Sound')).toBeChecked();
  expect(localStorage.getItem('site.sound')).toBe('on');
  setSound(false);
  await expect.element(lever('Sound')).not.toBeChecked();
});

test('with storage refused the choice holds for this visit', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('refused', 'SecurityError'); });
  await userEvent.click(button('Night look'));
  await userEvent.click(button('Large letters'));
  await expect.poll(() => root.dataset.theme).toBe('night');
  expect(root.dataset.textSize).toBe('large');
});

test('a page with a fixed look cannot be changed', async () => {
  root.setAttribute('data-theme-forced', 'day');
  await userEvent.click(button('Night look'));
  expect(root.dataset.theme).toBe('day');
  expect(localStorage.getItem('site.theme')).toBe('day');
});

test('a choice made in another tab is followed here, without being saved twice', () => {
  const save = vi.spyOn(Storage.prototype, 'setItem');
  const other = (key: string, newValue: string): boolean => window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  other('site.theme', 'night'); other('site.textSize', 'large');
  expect([root.dataset.theme, root.dataset.textSize]).toEqual(['night', 'large']);
  other('site.theme', 'purple'); other('site.textSize', 'huge'); other('site.lang', 'hi');
  expect([root.dataset.theme, root.dataset.textSize]).toEqual(['night', 'large']);
  expect(save).not.toHaveBeenCalled();
});

test('a control without a real choice, and a press beside the controls, change nothing', async () => {
  await userEvent.click(button('Nothing'));
  document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(root.dataset.theme).toBe('day');
  setTheme('day');
  expect(root.dataset.theme).toBe('day');
});
