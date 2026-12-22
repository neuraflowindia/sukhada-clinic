/* condition-contents.ts — which problem is being read (chunk 08 plan §4.2, §6 timelines C and L). The one whose top has
   passed a line a little above the middle of the screen; an IntersectionObserver on a strip there says when that changes, so
   nothing is measured while scrolling. The face goes to its row in 220 ms; during a fast flick it simply jumps on, since
   each change starts from where it is. On phones the same change writes the name on the slim bar.
   Arriving at a problem from a link: its name's ground warms once (.is-here), so the eye lands. */
import { env } from '../../scripts/env';

export function setupContents(nav: HTMLElement): void {
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('[data-cnc-to]')];
  const parts = links.map((a) => document.getElementById(a.dataset.cncTo!)).filter((x): x is HTMLElement => !!x);
  const face = nav.querySelector<HTMLElement>('[data-cnc-face]'), list = nav.querySelector<HTMLElement>('[data-cnc-list]');
  const bar = nav.querySelector<HTMLButtonElement>('[data-cnc-bar]'), now = nav.querySelector<HTMLElement>('[data-cnc-now]');
  if (!parts.length || !face || !list || !bar || !now) return;

  let at = '';
  const place = (): void => {
    const a = links.find((x) => x.dataset.cncTo === at);
    if (!a) return;
    face.style.setProperty('--y', `${a.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop}px`);
    face.style.setProperty('--h', `${a.offsetHeight}px`);
  };
  const read = (id: string): void => {
    if (id === at) return;
    const had = at;
    at = id;
    links.forEach((a) => (a.dataset.cncTo === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    now.textContent = links.find((a) => a.dataset.cncTo === id)?.textContent ?? '';
    place();
    nav.dataset.now = id;
    if (had) requestAnimationFrame(() => { nav.dataset.moves = ''; });
  };
  /* above the first problem the first one is named; between two, the one before stays */
  read(parts[0]!.id);
  const inView = new Set<Element>();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
    const top = parts.filter((p) => inView.has(p)).pop();
    if (top) read(top.id);
  }, { rootMargin: '-45% 0px -54% 0px' });
  parts.forEach((p) => io.observe(p));
  new ResizeObserver(() => { delete nav.dataset.moves; place(); }).observe(list);

  /* ---------- the slim bar's list ---------- */
  const open = (yes: boolean, back = false): void => {
    nav.toggleAttribute('data-open', yes);
    bar.setAttribute('aria-expanded', String(yes));
    if (!yes && back) bar.focus({ preventScroll: true });
  };
  bar.addEventListener('click', () => open(!nav.hasAttribute('data-open')));
  nav.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.hasAttribute('data-open')) { e.stopPropagation(); open(false, true); } });
  document.addEventListener('pointerdown', (e) => { if (nav.hasAttribute('data-open') && !nav.contains(e.target as Node)) open(false); });
  nav.addEventListener('focusout', (e) => { if (e.relatedTarget && !nav.contains(e.relatedTarget as Node)) open(false); });
  links.forEach((a) => a.addEventListener('click', () => open(false)));

  /* ---------- timeline L: arriving at a problem ---------- */
  const land = (): void => {
    const part = parts.find((p) => p.id === decodeURIComponent(location.hash.slice(1)));
    if (!part || env.reduce) return;
    part.classList.remove('is-here');
    void part.offsetWidth;
    part.classList.add('is-here');
    part.addEventListener('animationend', () => part.classList.remove('is-here'), { once: true });
  };
  window.addEventListener('hashchange', land);
  links.forEach((a) => a.addEventListener('click', () => { if (a.hash === location.hash) land(); }));
  if (location.hash) land();
}
