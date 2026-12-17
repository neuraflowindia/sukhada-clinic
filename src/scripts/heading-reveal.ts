/* heading-reveal.ts — the heading reveal (direction §17.9). Only section titles marked data-reveal="head" (42 px and
   larger: laptops only; on phones titles are under 42 px), never the hero title, sub-headings or card titles.
   Visible at rest; the reveal runs only if the heading starts below the screen: its lines rise from a mask (700 ms,
   80 ms apart) and the key word (.w-life), shown in ink from the first frame, floods with crimson (500 ms from 300 ms).
   Under 1 s. data-reveal="fade" on body text: opacity only, 240 ms.
   Weight rules (notes/board-lag-diagnosis.md): nothing is measured. Lines come from the markup — a section may write
   its title's lines at build time as <span class="va-line"><span class="va-line-in">…</span></span> (with --i on
   each inner span); a title without them rises as one line (its content wrapped once, unwrapped afterwards). Where a
   title starts is read from the IntersectionObserver entry, never by forcing a layout. */
import { env, $$ } from './env';

function once(el: Element, fn: (en: IntersectionObserverEntry) => void, opts: IntersectionObserverInit): void {
  const io = new IntersectionObserver((list) => {
    const hit = list.find((en) => en.isIntersecting);
    if (hit) { io.disconnect(); fn(hit); }
  }, opts);
  io.observe(el);
}

/** Wraps the heading's content in one line unless it already carries its lines. Returns how to undo it. */
function lines(h: HTMLElement): { count: number; undo(): void } {
  const marked = h.querySelectorAll('.va-line-in');
  if (marked.length) return { count: marked.length, undo() {} };
  const outer = document.createElement('span'); outer.className = 'va-line';
  const inner = document.createElement('span'); inner.className = 'va-line-in';
  outer.appendChild(inner);
  while (h.firstChild) inner.appendChild(h.firstChild);
  h.appendChild(outer);
  return { count: 1, undo() { while (inner.firstChild) h.insertBefore(inner.firstChild, outer); outer.remove(); } };
}

function runHead(h: HTMLElement): void {
  once(h, () => {
    const L = lines(h);
    const life = h.querySelector<HTMLElement>('.w-life');
    if (life && !life.textContent?.includes(' ')) { life.dataset.text = life.textContent ?? ''; life.classList.add('va-life-pre'); }
    h.classList.add('va-head-go');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      h.classList.remove('va-head-pre');
      h.classList.add('va-head-run');
      const total = 700 + 80 * Math.max(0, L.count - 1);
      window.setTimeout(() => h.querySelector('.va-life-pre')?.classList.add('va-life-run'), 300);
      window.setTimeout(() => {
        h.classList.remove('va-head-go', 'va-head-run');
        h.querySelector('.va-life-pre')?.classList.remove('va-life-pre', 'va-life-run');
        L.undo();
      }, Math.max(total, 820) + 60);
    }));
  }, { threshold: 0.6, rootMargin: '0px 0px -18% 0px' });
}

/** Arms every heading and faded paragraph that is still below the screen. Safe to call again (skips armed ones). */
export function setupHeadingReveal(scope: ParentNode = document): void {
  if (env.reduce) return;
  /* armed as it comes within 12% of a screen, and only if it is still below the screen then */
  const arm = (el: HTMLElement, fn: () => void): void => {
    if (el.dataset.revealArmed) return;
    el.dataset.revealArmed = '1';
    once(el, (en) => { if (en.boundingClientRect.top >= window.innerHeight - 4) fn(); }, { rootMargin: '0px 0px 12% 0px' });
  };
  if (env.laptop) {
    $$('[data-reveal="head"]', scope).forEach((h) => {
      if (h.classList.contains('t-display') || h.closest('[data-reveal="none"]')) return;
      arm(h, () => { h.classList.add('va-head-pre'); runHead(h); });
    });
  }
  $$('[data-reveal="fade"]', scope).forEach((el) => {
    arm(el, () => {
      el.classList.add('va-fade-pre');
      once(el, () => { el.classList.add('va-fade-run'); el.classList.remove('va-fade-pre'); }, { threshold: 0.2 });
    });
  });
}
