/* ease.ts — easing curves and a small promise-based tween (the board's VA.ease and VA.tween). */
import { env } from './env';

export const ease = {
  out: (x: number): number => 1 - Math.pow(1 - x, 4),
  expo: (x: number): number => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  inOut: (x: number): number => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
};
export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Calls fn(progress 0..1, eased) every frame for `ms`, then resolves. With reduced motion it jumps to the end. */
export function tween(ms: number, fn: (p: number) => void, curve: (x: number) => number = ease.expo): Promise<void> {
  return new Promise((resolve) => {
    if (env.reduce || ms <= 0) { fn(1); resolve(); return; }
    const t0 = performance.now();
    const step = (now: number): void => {
      const p = Math.min(1, (now - t0) / ms);
      fn(curve(p));
      if (p < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}
