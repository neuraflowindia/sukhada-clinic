/* condition-rows.ts — phones: each problem is one closed row, and one opens at a time, in its own place.
   Opened by a tap on its row, by any link to it (the list at the top, the sticky contents, another page's link with #),
   and by the browser's own "find in page" (hidden="until-found"). Laptops, tablets and a page without scripts show every
   problem open; the closed look comes from the stylesheet before anything is painted (ConditionProblem.astro).
   The quiet section under the chapters is one more row (`after`).
   Which row is open is kept in this visit's history entry only, so Back and a reload find it again; a tap never
   writes a problem's name into the address (phones are shared in families). */
interface Kept { row: string; y: number }

export function setupRows(body: HTMLElement, after?: HTMLElement | null): void {
  const phone = window.matchMedia('(max-width: 720px)');
  const rows = [...body.querySelectorAll<HTMLElement>('[data-cnp]'), ...(after ? [after] : [])];
  const tapOf = (row: HTMLElement): HTMLElement => row.querySelector<HTMLElement>('[data-cnp-tap]')!;
  /** the problem a link names, or the one that holds what it names (a tool inside it: the instruments in the first screen) */
  const byHash = (hash: string): HTMLElement | undefined => {
    const at = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))?.closest<HTMLElement>('[data-cnp]');
    return at && rows.includes(at) ? at : undefined;
  };
  const kept = (): Kept | undefined => (history.state as { cnp?: Kept } | null)?.cnp;
  let now: HTMLElement | null = null, linked = -1000;

  const draw = (row: HTMLElement, open: boolean): void => {
    row.toggleAttribute('data-open', open);
    tapOf(row).setAttribute('aria-expanded', String(open));
    row.querySelectorAll('[data-cnp-part]').forEach((p) => (open ? p.removeAttribute('hidden') : p.setAttribute('hidden', 'until-found')));
  };
  const show = (row: HTMLElement | null): void => {
    now = row;
    rows.forEach((r) => draw(r, !phone.matches || r === row));
    document.dispatchEvent(new CustomEvent('condition:row'));
  };
  const keep = (): void => history.replaceState({ ...(history.state as object | null), cnp: { row: now?.id ?? '', y: window.scrollY } satisfies Kept }, '');
  /** its name comes to rest under the contents bar; going up, the site's own bar returns above that one */
  const aim = (row: HTMLElement): void => row.style.setProperty('--cnp-land', row.getBoundingClientRect().top < 54 ? '38px' : '-14px');

  rows.forEach((row) => {
    tapOf(row).addEventListener('click', () => {
      const top = (): number => row.getBoundingClientRect().top;
      const was = top();
      show(row === now ? null : row);
      /* a longer row above has just closed: the tapped one stays under the finger */
      if (top() !== was) window.scrollBy({ top: top() - was, behavior: 'instant' });
      if (row === now && (was < 54 || was > window.innerHeight * 0.4)) { aim(row); row.scrollIntoView({ block: 'start' }); }
      keep();
    });
    row.querySelectorAll('[data-cnp-part]').forEach((p) => p.addEventListener('beforematch', () => { show(row); keep(); }));
  });

  /* a link to a problem on this page: open it before the browser measures where to go */
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href*="#"]') : null;
    if (!a || !phone.matches || a.origin !== location.origin || a.pathname !== location.pathname) return;
    linked = performance.now();
    keep();                                      // where the reader was, for Back: the browser notes it only after the rows below have changed
    const row = byHash(a.hash);
    if (!row) return;
    if (row !== now) show(row);
    aim(row);
  }, true);

  /* Back and forward inside the page: the rows first, then the place the reader left (after the browser has put its own) */
  window.addEventListener('popstate', () => {
    if (performance.now() - linked < 400) return;   // the browser says "popstate" for a followed link too
    const k = kept(), row = k ? rows.find((r) => r.id === k.row) ?? null : byHash(location.hash);
    if (row === undefined || !phone.matches) return;
    if (row !== now) show(row);
    if (k) requestAnimationFrame(() => window.setTimeout(() => window.scrollTo({ top: k.y, behavior: 'instant' })));
  });

  /* the other language opens the same problem (parts.ts has just written its own idea of the place) */
  window.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[hreflang]') : null;
    if (!a || !now || !phone.matches || a.hash) return;
    const r = now.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.6 || r.bottom < window.innerHeight * 0.2) return;
    a.hash = now.id;
    try { sessionStorage.removeItem('site.langPlace'); } catch { /* storage blocked */ }
  });

  phone.addEventListener('change', () => show(now));
  const k = kept();
  show((k ? rows.find((r) => r.id === k.row) : byHash(location.hash)) ?? null);
}
