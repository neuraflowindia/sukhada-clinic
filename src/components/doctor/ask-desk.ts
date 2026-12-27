/* ask-desk.ts — the question cards on Dr. Meera's desk (AskDesk.astro). A press lifts a card and turns it to her answer; one at a
   time: another card, the same card again or Escape turns it back. As the cards have been dealt, the first one turns by itself,
   once, to show how they work; after any press of the reader's own it never does.
   At rest a card is flat, with only the side that is up (sharp letters, and nothing of the other side for a screen reader);
   it is a thing with two sides only while it turns ([data-turning]). A press during a turn sends the card back from where it
   is. With reduced motion the first card simply lies open and the sides change at once. */
import { env } from '../../scripts/env.ts';

const TURN = { duration: 680, easing: 'cubic-bezier(0.5, 0.02, 0.2, 1)', fill: 'both' } as const;
/** after the first card is in view: time for all six to have been dealt and the first question to be read */
const FIRST = 1500;

export function setupAskDesk(root: HTMLElement): void {
  const cards = [...root.querySelectorAll<HTMLElement>('[data-dq-card]')];
  const said = root.querySelector<HTMLElement>('[data-dq-say]')!;
  if (!cards.length) return;
  const turns = new Map<HTMLElement, Animation[]>();
  const button = (card: HTMLElement): HTMLButtonElement => card.querySelector('button')!;
  const isOpen = (card: HTMLElement): boolean => card.hasAttribute('data-open');
  let touched = false;

  /* the question is the button's own name; its written copy on the card is not read a second time */
  cards.forEach((c) => c.querySelector('[data-dq-q]')!.setAttribute('aria-hidden', 'true'));

  function turn(card: HTMLElement, open: boolean): void {
    if (isOpen(card) === open) return;
    card.toggleAttribute('data-open', open);
    button(card).setAttribute('aria-expanded', String(open));
    if (env.reduce) return;
    const running = turns.get(card);
    if (running) { running.forEach((a) => a.reverse()); return; }
    card.setAttribute('data-turning', '');
    const [front, back] = [...card.querySelectorAll<HTMLElement>('[data-dq-side]')] as [HTMLElement, HTMLElement];
    const from = open ? 0 : 180, to = 180 - from;
    /* it leaves the desk by more than its own half, so no edge goes through the wood, and each side darkens as it leaves the light */
    const shade = { ...TURN, pseudoElement: '::after' };
    const [away, up] = open ? [front, back] : [back, front];
    const all = [
      card.querySelector('[data-dq-body]')!.animate([{ transform: `translateZ(0) rotateY(${from}deg)` }, { transform: 'translateZ(90px) rotateY(90deg)' }, { transform: `translateZ(0) rotateY(${to}deg)` }], TURN),
      away.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], shade),
      up.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], shade),
      /* the sides change places as the card stands on its edge, also where a browser draws nothing in space and would show the
         answer from behind (Safari's engine without a graphics card, 27 December 2026) */
      away.animate([{ visibility: 'visible' }, { visibility: 'hidden', offset: 0.5 }, { visibility: 'hidden' }], TURN),
      up.animate([{ visibility: 'hidden' }, { visibility: 'hidden', offset: 0.5 }, { visibility: 'visible' }], TURN),
    ];
    turns.set(card, all);
    all[0]!.onfinish = () => { card.removeAttribute('data-turning'); turns.delete(card); all.forEach((a) => a.cancel()); };
  }

  function choose(card: HTMLElement): void {
    touched = true;
    const open = !isOpen(card);
    cards.forEach((c) => { if (c !== card) turn(c, false); });
    turn(card, open);
    said.textContent = open ? card.querySelector('[data-dq-a]')!.textContent!.trim() : '';
    /* in the row of a phone the card that was pressed comes to the middle */
    const row = card.parentElement!;
    if (open && row.scrollWidth > row.clientWidth) row.scrollTo({ left: card.offsetLeft - (row.clientWidth - card.offsetWidth) / 2, behavior: env.reduce ? 'auto' : 'smooth' });
  }

  cards.forEach((card) => button(card).addEventListener('click', () => choose(card)));
  root.addEventListener('keydown', (e) => {
    const card = cards.find(isOpen);
    if (e.key !== 'Escape' || !card) return;
    choose(card);
    button(card).focus({ preventScroll: true });
  });

  /* the first card, once */
  const first = cards[0]!;
  if (env.reduce) { turn(first, true); return; }
  let wait = 0;
  const seen = new IntersectionObserver((list) => {
    clearTimeout(wait);
    if (!list[list.length - 1]!.isIntersecting) return;
    wait = window.setTimeout(() => { seen.disconnect(); if (!touched) turn(first, true); }, FIRST);
  }, { threshold: 0.7 });
  seen.observe(first);

  /* the window's light moves only while the desk is looked at */
  let near = false;
  const live = (): void => { root.classList.toggle('is-live', near && !document.hidden && !env.reduce && !env.lite); };
  new IntersectionObserver((list) => { near = list[list.length - 1]!.isIntersecting; live(); }).observe(root);
  document.addEventListener('visibilitychange', live);
}
