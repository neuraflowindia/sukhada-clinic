/* loader.ts — the booking panel's loader (well under 3 KB). Every Book control is a real link to /book (?doctor=…);
   this only watches for intent. On the first pointer-down or keyboard focus on a Book control it starts importing the
   Preact island (island.tsx); a click then opens the panel over the page instead of leaving it. A click with Ctrl, ⌘,
   Shift, Alt or the middle button, or any failure to load, simply follows the link.
   A Book control is any link marked data-book, or any link to this language's /book address (so sections need no
   extra attribute). The doctor comes from data-book="physician|gynaecologist" or the link's ?doctor= value. */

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

function load(): Promise<Island> {
  island ??= import('./island');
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
    (m) => m.openBooking(doctorOf(a), a),
    () => { island = null; location.href = a.href; },
  );
});
