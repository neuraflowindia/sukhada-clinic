/* client.ts — the little the emergency page asks of a script; without it every call, name and sign still works.
     - the bar comes once the plates have left the screen, so 112 stands there in red only once;
     - the answer to "not sure if it is serious?" ([data-em-open]) turns over at the minute the clinic opens or closes;
     - "Print it for the fridge". */
import { onMinute } from '../../scripts/clock-hook';
import { computeClock, fromIndiaLocal, type ClockInput } from '../../lib/clock';

const calls = document.querySelector('[data-em-calls]');
const bar = document.querySelector<HTMLElement>('[data-em-bar]');
if (calls && bar) new IntersectionObserver(([e]) => { if (e) bar.toggleAttribute('data-on', !e.isIntersecting); }).observe(calls);

document.querySelector('[data-em-print]')?.addEventListener('click', () => window.print());

const source = document.querySelector('script[data-clock-input]')?.textContent;
const parts = document.querySelectorAll<HTMLElement>('[data-em-open]');
if (source && parts.length) {
  const { input, fixedAt } = JSON.parse(source) as { input: ClockInput; fixedAt?: string };
  onMinute((now) => {
    const open = String(computeClock(input, fixedAt ? fromIndiaLocal(fixedAt) : now).open);
    parts.forEach((el) => { const off = el.dataset.emOpen !== open; if (el.hidden !== off) el.hidden = off; });
  });
}
