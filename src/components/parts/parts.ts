/* parts.ts — the small behaviours of the parts on every page (loaded once by SiteFrame.astro). Everything here
   follows the weight rules (S3 common brief): no scroll handlers, no layout reads in a frame loop, nothing written on
   html, body or a section per frame; only transform and opacity animate.
     - the header: "scrolled" from an IntersectionObserver on a sentinel at the top of the page; "over art" from an
       IntersectionObserver whose root is the header's own 72 px strip, watching the art and the coloured bands
       (glass only there; solid paper over the plain ground). Two classes on the header, changed only when they flip.
     - the lens: slides to the item under the pointer or the keyboard (rectangles cached on entering the bar and on
       resize; the width is set once per item, the move plays as a transform from the last item's place and size).
     - popovers (door menus, Our doctors, Display): aria-expanded kept on their buttons; where the browser has no anchor
       positioning, the panel's top is set once when it opens.
     - the menu sheet: opened with showModal() where the browser lacks invoker commands; a press on the dim area closes it
       where the browser lacks closedby="any".
     - the notice strip: closed for this visit (sessionStorage). */

import { sync } from '../../scripts/theme';

const root = document.documentElement;

/* a closed panel's content waits in <template data-sf-lazy> (Lazy.astro) until the panel first opens */
function fill(panel: Element): void {
  const tpl = panel.querySelector<HTMLTemplateElement>('template[data-sf-lazy]');
  if (!tpl) return;
  const holder = tpl.parentElement!;
  tpl.replaceWith(tpl.content);
  holder.querySelectorAll(':scope > noscript').forEach((n) => n.remove());
  sync(holder);   // the Display controls show the current settings
}

/* ---------- header: scrolled and over-art ---------- */
function setupHeader(): void {
  const head = document.querySelector<HTMLElement>('[data-sf-head]');
  const sentinel = document.querySelector<HTMLElement>('[data-sf-sentinel]');
  if (!head || !sentinel) return;
  new IntersectionObserver(([e]) => { if (e) head.classList.toggle('is-scrolled', !e.isIntersecting); }).observe(sentinel);

  const under = new Set<Element>();
  let io: IntersectionObserver | null = null;
  const watch = (): void => {
    io?.disconnect();
    under.clear();
    head.classList.remove('is-over-art');
    if (window.matchMedia('(max-width: 720px)').matches) return;   // phones: the header scrolls away, no glass
    const strip = 72;
    io = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) under.add(e.target); else under.delete(e.target); }
      const over = under.size > 0;
      if (head.classList.contains('is-over-art') !== over) head.classList.toggle('is-over-art', over);
    }, { rootMargin: `0px 0px ${-(window.innerHeight - strip)}px 0px` });
    document.querySelectorAll('.band--deep, .band--recessed, [data-art], [data-header-glass]').forEach((el) => {
      if (!head.contains(el) && !el.closest('[popover], dialog')) io!.observe(el);
    });
  };
  watch();
  let t = 0;
  window.addEventListener('resize', () => { window.clearTimeout(t); t = window.setTimeout(watch, 200); });
}

/* ---------- the lens ---------- */
function setupLens(): void {
  const nav = document.querySelector<HTMLElement>('[data-sf-nav]');
  const lens = nav?.querySelector<HTMLElement>('[data-sf-lens]');
  if (!nav || !lens) return;
  const items = Array.from(nav.querySelectorAll<HTMLElement>('.sf-nav-i'));
  let rects = new Map<HTMLElement, { x: number; w: number }>();
  let fresh = false;
  let current: { x: number; w: number } | null = null;
  let lit: HTMLElement | null = null;
  const measure = (): void => {
    const base = nav.getBoundingClientRect();
    rects = new Map(items.map((el) => { const r = el.getBoundingClientRect(); return [el, { x: r.left - base.left, w: r.width }]; }));
    fresh = true;
  };
  new ResizeObserver(() => { fresh = false; }).observe(nav);
  const reduce = (): boolean => root.dataset.motion === 'reduce';

  const moveTo = (el: HTMLElement): void => {
    if (!fresh) measure();
    const r = rects.get(el);
    if (!r) return;
    lit?.classList.remove('is-lensed');
    el.classList.add('is-lensed');
    lit = el;
    if (current && current.x === r.x && current.w === r.w && lens.classList.contains('is-on')) return;
    lens.style.width = `${r.w}px`;
    if (!current || !lens.classList.contains('is-on') || reduce()) {
      lens.style.transition = 'none';
      lens.style.transform = `translateX(${r.x}px)`;
      current = r;
      requestAnimationFrame(() => { lens.style.transition = ''; lens.classList.add('is-on'); });
      return;
    }
    /* play from the last item's place and size to this one (FLIP): transform only */
    const from = current;
    lens.style.transition = 'none';
    lens.style.transform = `translateX(${from.x}px) scaleX(${from.w / r.w})`;
    current = r;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      lens.style.transition = '';
      lens.style.transform = `translateX(${r.x}px)`;
    }));
  };
  const off = (): void => {
    if (nav.querySelector('.sf-nav-i:focus-visible')) return;
    lens.classList.remove('is-on');
    lit?.classList.remove('is-lensed');
    lit = null;
  };
  nav.addEventListener('pointerenter', () => { if (!fresh) measure(); });
  nav.addEventListener('pointerover', (e) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('.sf-nav-i') : null;
    if (el && nav.contains(el)) moveTo(el);
  });
  nav.addEventListener('pointerleave', off);
  nav.addEventListener('focusin', (e) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('.sf-nav-i') : null;
    if (el && el.matches(':focus-visible')) moveTo(el);
  });
  nav.addEventListener('focusout', () => { requestAnimationFrame(() => { if (!nav.contains(document.activeElement) || !document.activeElement?.matches('.sf-nav-i')) { lens.classList.remove('is-on'); lit?.classList.remove('is-lensed'); lit = null; } }); });
}

/* ---------- popovers: aria-expanded, and a top for browsers without anchor positioning ---------- */
function setupPopovers(): void {
  const anchors = CSS.supports('anchor-name: --a');
  document.querySelectorAll<HTMLElement>('.sf-pop[popover]').forEach((pop) => {
    const buttons = Array.from(document.querySelectorAll<HTMLElement>(`[popovertarget="${pop.id}"]`));
    buttons.forEach((b) => b.setAttribute('aria-expanded', 'false'));
    pop.addEventListener('beforetoggle', (e) => {
      const open = (e as ToggleEvent).newState === 'open';
      if (open) fill(pop);
      if (open && !anchors) {
        const bar = document.querySelector<HTMLElement>('.sf-head-in');
        if (bar) pop.style.setProperty('--sf-pop-top', `${Math.round(bar.getBoundingClientRect().bottom)}px`);
      }
    });
    pop.addEventListener('toggle', (e) => {
      const open = (e as ToggleEvent).newState === 'open';
      buttons.forEach((b) => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
    });
  });
  /* a door menu closes when the visitor follows one of its links to a place on the same page */
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    const pop = a?.closest<HTMLElement>('.sf-pop[popover]');
    if (pop && a && a.getAttribute('href')?.startsWith('#')) pop.hidePopover();
  });
}

/* ---------- the menu sheet ---------- */
function setupSheet(): void {
  const sheet = document.querySelector<HTMLDialogElement>('[data-sf-sheet]');
  if (!sheet) return;
  const commands = 'command' in HTMLButtonElement.prototype;
  const body = (): void => { const b = sheet.querySelector('[data-sf-sheet-body]'); if (b) fill(b); };
  sheet.addEventListener('command', body);
  sheet.addEventListener('beforetoggle', body);
  if (!commands) {
    document.querySelectorAll<HTMLElement>('[data-sf-menu-open]').forEach((b) => b.addEventListener('click', () => { body(); sheet.showModal(); }));
    sheet.querySelectorAll<HTMLElement>('[data-sf-sheet-close]').forEach((b) => b.addEventListener('click', () => sheet.close()));
  }
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  }
  /* a link inside the sheet to a place on this page closes it */
  sheet.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    if (a && a.getAttribute('href')?.startsWith('#')) sheet.close();
  });
  /* the sheet belongs to narrower screens: close it if the window grows past them */
  window.matchMedia('(min-width: 1360px)').addEventListener('change', (m) => { if (m.matches && sheet.open && root.dataset.textSize !== 'large') sheet.close(); });
}

/* ---------- the notice strip ---------- */
function setupNotice(): void {
  const strip = document.getElementById('sf-notice');
  strip?.querySelector('[data-notice-close]')?.addEventListener('click', () => {
    try { sessionStorage.setItem('site.notice', strip.dataset.notice ?? ''); } catch { /* storage blocked: closed for this page only */ }
    strip.remove();
    document.getElementById('main')?.focus({ preventScroll: true });
  });
}

function start(): void {
  setupHeader();
  setupLens();
  setupPopovers();
  setupSheet();
  setupNotice();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
