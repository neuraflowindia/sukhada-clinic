/* loader.ts — the booking panel's loader (well under 3 KB). Every Book control is a real link to /book (?doctor=…);
   this only watches for intent. On the first pointer-down or keyboard focus on a Book control it starts importing the
   Preact island (island.tsx) and its styles (panel.css); a click then opens the panel over the page instead of leaving it. A click with Ctrl, ⌘,
   Shift, Alt or the middle button, or any failure to load, simply follows the link.
   A Book control is any link marked data-book, or any link to this language's /book address (so sections need no
   extra attribute). The doctor comes from data-book="physician|gynaecologist" or the link's ?doctor= value;
   data-book-for="other" on it opens the panel with "Someone else" chosen ("Book for your parent"). */

import panelCss from './panel.css?url';

type Island = typeof import('./island');
let island: Promise<Island> | null = null;

function bookPath(): string {
  try {
    return (JSON.parse(document.getElementById('bk-data')?.textContent ?? '{}') as { bookPath?: string }).bookPath ?? '/book';
  } catch {
    return '/book';
  }
}
const path = bookPath();

function control(t: EventTarget | null): HTMLAnchorElement | null {
  const a = t instanceof Element ? t.closest('a') : null;
  if (!a || !a.href) return null;
  if (a.hasAttribute('data-book')) return a;
  try {
    return new URL(a.href, location.href).pathname === path ? a : null;
  } catch {
    return null;
  }
}

/** The panel's styles; the panel opens only once they are in. */
function styles(): Promise<void> {
  return new Promise((done, failed) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = panelCss;
    link.onload = () => done();
    link.onerror = () => { link.remove(); failed(new Error('booking styles')); };
    document.head.append(link);
  });
}

function load(): Promise<Island> {
  island ??= Promise.all([import('./island'), styles()]).then(([m]) => m);
  return island;
}

function doctorOf(a: HTMLAnchorElement): string | null {
  const d = a.getAttribute('data-book');
  if (d === 'physician' || d === 'gynaecologist') return d;
  try {
    return new URL(a.href, location.href).searchParams.get('doctor');
  } catch {
    return null;
  }
}

const intent = (e: Event): void => { if (control(e.target)) void load().catch(() => { island = null; }); };
document.addEventListener('pointerdown', intent, { capture: true, passive: true });
document.addEventListener('focusin', intent, { capture: true });

document.addEventListener('click', (e) => {
  const a = control(e.target);
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  load().then(
    (m) => m.openBooking(doctorOf(a), a, a.dataset.bookFor === 'other'),
    () => { island = null; location.href = a.href; },
  );
});
