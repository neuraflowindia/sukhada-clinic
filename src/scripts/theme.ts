/* theme.ts — the visitor's settings: Day / Night, text size (A · A+) and sound, remembered on the visitor's device
   (storage keys site.theme, site.textSize, site.sound). The first paint is already right: Base.astro's inline script
   sets html[data-theme], [data-text-size] and [data-sound] before anything is drawn. This module keeps the controls
   and the page in step afterwards. Controls are wired through data attributes, so any part can carry them:
     data-theme-toggle               a switch (role="switch"); aria-checked="true" means night
     data-theme-set="day|night"      a segmented choice; aria-pressed on the current one
     data-text-size-set="normal|large"   aria-pressed on the current one
     data-sound-toggle               a switch; aria-checked; shown only while the practice has switched sound on
   Until the visitor chooses, the look follows their clock as read at page load (Night 19:00–05:59, Day otherwise;
   D-044); the device's dark setting no longer decides. A choice made here is remembered and wins over the clock.
   Switching the look cross-fades in 300 ms through the View Transitions API where the browser has it (instant
   elsewhere, and under the device's reduced-motion setting). A page with a forced theme (html[data-theme-forced],
   from Base.astro's theme prop) ignores all of this. Every change fires 'site:settings'. */
import { root, store, KEYS, $$ } from './env';

export type Theme = 'day' | 'night';
export type TextSize = 'normal' | 'large';

const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const forced = (): boolean => root.hasAttribute('data-theme-forced');

export const settings = {
  get theme(): Theme { return root.dataset.theme === 'night' ? 'night' : 'day'; },
  get textSize(): TextSize { return root.dataset.textSize === 'large' ? 'large' : 'normal'; },
  get sound(): boolean { return root.dataset.sound === 'on'; },
};

function emit(): void {
  sync();
  document.dispatchEvent(new CustomEvent('site:settings', { detail: { theme: settings.theme, textSize: settings.textSize, sound: settings.sound } }));
}

function applyTheme(t: Theme): void {
  root.dataset.theme = t;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = t === 'night' ? '#14182A' : '#FAF7F2';
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (scheme) scheme.content = t === 'night' ? 'dark' : 'light';
  emit();
}

type VTDocument = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };

export function setTheme(t: Theme, save = true, animate = save): void {
  if (forced()) return;
  if (save) store.set(KEYS.theme, t);
  if (t === settings.theme) { sync(); return; }
  const doc = document as VTDocument;
  if (!animate || mqReduce.matches || typeof doc.startViewTransition !== 'function') { applyTheme(t); return; }
  /* html.is-theme-swap sets the 300 ms cross-fade (base.css) for this swap only */
  root.classList.add('is-theme-swap');
  const vt = doc.startViewTransition(() => applyTheme(t));
  vt.finished.finally(() => root.classList.remove('is-theme-swap'));
}
export function setTextSize(s: TextSize): void {
  root.dataset.textSize = s;
  store.set(KEYS.textSize, s);
  emit();
}
export function setSound(on: boolean): void {
  root.dataset.sound = on ? 'on' : 'off';
  store.set(KEYS.sound, on ? 'on' : 'off');
  emit();
}

/** Brings every control's state in line with the page. */
export function sync(scope: ParentNode = document): void {
  $$('[data-theme-toggle]', scope).forEach((b) => b.setAttribute('aria-checked', settings.theme === 'night' ? 'true' : 'false'));
  $$('[data-theme-set]', scope).forEach((b) => b.setAttribute('aria-pressed', b.dataset.themeSet === settings.theme ? 'true' : 'false'));
  $$('[data-text-size-set]', scope).forEach((b) => b.setAttribute('aria-pressed', b.dataset.textSizeSet === settings.textSize ? 'true' : 'false'));
  $$('[data-sound-toggle]', scope).forEach((b) => b.setAttribute('aria-checked', settings.sound ? 'true' : 'false'));
}

let wired = false;
export function setupSettings(): void {
  sync();
  if (wired) return;
  wired = true;
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-theme-toggle], [data-theme-set], [data-text-size-set], [data-sound-toggle]') : null;
    if (!t) return;
    if (t.hasAttribute('data-theme-toggle')) setTheme(settings.theme === 'night' ? 'day' : 'night');
    else if (t.dataset.themeSet === 'day' || t.dataset.themeSet === 'night') setTheme(t.dataset.themeSet);
    else if (t.dataset.textSizeSet === 'normal' || t.dataset.textSizeSet === 'large') setTextSize(t.dataset.textSizeSet);
    else if (t.hasAttribute('data-sound-toggle')) setSound(!settings.sound);
  });
  /* another tab changed a setting: follow it */
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.theme && (e.newValue === 'day' || e.newValue === 'night')) setTheme(e.newValue, false, false);
    if (e.key === KEYS.textSize && (e.newValue === 'normal' || e.newValue === 'large')) { root.dataset.textSize = e.newValue; emit(); }
  });
}
