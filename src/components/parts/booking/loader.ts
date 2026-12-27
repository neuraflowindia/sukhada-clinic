/* loader.ts — the booking panel's loader (well under 3 KB). Every Book control is a real link to /book (?doctor=…); this
   only watches for intent. At the first touch or keyboard focus on one it fetches the panel (island.tsx), its styles and its
   words (/booking-data/<language>.json) together, and asks the booking system for the free times; the click then opens the
   panel over the page instead of leaving it. A click with Ctrl, ⌘, Shift, Alt or the middle button, or any failure to
   load, simply follows the link.
   A Book control is any link marked data-book, or any link to this language's /book address (so sections need no extra
   attribute). The doctor comes from data-book="physician|gynaecologist" or the link's ?doctor= value; data-book-for="other"
   opens the booking for someone else; the link's ?checkup= value names a check-up, whose name and price then stand in the
   note; ?visit=video opens it on a video visit, ?day=2026-12-30 (data-book-day in the
   week's calendar) on that day. */

import panelCss from './panel.css?url';
import type { Panels } from './island';
import type { BookingData, Role } from './types';

const mount = document.querySelector<HTMLElement>('[data-bk-path]');
const path = mount?.dataset.bkPath ?? '/book';
const source = mount?.dataset.bkData ?? '';
let panels: Promise<Panels> | null = null;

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
const words = (): Promise<BookingData> => fetch(source).then((r) => { if (!r.ok) throw new Error('booking words'); return r.json() as Promise<BookingData>; });

function load(role: Role | null): Promise<Panels> {
  panels ??= Promise.all([import('./island'), words(), styles()]).then(([m, data]) => {
    const p = m.setup(data);
    p.warm(role);
    return p;
  });
  return panels;
}

function asked(a: HTMLAnchorElement, name: string): string | null {
  try { return new URL(a.href, location.href).searchParams.get(name); } catch { return null; }
}
function doctorOf(a: HTMLAnchorElement): Role | null {
  const d = a.getAttribute('data-book') || asked(a, 'doctor');
  return d === 'physician' || d === 'gynaecologist' ? d : null;
}

const intent = (e: Event): void => { const a = control(e.target); if (a) load(doctorOf(a)).catch(() => { panels = null; }); };
document.addEventListener('pointerdown', intent, { capture: true, passive: true });
document.addEventListener('focusin', intent, { capture: true });

document.addEventListener('click', (e) => {
  const a = control(e.target);
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  load(doctorOf(a)).then(
    (p) => p.open(doctorOf(a), a, a.dataset.bookFor === 'other', asked(a, 'checkup'), { video: (asked(a, 'visit') ?? a.dataset.bookVisit) === 'video', day: asked(a, 'day') ?? a.dataset.bookDay ?? null }),
    () => { panels = null; location.href = a.href; },
  );
});
