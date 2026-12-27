/* entrances.ts — each section's entrance, once (motion.css holds the looks). An IntersectionObserver arms an element
   as it comes within 15% of a screen (adding .is-pre only if it is still below the screen), then runs it (.is-in) when
   a fifth of it is visible. Elements already on the screen at load are left as they are, except those marked
   data-enter-load (the first screen), which play on load. [data-enter-item] children are numbered (--i) in order.
   No scroll handlers; nothing runs twice. Each element fires a bubbling 'site:enter' event when it plays, so a part
   can start its own choreography (plates, leader lines) at that moment. */
import { $$ } from './env';

function number(el: HTMLElement): void {
  $$('[data-enter-item]', el).forEach((c, i) => { if (!c.style.getPropertyValue('--i')) c.style.setProperty('--i', String(i)); });
}
/* entrances start one per frame (fix round 1, P4): when two sections reach the screen together on a slow laptop,
   their restyles fall in different frames instead of one long frame */
const queue: HTMLElement[] = [];
let pumping = false;
function pump(): void {
  const el = queue.shift();
  if (!el) { pumping = false; return; }
  el.classList.add('is-in');
  el.classList.remove('is-pre');
  el.dispatchEvent(new CustomEvent('site:enter', { bubbles: true }));
  requestAnimationFrame(pump);
}
function play(el: HTMLElement): void {
  queue.push(el);
  if (pumping) return;
  pumping = true;
  requestAnimationFrame(() => requestAnimationFrame(pump));
}

const runIO = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (!en.isIntersecting) return;
    runIO.unobserve(en.target);
    play(en.target as HTMLElement);
  });
}, { threshold: 0.2 });

const armIO = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (!en.isIntersecting) return;
    armIO.unobserve(en.target);
    const el = en.target as HTMLElement;
    if (en.boundingClientRect.top < window.innerHeight - 4) return;   // already on the screen: stays as it is
    el.classList.add('is-pre');
    runIO.observe(el);
  });
}, { rootMargin: '0px 0px 15% 0px' });

/* paper waits for nobody: what is still to come in just below the screen, a title too (heading-reveal.ts), is printed as it will stand */
window.addEventListener('beforeprint', () => $$('.is-pre, .va-head-pre, .va-fade-pre').forEach((el) => el.classList.remove('is-pre', 'va-head-pre', 'va-fade-pre')));

/** Wires every [data-enter] element in scope (safe to call again). */
export function setupEntrances(scope: ParentNode = document): void {
  $$('[data-enter], [data-enter-load]', scope).forEach((el) => {
    if (el.dataset.enterWired) return;
    el.dataset.enterWired = '1';
    number(el);
    if (el.hasAttribute('data-enter-load')) {
      el.classList.add('is-pre');
      play(el);   // the first frames after parsing, never the load event (text is never held back; largest paint)
      return;
    }
    armIO.observe(el);
  });
}
