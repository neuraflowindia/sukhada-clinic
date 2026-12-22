/* checkups.ts — what the check-ups page adds to its CSS: the address opens a check-up, another language keeps it, the
   header's and the phone bar's Book speak of the chosen one once it has been pressed, the page moves up until the chosen
   check-up's name, price and Book are in view, new things come straight down onto the tray, a line of the list picks up its
   thing, and the window's light rests while nobody sees it. Without it the page works as it stands. */
import { env, onEnvChange } from '../../scripts/env';

const form = document.querySelector<HTMLFormElement>('[data-ck-form]');
const tray = document.querySelector<HTMLElement>('[data-ct]');
const picks = form ? [...form.querySelectorAll<HTMLInputElement>('[data-pick]')] : [];
const places = tray ? [...tray.querySelectorAll<HTMLElement>('.ct-place')] : [];
const stands = (el: HTMLElement, pick: string): boolean => el.style.getPropertyValue(`--on${pick}`) === '1';
let now = '1';
const KEPT = 'site.checkup';

/** marks what is new on the tray and what leaves it, before the browser draws the new choice */
function lay(pick: string): void {
  let turn = 0;
  for (const el of places) {
    const was = stands(el, now), is = stands(el, pick);
    el.classList.toggle('is-new', is && !was);
    el.classList.toggle('is-off', !is);
    if (is) el.style.setProperty('--i', String(was ? 0 : turn++));
  }
  now = pick;
}

/** every Book link that is not a check-up's own: the header's and the phone bar's */
function carry(id: string): void {
  const own = document.querySelector<HTMLAnchorElement>(`.cs a[data-book-checkup="${id}"]`);
  if (!own) return;
  document.querySelectorAll<HTMLAnchorElement>('.sf-head-book[data-book], .sf-bar-main[data-book]').forEach((a) => {
    a.href = own.href;
    for (const key of ['book', 'bookFor', 'bookCheckup']) {
      const v = own.dataset[key];
      if (v) a.dataset[key] = v; else delete a.dataset[key];
    }
  });
}

/** where the paper's head lies below the screen (phones, small tablets), the page moves up just far enough to show it */
function show(): void {
  const way = [...document.querySelectorAll<HTMLElement>('.cs-cost')].find((el) => el.offsetParent);
  if (!way) return;
  const bar = document.querySelector<HTMLElement>('[data-sf-bar]');
  const floor = bar?.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight;
  const by = way.getBoundingClientRect().bottom + 14 - floor;
  if (by > 0) scrollBy({ top: by, behavior: env.reduce ? 'auto' : 'smooth' });
}

function choose(input: HTMLInputElement | undefined): void {
  if (!input || input.dataset.pick === now) return;
  input.checked = true;
  lay(input.dataset.pick!);
  carry(input.value);
}

if (form) {
  /* the choice stays with the visitor: restored by the back button, or read on in another language */
  let read: string | null = null;
  try { read = sessionStorage.getItem(KEPT); sessionStorage.removeItem(KEPT); } catch { /* storage blocked: the first check-up is open */ }
  const asked = (): HTMLInputElement | undefined => picks.find((x) => x.id === location.hash.slice(1));
  choose(asked() ?? picks.find((x) => x.value === read) ?? picks.find((x) => x.checked));
  addEventListener('hashchange', () => choose(asked()));
  form.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    lay(input.dataset.pick!);
    carry(input.value);
    show();
  });
  /* the one that is chosen already: pressed, it leads there too */
  form.addEventListener('click', (e) => { if ((e.target as HTMLElement).dataset.pick === now) show(); });
  document.addEventListener('click', (e) => {
    const on = picks.find((x) => x.checked);
    if (!on || !(e.target as Element).closest('a[hreflang]:not([aria-current])')) return;
    try { sessionStorage.setItem(KEPT, on.value); } catch { /* storage blocked */ }
  });
}

if (tray) {
  const list = document.querySelector<HTMLElement>('[data-cs]');
  const up = (names: string[]): void => places.forEach((el) => el.classList.toggle('is-up', names.includes(el.dataset.thing!)));
  if (list && env.fine) {
    list.addEventListener('pointerover', (e) => up((e.target as Element).closest<HTMLElement>('[data-things]')?.dataset.things?.split(' ') ?? []));
    list.addEventListener('pointerleave', () => up([]));
  }
  let seen = true;
  const live = (): void => { tray.classList.toggle('is-live', seen && !document.hidden && !env.reduce && !env.lite); };
  new IntersectionObserver((entries) => { seen = entries[entries.length - 1]!.isIntersecting; live(); }).observe(tray);
  document.addEventListener('visibilitychange', live);
  onEnvChange(live);
}
