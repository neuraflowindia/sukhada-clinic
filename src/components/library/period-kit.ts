/* period-kit.ts — packing the pouch: the thing leaves its place on the cloth, rises over the pouch's edge and sinks in behind it
   (460 ms); the pouch gives a little and the count goes up. Taking it out is the same way back, and a press half-way simply turns
   it round. On phones the pouch may already have passed out of view: then the thing flies to the small pouch on the strip that
   stays at the top. Nothing is stored. Without this script the pouch still packs (FigurePeriodKit.astro does it in CSS). */
import { env } from '../../scripts/env';

const GO = 460;

export function setupPeriodKit(root: HTMLElement): void {
  const bag = root.querySelector<HTMLElement>('.pk-bag'), count = root.querySelector<HTMLElement>('[data-pk-count]');
  const things = [...root.querySelectorAll<HTMLElement>('.pk-thing')], boxes = things.map((li) => li.querySelector<HTMLInputElement>('input')!);
  if (!bag || !count) return;
  const flights = new Map<HTMLElement, Animation[]>();

  const say = (): void => { count.textContent = (count.dataset.pkCount ?? '').replace('{n}', String(boxes.filter((b) => b.checked).length)); };

  /** The way from its place on the cloth to its place in the pouch: an arc that just clears the pouch's front edge, and `top`,
      how far along it the highest point is. There the thing passes from in front of the pouch to behind its edge. */
  const way = (from: HTMLElement, to: HTMLElement): { frames: Keyframe[]; top: number } => {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), edge = bag.getBoundingClientRect().top + bag.offsetHeight * 0.6;
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2), size = from.offsetWidth / to.offsetWidth;
    const turn = parseFloat(getComputedStyle(to).getPropertyValue('--turn')) || 0;
    const rise = Math.max(b.bottom - edge + 8, 14, 12 - dy), bend = rise + Math.sqrt(Math.max(0, rise * rise + rise * dy)), cx = dx * 0.22;
    const frames = Array.from({ length: 17 }, (_, i) => {
      const p = i / 16, q = 1 - p;
      return { transform: `translate(${(q * q * dx + 2 * p * q * cx).toFixed(1)}px, ${(q * q * dy - 2 * p * q * bend).toFixed(1)}px) scale(${(1 + (size - 1) * q).toFixed(3)}) rotate(${(-turn * q).toFixed(1)}deg)` };
    });
    return { frames, top: Math.min(0.9, Math.max(0.1, (dy + bend) / (dy + 2 * bend))) };
  };

  const mini = root.querySelector<HTMLElement>('.pk-mini');
  /** Most of the big pouch is above the screen: a light copy of the thing goes to the small one, and it gives a little. */
  const toStrip = (from: HTMLElement): void => {
    const a = from.getBoundingClientRect(), b = mini!.getBoundingClientRect(), ghost = from.cloneNode(true) as HTMLElement;
    Object.assign(ghost.style, { position: 'fixed', zIndex: '30', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, margin: '0', pointerEvents: 'none' });
    ghost.removeAttribute('data-drop');
    ghost.setAttribute('aria-hidden', 'true');
    document.body.append(ghost);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const flight = ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.86}px, ${dy * 0.86}px) scale(0.42)`, opacity: 1, offset: 0.8 }, { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }], { duration: GO, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)', fill: 'forwards' });
    flight.onfinish = () => { ghost.remove(); mini!.animate([{ transform: 'none' }, { transform: 'scale(1.14, 0.94)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' }); };
    flight.oncancel = () => ghost.remove();
  };

  const fly = (li: HTMLElement, pack: boolean): void => {
    const to = root.querySelector<HTMLElement>(`.pk-in--${li.dataset.pk}`), from = li.querySelector<HTMLElement>('.pk-pic .still');
    if (!to || !from || env.reduce) return;
    const going = flights.get(li);
    if (!going && mini?.offsetWidth && bag.getBoundingClientRect().top < bag.offsetHeight / -2) { if (pack) toStrip(from); return; }
    if (going) { going.forEach((a) => a.reverse()); return; }
    const timing: KeyframeAnimationOptions = { duration: GO, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)', fill: 'both' };
    const { frames, top } = way(from, to), behind = getComputedStyle(to).zIndex, flight = to.animate(frames, timing);
    const depth = to.animate([{ zIndex: 6 }, { zIndex: 6, offset: top }, { zIndex: behind, offset: top }, { zIndex: behind }], timing);
    if (!pack) [flight, depth].forEach((a) => { a.currentTime = GO; a.reverse(); });
    flights.set(li, [flight, depth]);
    [li, to].forEach((el) => el.classList.add('is-flying'));
    flight.onfinish = () => {
      flights.delete(li);
      [li, to].forEach((el) => el.classList.remove('is-flying'));
      flight.cancel(); depth.cancel();
      /* taken out: the thing on the cloth is there in the same frame, without a fade */
      const pic = li.querySelector('.pk-pic');
      if (!li.querySelector(':checked')) pic?.getAnimations().forEach((a) => a.finish());
      else bag.animate([{ transform: 'none' }, { transform: 'scale(1.012, 0.985)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    };
  };

  things.forEach((li, i) => boxes[i]!.addEventListener('change', () => { say(); fly(li, boxes[i]!.checked); }));
  say();
}
