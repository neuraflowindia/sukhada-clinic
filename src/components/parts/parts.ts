/* parts.ts — the small behaviours of the parts on every page (loaded once by SiteFrame.astro). Everything here
   follows the weight rules (S3 common brief): no layout reads in a frame loop, nothing written on html, body or a
   section per frame; only transform and opacity animate. One scroll listener, on phones only and passive: the bar's
   return needs the direction of the scroll, which no observer tells; it reads one number and writes one attribute on
   the header, only when the answer changes.
     - the header: "scrolled" from an IntersectionObserver on a sentinel at the top of the page; "over art" from an
       IntersectionObserver whose root is the header's own 72 px strip, watching the art and the coloured bands
       (glass only there; solid paper over the plain ground). Two classes on the header, changed only when they flip.
     - phones: the bar goes away on the way down and returns on the way up (data-phone; the motion is in SiteHeader).
     - links to a place on a page land on it, whatever is not drawn yet.
     - the language links take the reader's place to the same page in the other language.
     - the folded A+ button (the pill's own buttons are theme.ts's).
     - the lens: slides to the item under the pointer or the keyboard (rectangles cached on entering the bar and on
       resize; the width is set once per item, the move plays as a transform from the last item's place and size).
     - popovers (door menus, the phone's language sheet): aria-expanded kept on their buttons; where the browser has no anchor
       positioning, the panel's place is set once when it opens.
     - the menu sheet: opened with showModal() where the browser lacks invoker commands; a press on the dim area closes it
       where the browser lacks closedby="any".
     - a general Call or WhatsApp button opens the two doctors' numbers where it stands.
     - the notice strip: closed for this visit (sessionStorage). */

import { refreshClock } from '../../lib/clock-client';
import { setTextSize, settings, sync } from '../../scripts/theme';

const root = document.documentElement;

/* a closed panel's content waits in <template data-sf-lazy> (Lazy.astro) until the panel first opens */
function fill(panel: Element): void {
  const tpl = panel.querySelector<HTMLTemplateElement>('template[data-sf-lazy]');
  if (!tpl) return;
  const holder = tpl.parentElement!;
  tpl.replaceWith(tpl.content);
  holder.querySelectorAll(':scope > noscript').forEach((n) => n.remove());
  sync(holder);   // the Display controls show the current settings
  refreshClock();  // and the open-now line is this minute's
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
    if (window.matchMedia('(max-width: 720px)').matches) return;   // phones: always the paper plate, no glass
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

/* ---------- phones: away on the way down, back on the way up ---------- */
function setupReturn(): void {
  const head = document.querySelector<HTMLElement>('[data-sf-head]');
  if (!head) return;
  const phone = window.matchMedia('(max-width: 720px)');
  const UP = 12, DOWN = 8;                     // px in one direction before the bar answers (a resting thumb is no direction)
  let gone = 96;                               // the scroll at which the bar has left with the page (the top line stands above it)
  let turn = 0;                                // where the scroll last turned
  const set = (state: string): void => { if (head.dataset.phone !== state) head.dataset.phone = state; };
  const step = (): void => {
    const y = Math.max(0, window.scrollY);     // iOS reports negative values while the page bounces at its top
    const state = head.dataset.phone;
    if (y === 0) set('flow');
    else if (state === 'flow') { if (y > gone) { set('off'); turn = y; } }
    else if (state === 'back') { turn = Math.min(turn, y); if (y - turn > DOWN) { set('away'); turn = y; } }
    else { turn = Math.max(turn, y); if (turn - y > UP) { set('back'); turn = y; } }
  };
  const wire = (): void => {
    window.removeEventListener('scroll', step);
    if (!phone.matches) { delete head.dataset.phone; return; }
    head.dataset.phone = 'flow';
    gone = head.offsetTop + head.offsetHeight + 12;
    step();
    window.addEventListener('scroll', step, { passive: true });
  };
  wire();
  phone.addEventListener('change', wire);
}

/* ---------- the language links keep the reader's place ----------
   The link takes the #id of the section in view, so the next page opens there with its heading clear of the bar
   (scroll-padding-top). A part of the page without an id (Home's opening and body band) hands over how far down it the
   reader was, for this one page load. At the top of the page nothing is added. */
const PLACE = 'site.langPlace';               // also read by SiteHeader's inline script, before the page is drawn
function setupLanguagePlace(): void {
  const parts = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('main > *')).filter((el) => el.offsetHeight > 80);
  try {
    const kept = sessionStorage.getItem(PLACE);
    sessionStorage.removeItem(PLACE);
    if (kept && !location.hash) {
      const [i, down] = kept.split(':').map(Number);
      const el = parts()[i ?? -1];
      if (el && down) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + down * el.offsetHeight, behavior: 'instant' });
    }
  } catch { /* storage blocked: the page opens at its top */ }

  const take = (e: Event): void => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[hreflang]') : null;
    if (!a) return;
    if (a.hasAttribute('aria-current')) { e.preventDefault(); a.closest<HTMLElement>('[popover]')?.hidePopover?.(); return; }   // already here: nothing to open
    a.hash = '';
    if (window.scrollY < 120) return;
    const line = window.innerHeight * 0.4;     // what stands at the reader's eye, not what is leaving at the top
    const all = parts();
    let i = all.findIndex((el) => el.getBoundingClientRect().bottom > line);
    if (i < 0) i = all.length - 1;             // in the footer: the page's last section
    const el = all[i];
    if (!el) return;
    if (el.id) { a.hash = el.id; return; }
    const r = el.getBoundingClientRect();
    try { sessionStorage.setItem(PLACE, `${i}:${(-r.top / r.height).toFixed(4)}`); } catch { /* storage blocked */ }
  };
  document.addEventListener('click', take);
  document.addEventListener('auxclick', take);
}

/* ---------- links to a place land on it ----------
   Sections far below the screen are not drawn yet and only guess their height (content-visibility), so a jump past them
   would land short or long. Once the page has loaded and the browser is idle they are drawn (html.sf-jump, SiteHeader.astro),
   or at the first tap, whichever comes first; an arrival by an address with a #id has them drawn from the start and opens
   there at once, without gliding down the page (sf-arrive). */
function setupJumps(): void {
  const draw = (): void => root.classList.add('sf-jump');
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    if (a && samePage(a)) draw();
  }, true);
  const arrived = (): void => {
    requestAnimationFrame(() => root.classList.remove('sf-arrive'));
    if ('requestIdleCallback' in window) window.requestIdleCallback(draw, { timeout: 1500 }); else setTimeout(draw, 600);
  };
  if (document.readyState === 'complete') arrived(); else window.addEventListener('load', arrived, { once: true });
}

/* ---------- the folded A+ button ---------- */
function setupTextToggle(): void {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-text-size-toggle]'));
  if (!all.length) return;
  const show = (): void => all.forEach((b) => b.setAttribute('aria-checked', settings.textSize === 'large' ? 'true' : 'false'));
  all.forEach((b) => b.addEventListener('click', () => setTextSize(settings.textSize === 'large' ? 'normal' : 'large')));
  document.addEventListener('site:settings', show);
  show();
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

/* a link to a place on the page being read */
const samePage = (a: HTMLAnchorElement): boolean => a.hash !== '' && a.origin === location.origin && a.pathname === location.pathname;

/* ---------- popovers: aria-expanded, and a place for browsers without anchor positioning ---------- */
function setupPopovers(): void {
  const anchors = CSS.supports('anchor-name: --a');
  const place = (pop: HTMLElement): void => {
    const bar = document.querySelector<HTMLElement>('.sf-head-in');
    if (bar) pop.style.setProperty('--sf-pop-top', `${Math.round(bar.getBoundingClientRect().bottom)}px`);
    const nav = document.querySelector<HTMLElement>('[data-sf-nav]');
    if (nav) pop.style.setProperty('--sf-pop-left', `${Math.round(nav.getBoundingClientRect().left) - 12}px`);
  };
  /* no popovers at all (an iPhone before iOS 17, an older Firefox): the same buttons open and close the panels from here */
  if (!('popover' in HTMLElement.prototype)) {
    const show = (id: string | null): void => document.querySelectorAll<HTMLElement>('.sf-pop').forEach((pop) => {
      const open = pop.id === id && !pop.classList.contains('is-shown');
      if (open) { fill(pop); place(pop); }
      pop.classList.toggle('is-shown', open);
      document.querySelectorAll(`[popovertarget="${pop.id}"]`).forEach((b) => b.setAttribute('aria-expanded', String(open)));
    });
    show(null);
    document.addEventListener('click', (e) => show(e.target instanceof Element ? e.target.closest('[popovertarget]')?.getAttribute('popovertarget') ?? null : null));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(null); });
    return;
  }
  document.querySelectorAll<HTMLElement>('.sf-pop[popover]').forEach((pop) => {
    const buttons = Array.from(document.querySelectorAll<HTMLElement>(`[popovertarget="${pop.id}"]`));
    const early = pop.matches(':popover-open');  // pressed before this script arrived (a slow connection)
    if (early) fill(pop);
    buttons.forEach((b) => b.setAttribute('aria-expanded', String(early)));
    pop.addEventListener('beforetoggle', (e) => {
      const open = (e as ToggleEvent).newState === 'open';
      if (open) fill(pop);
      if (open && !anchors) place(pop);
    });
    pop.addEventListener('toggle', (e) => {
      const open = (e as ToggleEvent).newState === 'open';
      buttons.forEach((b) => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
      if (pop.id === 'sf-langs' && open) {       // the phone's language sheet belongs to its button: it closes as the page scrolls on
        const y = window.scrollY;
        const away = (): void => {
          if (pop.matches(':popover-open') && Math.abs(window.scrollY - y) < 40) return;
          window.removeEventListener('scroll', away);
          pop.hidePopover();
        };
        window.addEventListener('scroll', away, { passive: true });
      }
    });
  });
  /* a door menu closes when the visitor follows one of its links to a place on the same page (a problem's link is its
     service page's section, so on that page it only scrolls) */
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a') : null;
    const pop = a?.closest<HTMLElement>('.sf-pop[popover]');
    if (pop && a && samePage(a)) pop.hidePopover();
  });
}

/* ---------- the menu sheet ---------- */
function setupSheet(): void {
  const sheet = document.querySelector<HTMLDialogElement>('[data-sf-sheet]');
  if (!sheet) return;
  const commands = 'command' in HTMLButtonElement.prototype;
  const body = (): void => { const b = sheet.querySelector('[data-sf-sheet-body]'); if (b) fill(b); };
  /* Safari gives a pressed button no focus, so what the sheet hands back on closing looks like a keyboard's: after a finger or
     a mouse the button gets it without the ring */
  let opener: HTMLElement | null = null;
  document.addEventListener('click', (e) => { const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-sf-menu-open]') : null; if (b) opener = e.detail > 0 ? b : null; });
  sheet.addEventListener('close', () => { if (opener) opener.focus({ preventScroll: true, focusVisible: false } as FocusOptions); opener = null; });
  sheet.addEventListener('command', body);
  sheet.addEventListener('beforetoggle', body);
  if (sheet.open) body();                      // pressed before this script arrived (a slow connection)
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
    if (a && samePage(a)) sheet.close();
  });
}

/* ---------- which doctor to call or message (ReachSheet.astro) ---------- */
/* A general Call or WhatsApp button is a link to the numbers on Visit us; here it opens the two doctors' numbers instead.
   `data-say` on the link: the words of its own that the message begins with. */
function setupReach(): void {
  const sheets = new Map([...document.querySelectorAll<HTMLDialogElement>('dialog[data-reach]')].map((d) => [`#${d.dataset.reach!}`, d]));
  if (!sheets.size) return;
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href*="/visit#"]') : null;
    const sheet = a && sheets.get(a.hash);
    if (!a || !sheet) return;
    e.preventDefault();
    if (a.hash === '#whatsapp') {
      sheet.querySelectorAll<HTMLAnchorElement>('a[href*="wa.me/"]').forEach((row) => {
        row.dataset.plain ??= row.href;
        row.href = a.dataset.say ? row.dataset.plain.replace(/text=.*$/, `text=${encodeURIComponent(a.dataset.say)}`) : row.dataset.plain;
      });
    }
    sheet.showModal();
    const byHand = e.detail > 0;   // as the menu: a finger or a mouse gets its button back without the keyboard's ring
    if (byHand) sheet.addEventListener('close', () => a.focus({ preventScroll: true, focusVisible: false } as FocusOptions), { once: true });
  });
  for (const sheet of sheets.values()) {
    sheet.addEventListener('click', (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.target === sheet || el?.closest('[data-reach-close], .sf-reach-row')) sheet.close();
    });
  }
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
  setupLanguagePlace();
  setupJumps();
  setupHeader();
  setupReturn();
  setupTextToggle();
  setupLens();
  setupPopovers();
  setupSheet();
  setupReach();
  setupNotice();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
