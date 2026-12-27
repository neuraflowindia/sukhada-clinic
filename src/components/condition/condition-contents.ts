/* condition-contents.ts — which problem is being read (chunk 08 plan §4.2, §6 timelines C and L). The one whose top has
   passed a line a little above the middle of the screen; an IntersectionObserver on a strip there says when that changes, so
   nothing is measured while a problem is being read. The face goes to its row in 220 ms; during a fast flick it simply jumps on, since
   each change starts from where it is. On phones the same change writes the name on the slim bar; on a page of closed rows
   (condition-rows.ts) only while an open one is being read, otherwise the bar carries its own label.
   Arriving at a problem from a link: its name's ground warms once (.is-here), so the eye lands. */
import { env } from '../../scripts/env';

export function setupContents(nav: HTMLElement): void {
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('[data-cnc-to]')];
  const parts = links.map((a) => document.getElementById(a.dataset.cncTo!)).filter((x): x is HTMLElement => !!x);
  const face = nav.querySelector<HTMLElement>('[data-cnc-face]'), list = nav.querySelector<HTMLElement>('[data-cnc-list]');
  const bar = nav.querySelector<HTMLButtonElement>('[data-cnc-bar]'), now = nav.querySelector<HTMLElement>('[data-cnc-now]');
  if (!parts.length || !face || !list || !bar || !now) return;

  const phone = window.matchMedia('(max-width: 720px)'), label = now.textContent ?? '';
  const inView = new Set<Element>();
  let at = '';
  /** the name of the one being read, marked in the list and written on the slim bar */
  const say = (): void => {
    const rows = phone.matches && parts[0]!.matches('[data-cnp]');
    const here = rows ? parts.find((p) => p.hasAttribute('data-open') && inView.has(p))?.id : at;
    links.forEach((a) => (a.dataset.cncTo === here ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    now.textContent = links.find((a) => a.dataset.cncTo === here)?.textContent || label;
    now.previousElementSibling?.toggleAttribute('hidden', !here);
  };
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
    say();
    place();
    nav.dataset.now = id;
    if (had) requestAnimationFrame(() => { nav.dataset.moves = ''; });
  };
  /* the line a part's top has to pass, in % of the screen's height; a page of short parts sets a higher one, so the part a
     link leads to is the one marked (data-cnc-line; the policy pages: 22) */
  const lineAt = Number(nav.dataset.cncLine ?? 45);
  /* above the first problem the first one is named; between two, the one before */
  read(parts[0]!.id);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)));
    /* nothing on the line (between two, or a jump to the top or the end of the page): the last one that has passed it */
    const line = window.innerHeight * lineAt / 100;
    const top = parts.filter((p) => inView.has(p)).pop() ?? parts.filter((p) => p.getBoundingClientRect().top < line).pop() ?? parts[0]!;
    read(top.id);
    say();
  }, { rootMargin: `-${lineAt}% 0px -${99 - lineAt}% 0px` });
  parts.forEach((p) => io.observe(p));
  new ResizeObserver(() => { delete nav.dataset.moves; place(); }).observe(list);
  document.addEventListener('condition:row', say);
  phone.addEventListener('change', say);

  /* phones: the slim bar comes when the first heading has gone by; before that the rows are the list. The strip watched reaches far
     below the screen, so a jump from deep in the page back to the top is noticed too */
  const head = document.querySelector('.cn-title');
  if (head) new IntersectionObserver((list) => nav.toggleAttribute('data-rest', list[list.length - 1]!.isIntersecting), { rootMargin: '0px 0px 100000px 0px' }).observe(head);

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
  list.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => open(false)));

  /* ---------- timeline L: arriving at a problem ---------- */
  const land = (): void => {
    const to = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const part = parts.find((p) => p === to) ?? to?.closest<HTMLElement>('.cnp-more > [id]');   // a problem, or a tool inside one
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
