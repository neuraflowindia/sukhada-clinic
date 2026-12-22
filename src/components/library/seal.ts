/* seal.ts — presses seals (Seal.astro) onto their paper: each comes down from a little above (scale 1.18 to 1, 200 ms), one
   after the other. Words stay readable all the while. Under the device's reduced-motion setting they simply lie there. */
import { env } from '../../scripts/env';

export function pressSeals(seals: Iterable<Element>, step = 30, wait = 0): void {
  if (env.reduce) return;
  [...seals].forEach((el, i) => {
    el.getAnimations().forEach((a) => a.id === 'press' && a.cancel());
    const at = getComputedStyle(el).transform;
    const still = at === 'none' ? '' : at;
    el.animate([{ transform: `${still} scale(1.18)` }, { transform: `${still} scale(1)` }], { id: 'press', duration: 200, delay: wait + i * step, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'backwards' });
  });
}
