/* article-contents.ts — which heading of an article is being read (ArticleContents.astro): the last one whose top has passed a
   line a third down the screen. The places are measured once and again when the sheet's height changes, never while scrolling.
   The face goes to its row in 220 ms; in a fast flick it simply moves on from where it is. Where the figure's board, which is
   wider than the sheet, passes over the column, its rows step back one by one (data-under), so no link lies half under it. */
export function setupArticleContents(stay: HTMLElement): void {
  const links = [...stay.querySelectorAll<HTMLAnchorElement>('[data-lc-to]')];
  const heads = links.map((a) => document.getElementById(a.dataset.lcTo!));
  const list = stay.querySelector<HTMLElement>('[data-lc-list]'), face = list?.firstElementChild as HTMLElement | null;
  const lane = stay.parentElement, sheet = lane?.parentElement, board = sheet?.querySelector<HTMLElement>('[data-board]');
  if (!list || !face || !lane || !sheet || heads.some((h) => !h)) return;

  const rows = [...stay.querySelectorAll<HTMLElement>('[data-lc-row]')];
  let tops: number[] = [], spots: Array<[number, number]> = [], rail = { top: 0, bottom: 0, height: 0, stick: 0 }, over = { top: 0, bottom: 0 }, at = -1, tick = 0;
  const place = (): void => {
    const a = links[at];
    if (!a) return;
    face.style.setProperty('--y', `${a.offsetTop}px`);
    face.style.setProperty('--h', `${a.offsetHeight}px`);
  };
  const read = (): void => {
    tick = 0;
    if (!spots.length) return;                 // scrolled before the first measuring, which reads as its last act
    const y = window.scrollY, line = y + window.innerHeight * 0.34;
    let now = 0;
    tops.forEach((t, i) => { if (t <= line) now = i; });
    if (now !== at) {
      const first = at < 0;
      links[at]?.removeAttribute('aria-current');
      at = now;
      links[at]!.setAttribute('aria-current', 'true');
      place();
      stay.dataset.now = '';
      if (first) requestAnimationFrame(() => { stay.dataset.moves = ''; });
    }
    const top = Math.min(Math.max(rail.top, y + rail.stick), rail.bottom - rail.height);
    const under = (from: number, to: number): boolean => !!board && over.top < top + to + 10 && over.bottom > top + from - 10;
    rows.forEach((r, i) => r.toggleAttribute('data-under', under(...spots[i]!)));
    face.toggleAttribute('data-under', links[at]!.closest('[data-lc-row]')!.hasAttribute('data-under'));
  };
  const measure = (): void => {
    if (!lane.offsetWidth) return;
    const y = window.scrollY, box = (el: Element) => { const r = el.getBoundingClientRect(); return { top: r.top + y, bottom: r.bottom + y }; };
    tops = heads.map((h) => box(h!).top);
    rail = { ...box(lane), height: stay.offsetHeight, stick: getComputedStyle(stay).position === 'sticky' ? parseFloat(getComputedStyle(stay).top) || 0 : -1e6 };
    if (board) over = box(board);
    const from = stay.getBoundingClientRect().top;
    spots = rows.map((r) => { const b = r.getBoundingClientRect(); return [b.top - from, b.bottom - from]; });
    delete stay.dataset.moves;
    place();
    requestAnimationFrame(() => { stay.dataset.moves = ''; });
    read();
  };
  new ResizeObserver(measure).observe(sheet);
  new ResizeObserver(measure).observe(stay);
  window.addEventListener('load', measure, { once: true });
  window.addEventListener('scroll', () => { if (!tick && lane.offsetWidth) tick = requestAnimationFrame(read); }, { passive: true });
}
