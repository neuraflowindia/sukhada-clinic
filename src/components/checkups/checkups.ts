/* checkups.ts — what the check-ups page adds to its CSS: the address opens a check-up, another language keeps it, the
   header's and the phone bar's Book speak of the chosen one once it has been pressed, the page moves up until the chosen
   check-up's name, price and Book are in view, what two check-ups share glides over the tray to its new place, and the
   window's light rests while nobody sees it. Without it the page works as it stands. */
import { env, onEnvChange } from '../../scripts/env';

const form = document.querySelector<HTMLFormElement>('[data-ck-form]');
const trays = [...document.querySelectorAll<HTMLElement>('[data-ct]')];
const picks = form ? [...form.querySelectorAll<HTMLInputElement>('[data-pick]')] : [];
let now = '1';
const KEPT = 'site.checkup';

/** the things on the tray of one check-up: name → the list's entry */
const things = (pick: string): [string, HTMLElement][] =>
  [...document.querySelectorAll<HTMLElement>(`.cs-one[data-for="${pick}"] [data-thing]`)].map((el) => [el.dataset.thing!, el]);
const stand = (el: HTMLElement): HTMLElement => el.querySelector<HTMLElement>('.ct-thing')!;
/** where each thing stands, noted just before another check-up is chosen, while the old tray still lies there */
let before: Map<string, DOMRect> | null = null;
const note = (): void => { before = new Map(things(now).map(([name, el]) => [name, stand(el).getBoundingClientRect()])); };

/** the chosen tray lies there now: what stood on the old one too glides from there; the rest is set down by the CSS */
function lay(pick: string): void {
  const was = before;
  before = null;
  now = pick;
  for (const [name, el] of things(pick)) {
    const from = was?.get(name);
    el.classList.toggle('is-kept', !!from);
    if (!from?.width || env.reduce) continue;
    const thing = stand(el), to = thing.getBoundingClientRect();
    thing.animate({ transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, 'none'] }, { duration: 480, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
  }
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

/** where the chosen one's price and Book lie below the screen, the page moves up just far enough to show them */
function show(): void {
  const head = [...document.querySelectorAll<HTMLElement>('.cs-head')].find((el) => el.offsetParent);
  if (!head) return;
  const way = head.querySelector<HTMLElement>('.cs-book') ?? head;
  const bar = document.querySelector<HTMLElement>('[data-sf-bar]');
  const floor = bar?.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight;
  const by = way.getBoundingClientRect().bottom + 14 - floor;
  if (by > 0) scrollBy({ top: by, behavior: env.reduce ? 'auto' : 'smooth' });
}

function choose(input: HTMLInputElement | undefined): void {
  if (!input || input.dataset.pick === now) return;
  note();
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
  form.addEventListener('pointerdown', note);
  form.addEventListener('keydown', note);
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

if (trays.length) {
  const seen = new Set<Element>();
  const live = (): void => trays.forEach((t) => t.classList.toggle('is-live', seen.has(t) && !document.hidden && !env.reduce && !env.lite));
  const watch = new IntersectionObserver((entries) => { for (const e of entries) seen[e.isIntersecting ? 'add' : 'delete'](e.target); live(); });
  trays.forEach((t) => watch.observe(t));
  document.addEventListener('visibilitychange', live);
  onEnvChange(live);
}

/* the other trays' things are fetched once the page has settled, so that a choice finds them ready */
const fetchAll = (): void => document.querySelectorAll<HTMLImageElement>('.cs-one .ct img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
if (form && !env.lite) {
  form.addEventListener('pointerenter', fetchAll, { once: true });
  addEventListener('load', () => setTimeout(fetchAll, 1200), { once: true });
}
