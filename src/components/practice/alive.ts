/* alive.ts — a section's living state: .is-live stands on the element only while it is on the screen, the tab is visible and
   the device does not ask for less motion. The loops themselves are CSS. */
import { env, onEnvChange } from '../../scripts/env.ts';

export function keepAlive(el: HTMLElement): void {
  let seen = false;
  const set = (): void => { el.classList.toggle('is-live', seen && !document.hidden && !env.reduce); };
  new IntersectionObserver((list) => { seen = list[list.length - 1]!.isIntersecting; set(); }).observe(el);
  document.addEventListener('visibilitychange', set);
  onEnvChange(set);
}
