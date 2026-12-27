/* organ-callout.ts — opens, places, swaps and closes the organ card (OrganCallout.astro draws it; chunk 06 plan §4.0,
   §5 timeline O). HeroBody.astro's script calls setupCallout() once and hands it the figure copies. A doctor's page
   (doctor/doctor-care.ts) calls it without a figure: the card is then always the sheet, and nothing is lit.

   Opening (timeline O): the organ lights and the others step back (0 ms) → the leader draws from the organ (40 ms, 240 ms) →
   the card arrives 14 px from the figure's side, growing from the leader's height (80 ms, 320 ms); what it covers steps
   back meanwhile (160 ms), and where the card needs the room the figure steps aside with its labels (420 ms). Closing: everything reversed, 180 ms (sheet 240). CSS transitions carry both, so a change of
   mind half-way turns round from where it is. A swap: the old words fade where they stood (140 ms) while the paper,
   the button and the leader glide to the new place (280 ms); a second swap starts from what is on the screen. The two
   names under the button step through the same doctor's list, since the card stands on it.
   The card has one generous size (WIDE); only where even the stepped-aside figure leaves less room is it narrower.
   Placed once, on opening, from the measured boxes of the figure, the header and the band's heading; nothing is
   measured while scrolling. */
import type { BodyFigureHandle } from '../art/body-figure';
import { env, onEnvChange, $$ } from '../../scripts/env';

const LAPTOP = window.matchMedia('(min-width: 1100px)');
const EDGE = 16;           // the least space to the window's edges, px
const ASIDE = 520;         // the width it asks of a figure that has to step aside for it, px
const GUTTER = 48;         // the page's own margin on a laptop, which the card keeps where it can, px
const LOW = 32;            // the space it likes to keep under itself, px
const CLEAR_ARM = 16;      // from the card to the figure's arm, px
const WIDE = 600;          // the card's width where the figure leaves the room, px
const SPLIT = 440;         // from this width the doctor and the button share one line, and the organ stands larger
const SCROLL_CLOSE = 80;   // px of scrolling that close a card
const OUT_CARD = 180, OUT_SHEET = 240, SWAP = 280;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

export interface CalloutHost {
  /** the element that holds the card ([data-oc]) and the links that open it ([data-problem]) */
  root: HTMLElement;
  /** every figure copy with its handle; `band` marks the one the labels point at. None: no body on this page */
  figures?: { el: HTMLElement; handle: BodyFigureHandle; band: boolean }[];
  /** what steps aside together (the figure and its labels) where a card needs the room; none: everything stays */
  aside?: HTMLElement[];
  /** the band's heading: it moves over beside the card rather than vanish under it, where the window has the room */
  title?: HTMLElement;
  /** true while the figure stays put under a small scroll (the sticky stage), so the card need not follow the page */
  pinnedStage?: () => boolean;
}
export interface Callout {
  /** Opens a problem's card (or swaps to it); `by` is what was clicked, `fig` the figure copy the organ is on. */
  open(id: string, by: HTMLElement | null, fig: HTMLElement | null): boolean;
  close(): void;
  /** Fetches a problem's picture ahead (a pointer or the focus is on its organ or label). */
  prepare(id: string): void;
  readonly openId: string | null;
}

interface Panel { el: HTMLElement; name: string; organs: string[]; at: { x: number; y: number } | null; role: string }

export function setupCallout(host: CalloutHost): Callout | null {
  const oc = host.root.querySelector<HTMLElement>('[data-oc]');
  const card = oc?.querySelector<HTMLDialogElement>('[data-oc-card]');
  if (!oc || !card || typeof card.show !== 'function') return null;
  const paper = card.querySelector<HTMLElement>('[data-oc-paper]')!;
  const body = card.querySelector<HTMLElement>('[data-oc-body]')!;
  const whos = $$('[data-oc-who]', card);
  const foot = card.querySelector<HTMLElement>('[data-oc-foot]');
  const shut = card.querySelector<HTMLElement>('[data-oc-close]')!;
  const lead = oc.querySelector<HTMLElement>('[data-oc-lead]')!;
  const curve = lead.querySelector<SVGGElement>('.oc-curve');
  const bead = lead.querySelector<HTMLElement>('.oc-bead')!;
  const arm = Number(oc.dataset.arm) || 0.1;
  const figures = host.figures ?? [];
  const templates = new Map($$<HTMLTemplateElement>('template[data-oc-tpl]', oc).map((t) => [t.dataset.ocTpl!, t]));
  const panels = new Map<string, Panel>();
  const openers = $$('[data-problem]', host.root).filter((el) => el.matches('a'));
  const steps = $$<HTMLButtonElement>('[data-oc-step]', card);
  const say = card.querySelector<HTMLElement>('[data-oc-say]');
  /* the problem `by` places along in the same doctor's list, going round at its ends */
  const beside = (id: string, by: number): HTMLTemplateElement | null => {
    const own = [...templates.values()].filter((t) => t.dataset.role === templates.get(id)?.dataset.role);
    const at = own.findIndex((t) => t.dataset.ocTpl === id);
    return own.length > 1 && at >= 0 ? own[(at + by + own.length) % own.length]! : null;
  };

  let openId: string | null = null;
  let opener: HTMLElement | null = null;
  let figure: (typeof figures)[number] | null = null;
  let closing = 0;
  let y0 = 0;
  let anims: Animation[] = [];
  let ghost: HTMLElement | null = null;

  const sheet = (): boolean => card.dataset.form === 'sheet';
  const state = (s: 'shut' | 'open' | 'closing'): void => { oc.dataset.state = s; };

  /** a problem's words, taken out of their template once; taking them out is what starts its picture's download */
  const panel = (id: string): Panel | null => {
    const known = panels.get(id);
    if (known) return known;
    const t = templates.get(id);
    const el = t && (document.importNode(t.content, true).firstElementChild as HTMLElement | null);
    if (!t || !el) return null;
    const img = el.querySelector('img');
    if (img && !img.complete) {
      img.classList.add('is-waiting');
      const on = (): void => img.classList.remove('is-waiting');
      img.addEventListener('load', on, { once: true });
      img.addEventListener('error', on, { once: true });
    }
    const [x, y] = (t.dataset.at ?? '').split(',').map(Number);
    const made: Panel = { el, name: t.dataset.name ?? '', organs: (t.dataset.organs ?? '').split(' ').filter(Boolean), at: x !== undefined && y !== undefined ? { x, y } : null, role: t.dataset.role ?? '' };
    panels.set(id, made);
    return made;
  };

  /* ---------- what the card covers steps back: a wrapper of its own fades and leaves the tab order ---------- */
  const yields = $$('[data-yield]', host.root);
  /* what stands in one of them: each line of its words, its chips, medallions and buttons (a block's own box is wider
     than its words, and a wrapper's can be empty) */
  const boxes = (el: HTMLElement): DOMRect[] => {
    const out = $$('.hb-chip, .hb-door, .hb-fact, .hb-med, .va-btn', el).map((n) => n.getBoundingClientRect());
    const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (words.nextNode()) {
      range.selectNodeContents(words.currentNode);
      out.push(...range.getClientRects());
    }
    return out.filter((b) => b.width > 1 && b.height > 1);
  };
  /* on the page now (the stage keeps the hero's words and the band's labels in one place, one of them unseen) */
  const seen = (el: HTMLElement): boolean => el.classList.contains('is-back') || typeof el.checkVisibility !== 'function' || el.checkVisibility({ opacityProperty: true });
  /* `go`, `moved`: the way that what steps aside, and the heading, still have to go */
  const stepBack = (r: DOMRect | null, go = 0, moved = 0): void => {
    yields.forEach((el) => {
      const dx = host.title?.contains(el) ? moved : host.aside?.some((a) => a.contains(el)) ? go : 0;
      const under = !!r && seen(el) && boxes(el).some((b) => b.left + dx < r.right + 6 && b.right + dx > r.left - 6 && b.top < r.bottom + 6 && b.bottom > r.top - 6);
      el.classList.toggle('is-back', under);
      el.inert = under;
    });
  };

  /* ---------- the figure and its labels step aside for a card that needs the room ---------- */
  const aside = host.aside ?? [];
  let gave = 0;
  /* how far they stand aside at this moment (they may still be on their way) */
  const standing = (el = aside[0]): number => (el ? parseFloat(getComputedStyle(el).translate) || 0 : 0);
  const over = (el: HTMLElement | undefined, px: number): void => { if (el) el.style.translate = px ? `${px}px 0` : ''; };
  const give = (px: number): void => { gave = px; aside.forEach((el) => over(el, px)); };

  /* the sheet takes the lower part of a phone: the page moves until the organ it speaks of shows above it */
  const reveal = (p: Panel): void => {
    const fr = figure?.el.getBoundingClientRect();
    if (!fr?.height || !p.at) return;                      // no organ, or no figure on the screen
    const y = fr.top + p.at.y * fr.height;
    const top = 76, bottom = window.innerHeight - card.offsetHeight - 16;    // under the header; the sheet's top edge
    if (bottom - top < 90 || (y > top + 30 && y < bottom - 30)) return;
    window.scrollBy({ top: y - (top + bottom) / 2, behavior: env.reduce ? 'instant' : 'smooth' });
  };

  /* ---------- place ---------- */
  /* nothing to scroll: the organ may rise over the card's edge; a card that is a little too long first draws its lines
     closer (`data-tight`). Returns how far the organ stands out, px */
  const rise = (): number => {
    const fits = (): boolean => body.scrollHeight - body.clientHeight <= 2;
    card.removeAttribute('data-tight');
    card.setAttribute('data-rise', '');
    if (!fits()) card.setAttribute('data-tight', '');
    if (!fits()) { card.removeAttribute('data-rise'); return 0; }
    if (!body.querySelector('.pc-tray')) return 0;
    return Math.max(0, (parseFloat(getComputedStyle(card).getPropertyValue('--pc-rise')) || 0) - parseFloat(getComputedStyle(body).paddingTop));
  };
  const place = (p: Panel): void => {
    if (sheet()) { card.removeAttribute('style'); card.removeAttribute('data-wide'); oc.dataset.lead = 'off'; rise(); more(); reveal(p); return; }
    const own = figure ?? figures[0]!;
    const box = own.el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const head = document.querySelector('[data-sf-head]')?.getBoundingClientRect();
    const under = Math.max(72, head && head.top < 60 ? head.bottom : 72) + 12;
    const moves = aside.some((el) => el.contains(own.el));
    const at = moves ? standing() : 0;
    const room = box.left - at + arm * box.width - CLEAR_ARM;                      // the card's right edge while nothing has moved
    let wide = moves ? Math.min(WIDE, Math.max(ASIDE, room - GUTTER)) : WIDE;
    /* the figure in the middle of the band gives the card the room it lacks, as far as its own labels keep theirs */
    const lacks = wide - (room - GUTTER);
    if (moves && lacks > 24) {
      const last = Math.max(box.left + box.width * (1 - arm), ...aside.filter((el) => !el.contains(own.el)).flatMap(boxes).map((b) => b.right)) - at;
      give(Math.round(Math.max(0, Math.min(lacks, vw - EDGE - last))));
    } else give(0);
    const right = room + gave;
    const go = moves ? gave - at : 0;                       // the way the figure still has to go: the leader aims at where it comes to rest
    /* a slightly narrower card leaves the words beside it alone, where there is room for that */
    if (!gave) {
      const reach = yields.filter(seen).flatMap(boxes).filter((b) => b.left < right && b.bottom > under && b.top < vh).map((b) => b.right);
      const free = right - 14 - Math.max(0, ...reach);
      if (free >= ASIDE - 40) wide = Math.min(wide, free);
    }
    const w = Math.max(340, Math.min(wide, right - EDGE));
    const left = Math.max(EDGE, right - w);
    const s = card.style;
    card.toggleAttribute('data-wide', w >= SPLIT);
    s.width = `${w}px`;
    s.maxHeight = `${vh - under - EDGE}px`;
    s.left = `${left}px`;
    let pop = rise();
    if (pop) {
      s.maxHeight = `${vh - under - EDGE - pop}px`;
      pop = rise();
    }
    const h = card.offsetHeight;
    /* the band's heading moves over beside the card; without the room for that the card stands below it, or it steps back */
    const words = host.title?.firstElementChild?.getBoundingClientRect();
    let top0 = under + pop, shift = 0, moved = 0;
    if (figure?.band && host.title && words && words.bottom > under) {
      const from = standing(host.title), l = words.left - from, r = words.right - from;
      if (l < left + w + 8 && r > left) {
        if (r + left + w + 28 - l <= vw - 28) { shift = Math.round(left + w + 28 - l); moved = shift - from; }
        else if (words.bottom + 14 + pop + h <= vh - EDGE) top0 = Math.max(top0, words.bottom + 14 + pop);
      }
    }
    over(host.title, shift);
    const ox = p.at ? box.left + go + p.at.x * box.width : 0;
    const by = opener?.getBoundingClientRect();
    const oy = p.at ? box.top + p.at.y * box.height : by ? by.top + by.height / 2 : vh / 2;
    const top = Math.max(top0, Math.min(oy - h * 0.42, vh - LOW - h));
    s.top = `${top}px`;
    /* the leader leaves the organ level and arrives at the card level, a little higher or lower: one calm curve */
    const aim = Math.max(-72, Math.min(72, top + Math.min(h * 0.3, 150) - oy));
    const ey = Math.max(top + 44, Math.min(oy + (Math.abs(aim) < 16 ? (aim < 0 ? -16 : 16) : aim), top + h - 44));
    s.setProperty('--oc-oy', `${ey - top}px`);
    const ex = left + w;
    const show = !!p.at && ox > ex + 12 && oy > under && oy < vh;
    if (show) {
      lead.style.left = `${ox}px`; lead.style.top = `${oy}px`;
      lead.style.setProperty('--bx', String(ex - ox)); lead.style.setProperty('--by', String(ey - oy));
    }
    oc.dataset.lead = show ? 'on' : 'off';
    stepBack(new DOMRect(left, top - pop, w, h + pop), go, moved);
    more();
  };
  /* a card that has to scroll fades its last line, so it reads as going on */
  function more(): void { card!.toggleAttribute('data-more', body.scrollHeight - body.clientHeight - body.scrollTop > 4); }
  body.addEventListener('scroll', more, { passive: true });

  const calm = (): void => { anims.forEach((a) => a.cancel()); anims = []; ghost?.remove(); ghost = null; };
  const play = (el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): void => { anims.push(el.animate(frames, { fill: 'backwards', ...opts })); };

  const fill = (id: string, p: Panel): void => {
    openId = id;
    body.replaceChildren(p.el);
    body.scrollTop = 0;
    card.dataset.role = p.role;
    $$('[data-oc-book]', card).forEach((b) => { b.hidden = b.dataset.ocBook !== p.role; });
    whos.forEach((w) => { w.hidden = w.dataset.ocWho !== p.role; });
    steps.forEach((b) => {
      const to = beside(id, Number(b.dataset.ocStep));
      b.hidden = !to;
      const name = b.querySelector('[data-oc-step-name]');
      if (to && name) name.textContent = to.dataset.name ?? '';
    });
  };
  const mark = (id: string | null): void => openers.forEach((a) => {
    const on = !!id && a.dataset.problem === id;
    a.classList.toggle('is-on', on);
    a.setAttribute('aria-expanded', String(on));
  });
  const heading = (): void => body.querySelector<HTMLElement>('.pc-h')?.focus({ preventScroll: true });

  /* ---------- swap: the paper, the button and the leader glide; the words cross-fade ---------- */
  const swap = (id: string, p: Panel): void => {
    const was = paper.getBoundingClientRect();
    const footWas = foot?.getBoundingClientRect().top ?? 0;
    const pinWas = lead.getBoundingClientRect();
    const beadWas = bead.getBoundingClientRect();
    const led = oc.dataset.lead === 'on';
    const old = body.firstElementChild?.cloneNode(true) as HTMLElement | null;
    calm();
    fill(id, p);
    place(p);
    if (env.reduce) return;
    const now = paper.getBoundingClientRect();
    const dx = was.left - now.left, dy = was.top - now.top;
    const glide: KeyframeAnimationOptions = { duration: SWAP, easing: EASE };
    if (old) {
      old.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      ghost = document.createElement('div');
      ghost.className = 'oc-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      ghost.append(old);
      card.append(ghost);
      const gone = ghost;
      const a = gone.animate([{ opacity: 1, transform: `translate(${dx}px, ${dy}px)` }, { opacity: 0, transform: `translate(${dx}px, ${dy}px)` }], { duration: 140, easing: 'ease-out', fill: 'forwards' });
      a.onfinish = () => gone.remove();
      anims.push(a);
    }
    play(paper, [{ transform: `translate(${dx}px, ${dy}px) scale(${was.width / now.width}, ${was.height / now.height})` }, { transform: 'none' }], glide);
    play(shut, [{ transform: `translate(${was.right - now.right}px, ${dy}px)` }, { transform: 'none' }], glide);
    if (foot) play(foot, [{ transform: `translateY(${footWas - foot.getBoundingClientRect().top}px)` }, { transform: 'none' }], glide);
    play(p.el, [{ opacity: 0, transform: `translate(${dx * 0.25}px, ${dy * 0.25}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 90, easing: EASE_OUT });
    if (led && oc.dataset.lead === 'on') {
      const at = lead.getBoundingClientRect();
      const bx = beadWas.left + beadWas.width / 2 - pinWas.left, by = beadWas.top + beadWas.height / 2 - pinWas.top;
      const nx = parseFloat(lead.style.getPropertyValue('--bx')), ny = parseFloat(lead.style.getPropertyValue('--by'));
      play(lead, [{ transform: `translate(${pinWas.left - at.left}px, ${pinWas.top - at.top}px)` }, { transform: 'none' }], glide);
      if (curve) play(curve, [{ transform: `scale(${bx}, ${by})` }, { transform: `scale(${nx}, ${ny})` }], glide);
      play(bead, [{ transform: `translate(${bx - nx}px, ${by - ny}px)` }, { transform: 'none' }], glide);
    }
  };

  /* ---------- open and close ---------- */
  const open = (id: string, by: HTMLElement | null, fig: HTMLElement | null): boolean => {
    const p = panel(id);
    if (!p) return false;
    const was = oc.dataset.state;
    if (was === 'open' && openId === id) return true;      // a second click on the same organ keeps its card
    figures.forEach((f) => { f.handle.cue(false); if (f !== figure) f.handle.pin(null); });
    const next = figures.find((f) => f.el === fig) ?? figures.find((f) => f.band) ?? null;
    if (figure && figure !== next) figure.handle.pin(null);
    figure = next;
    opener = by;
    y0 = window.scrollY;
    follow(0);
    window.clearTimeout(closing);
    if (was === 'open') {
      swap(id, p);
    } else {
      calm();
      const form = LAPTOP.matches && figures.length ? 'card' : 'sheet';
      if (card.open && card.dataset.form !== form) card.close();
      card.dataset.form = form;
      oc.dataset.form = form;
      card.style.removeProperty('--oc-drag'); card.style.removeProperty('--oc-dim');
      fill(id, p);
      if (!card.open) { if (form === 'sheet') card.showModal(); else card.show(); }
      place(p);
      void card.offsetWidth;                               // the starting state is drawn before the change
      state('open');
      card.dataset.lit = '';
    }
    figure?.handle.pin(p.organs.length ? p.organs : null);
    if (p.organs.includes('heart')) figure?.handle.flow();
    mark(id);
    if (say) say.textContent = '';
    /* a step through the list keeps the focus where it is, so it can be pressed again; the new name is read out */
    if (by && by === stepping) { if (say) say.textContent = p.name; } else heading();
    return true;
  };
  /* the name before or after: that problem's own label becomes what the card came from (its focus, its pointer) */
  let stepping: HTMLElement | null = null;
  steps.forEach((b) => b.addEventListener('click', () => {
    const id = openId && beside(openId, Number(b.dataset.ocStep))?.dataset.ocTpl;
    if (!id) return;
    const own = openers.filter((a) => a.dataset.problem === id);
    stepping = own.find((a) => a.offsetParent) ?? own[0] ?? opener;
    open(id, stepping, figure?.el ?? null);
    stepping = null;
  }));

  /* the figure, the labels and the words come back */
  const settle = (): void => {
    calm();
    delete card.dataset.lit;
    give(0);
    over(host.title, 0);
    stepBack(null);
    figure?.handle.pin(null);
    mark(null);
    openId = null;
  };
  const close = (): void => {
    if (oc.dataset.state !== 'open') return;
    const back = card.contains(document.activeElement);
    state('closing');
    settle();
    /* back to what opened it: at once on a laptop; the sheet's own closing returns the focus on a phone */
    if (back && !sheet()) { if (opener) opener.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur(); }
    window.clearTimeout(closing);
    closing = window.setTimeout(() => {
      card.close();
      state('shut');
      body.replaceChildren();
      follow(0);
      if (back && sheet()) opener?.focus({ preventScroll: true });
    }, env.reduce ? 160 : sheet() ? OUT_SHEET : OUT_CARD);
  };

  /* the booking panel closes every open window as it opens: the page comes back behind it, and when the panel closes the
     focus goes to the label this card came from */
  card.addEventListener('close', () => {
    if (oc.dataset.state !== 'open' || card.open) return;
    state('shut');
    settle();
    follow(0);
    body.replaceChildren();
    const from = opener;
    const above = document.querySelector('dialog:modal');
    above?.addEventListener('close', () => {
      const at = document.activeElement;
      if (!at || at === document.body || above.contains(at)) from?.focus({ preventScroll: true });
    }, { once: true });
  });

  /* a link in the card leads to another page ("Read more"): the card is put away as this page is left, so Back finds the
     page free to scroll, with the focus on the label the card came from */
  window.addEventListener('pagehide', () => {
    if (oc.dataset.state !== 'open') return;
    state('shut');
    settle();
    follow(0);
    card.close();
    body.replaceChildren();
    opener?.focus({ preventScroll: true });
  });

  /* ---------- closing: the button, Esc, a click outside, 80 px of scrolling, a change of layout ---------- */
  shut.addEventListener('click', close);
  card.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  const otherModal = (): boolean => !!document.querySelector('dialog:modal:not([data-oc-card])');
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || oc.dataset.state !== 'open' || otherModal()) return;
    e.preventDefault();
    close();
  });
  /* the card is not modal on a laptop: tabbing past either end closes it and carries on from what opened it */
  card.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || sheet() || !opener) return;
    if (!e.shiftKey && e.target === shut) close();         // the browser's own Tab then goes on to the next label
    else if (e.shiftKey && (e.target as Element).matches('.pc-h')) { e.preventDefault(); close(); }
  });
  let pressIn = false;                                     // the press began in the card, or in a window above it
  document.addEventListener('pointerdown', (e) => {
    const r = card.getBoundingClientRect();
    pressIn = otherModal() || (card.contains(e.target as Node) && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
  }, { capture: true, passive: true });
  document.addEventListener('click', (e) => {
    if (oc.dataset.state !== 'open' || pressIn || otherModal()) return;
    const t = e.target as Element;
    if (e.detail === 0 && card.contains(t)) return;        // the keyboard presses a control inside
    if (t.closest('[data-problem]')) return;               // another organ or label: HeroBody swaps the card
    close();
  });
  /* on the plain layouts the figure moves with the page, so the card and its leader move with it until they close */
  function follow(dy: number): void {
    const v = dy ? `0 ${-dy}px` : '';
    card!.style.translate = v; lead.style.translate = v;
  }
  window.addEventListener('scroll', () => {
    if (oc.dataset.state !== 'open' || sheet()) return;
    const dy = window.scrollY - y0;
    if (Math.abs(dy) > SCROLL_CLOSE) close();
    else if (!host.pinnedStage?.()) follow(dy);
  }, { passive: true });
  LAPTOP.addEventListener('change', close);
  window.addEventListener('resize', () => {
    const p = oc.dataset.state === 'open' && !sheet() && openId ? panel(openId) : null;
    if (!p) return;
    calm(); follow(0); y0 = window.scrollY;
    place(p);
  });
  onEnvChange(calm);

  /* ---------- the sheet follows the finger: down closes it past 30% of its height or on a quick flick ---------- */
  let drag: { y: number; t: number; from: number; h: number; on: boolean; free: boolean; last: { y: number; t: number }[] } | null = null;
  card.addEventListener('touchstart', (e) => {
    if (!sheet() || oc.dataset.state !== 'open' || e.touches.length !== 1) { drag = null; return; }
    const t = e.touches[0]!;
    const el = e.target as Element;
    if (!card.contains(el) || el === card && t.clientY < card.getBoundingClientRect().top) { drag = null; return; }
    drag = { y: t.clientY, t: e.timeStamp, from: t.clientY, h: card.offsetHeight, on: false, free: !!el.closest('[data-oc-grip]') || !body.contains(el), last: [{ y: t.clientY, t: e.timeStamp }] };
  }, { passive: true });
  card.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const y = e.touches[0]!.clientY;
    const dy = y - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) < 6) return;
      if (dy < 0 || (!drag.free && body.scrollTop > 0)) { drag = null; return; }   // the words scroll first
      drag.on = true;
      drag.y = y;
      card.classList.add('is-drag');
    }
    if (e.cancelable) e.preventDefault();
    const d = y - drag.y;
    const pull = d >= 0 ? d : -Math.min(14, Math.sqrt(-d) * 1.6);                  // upwards it only gives a little
    card.style.setProperty('--oc-drag', `${pull}px`);
    card.style.setProperty('--oc-dim', String(Math.max(0, 1 - Math.max(0, d) / drag.h)));
    drag.last.push({ y, t: e.timeStamp });
    if (drag.last.length > 6) drag.last.shift();
  }, { passive: false });
  const letGo = (e: TouchEvent): void => {
    const g = drag;
    drag = null;
    if (!g?.on) return;
    card.classList.remove('is-drag');
    const end = g.last[g.last.length - 1]!;
    const first = g.last.find((p) => end.t - p.t < 100) ?? end;
    const speed = end.t > first.t && e.timeStamp - end.t < 80 ? (end.y - first.y) / (end.t - first.t) : 0;
    const d = end.y - g.y;
    if (e.type !== 'touchcancel' && (d > g.h * 0.3 || (speed > 0.5 && d > 12))) { close(); return; }
    card.style.removeProperty('--oc-drag');
    card.style.removeProperty('--oc-dim');
  };
  card.addEventListener('touchend', letGo);
  card.addEventListener('touchcancel', letGo);

  openers.forEach((a) => { a.setAttribute('aria-haspopup', 'dialog'); a.setAttribute('aria-expanded', 'false'); });
  return { open, close, prepare: (id) => { panel(id); }, get openId() { return openId; } };
}
