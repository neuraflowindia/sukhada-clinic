/* scale.ts — a scale that answers the reader's own number (Scale.astro): the sugar scale of the fasting article and the
   haemoglobin scale of the iron article. The number is moved by finger or mouse (the thing that rides on the scale, or a press
   anywhere on it), and by the arrow keys on a real range input, which also speaks for a screen reader. Every row stands on the
   page with its answer; the scale only raises the row the number is in. Nothing is kept or sent.

   A row is as tall as its words, so a number's height is measured, not written down: it lies in its own row, as far up as it
   is between that row's first number and the next row's (heightOf / numberAt). */
import { $$, env } from '../../scripts/env';

/** The first number of every row, lowest first, then the end of the scale; and the height of each of these borders. */
export interface Ruler { at: number[]; y: number[] }

const between = (x: number, a: number, b: number): number => (a === b ? 0 : Math.min(1, Math.max(0, (x - a) / (b - a))));
const rowBy = (list: number[], hit: (i: number) => boolean): number => { for (let i = list.length - 2; i > 0; i -= 1) if (hit(i)) return i; return 0; };

/** Which row a number is in: the last one that begins at it or below. */
export const rowOf = ({ at }: Ruler, n: number): number => rowBy(at, (i) => n >= at[i]!);
/** The height at which a number stands. */
export function heightOf(r: Ruler, n: number): number {
  const i = rowOf(r, n);
  return r.y[i]! + (r.y[i + 1]! - r.y[i]!) * between(n, r.at[i]!, r.at[i + 1]!);
}
/** The number that stands at a height, in whole steps (heights grow downwards, numbers upwards). */
export function numberAt(r: Ruler, y: number, step: number): number {
  const i = rowBy(r.y, (k) => y <= r.y[k]!);
  const n = r.at[i]! + (r.at[i + 1]! - r.at[i]!) * between(y, r.y[i]!, r.y[i + 1]!);
  return Math.round(Math.round(n / step) * step * 10) / 10;
}

const ease = (t: number): number => 1 - (1 - t) ** 4;

export function setupScale(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>('[data-scale-range]'), lane = root.querySelector<HTMLElement>('[data-scale-lane]'), body = root.querySelector<HTMLElement>('[data-scale-body]');
  if (!input || !lane || !body) return;
  const sets = $$('[data-scale-rows]', root), choice = root.querySelector<HTMLInputElement>('[data-scale-choice]'), shown = $$('[data-scale-number]', root);
  const [min, max, step] = [input.min, input.max, input.step].map(Number) as [number, number, number];
  let rows: HTMLElement[] = [], ruler: Ruler = { at: [min, max], y: [1, 0] }, y = 0, frame = 0, touched = false;

  const measure = (): void => {
    const list = sets[Number(choice?.checked ?? false)] ?? sets[0]!, top = lane.getBoundingClientRect().top;
    rows = $$('[data-from]', list).reverse();
    const box = rows.map((r) => r.getBoundingClientRect());
    ruler = { at: [...rows.map((r) => Number(r.dataset.from)), max], y: [...box.map((b) => b.bottom - top), box[box.length - 1]!.top - top] };
    lane.style.setProperty('--h', `${Math.round(ruler.y[0]!)}px`);
  };
  /** draws the scale at a height; the number, its row and the spoken words follow */
  const draw = (at: number, n: number): void => {
    y = at;
    lane.style.setProperty('--y', `${Math.round(at * 10) / 10}px`);
    const text = n.toFixed(step < 1 ? 1 : 0), now = rows[rowOf(ruler, n)]!;
    if (Number(input.value) !== n) input.value = String(n);
    shown.forEach((x) => { x.textContent = text; });
    sets.forEach((s) => $$('[data-from]', s).forEach((r) => r.classList.toggle('is-now', r === now)));
    root.dataset.now = now.dataset.row;
    input.setAttribute('aria-valuetext', `${text} ${input.dataset.unit}: ${now.dataset.say}`);
  };
  const stand = (n: number): void => { cancelAnimationFrame(frame); draw(heightOf(ruler, n), n); };
  /** goes to a number; the numbers between pass by */
  const go = (n: number, ms: number): void => {
    cancelAnimationFrame(frame);
    const from = y, to = heightOf(ruler, n), began = performance.now();
    if (env.reduce || Math.abs(from - to) < 1) { stand(n); return; }
    const next = (now: number): void => {
      const t = Math.min(1, (now - began) / ms), at = from + (to - from) * ease(t);
      if (t === 1) { draw(to, n); return; }
      draw(at, numberAt(ruler, at, step));
      frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
  };

  /* a link may bring the reader's number with it: /health-library's "My haemoglobin is 10" opens ?number=10#number */
  const asked = Number(new URLSearchParams(window.location.search).get('number') ?? NaN);
  if (asked >= min && asked <= max) input.value = String(asked);

  measure();
  stand(Number(input.value));
  root.dataset.ready = '';

  input.addEventListener('input', () => { touched = true; stand(Number(input.value)); });
  choice?.addEventListener('change', () => { measure(); stand(Number(input.value)); });
  /* a drag, from the thing that rides on the scale */
  $$('[data-scale-grip]', root).forEach((grip) => {
    let off: number | null = null;
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      touched = true;
      cancelAnimationFrame(frame);
      off = e.clientY - y;
      grip.setPointerCapture(e.pointerId);
      root.toggleAttribute('data-held', true);
      e.preventDefault();
    });
    grip.addEventListener('pointermove', (e) => {
      if (off === null) return;
      const at = Math.min(ruler.y[0]!, Math.max(ruler.y[ruler.y.length - 1]!, e.clientY - off));
      draw(at, numberAt(ruler, at, step));
    });
    const drop = (): void => { off = null; root.toggleAttribute('data-held', false); };
    grip.addEventListener('pointerup', drop);
    grip.addEventListener('pointercancel', drop);
  });
  /* a press anywhere on the scale or on a row */
  body.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-scale-grip], [data-scale-range]')) return;
    touched = true;
    go(numberAt(ruler, e.clientY - lane.getBoundingClientRect().top, step), 320);
  });
  /* reached for the first time: it runs up to its number once, so the reader sees that it moves */
  root.addEventListener('site:enter', () => {
    if (touched || env.reduce) return;
    const n = Number(input.value);
    stand(min);
    go(n, 1100);
  }, { once: true });
  if ('ResizeObserver' in window) new ResizeObserver(() => { const n = Number(input.value); measure(); stand(n); }).observe(body);
}
