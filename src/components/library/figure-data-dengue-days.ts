/* figure-data-dengue-days.ts — how the ten days of dengue are drawn (chunk 13 plan §5.2). The numbers themselves are the
   article's (`curve`, from its published sources): the usual course of an adult's dengue, not anybody's report. Here stand
   only the scale of each chart, so three measures never share one scale, and the smooth line through the ten points. */

/** What a chart shows from its foot to its top, in the measure's own unit, and its height in px (laptop, phone). */
export const CHARTS = [
  { key: 'fever', from: 97.4, to: 103.6, high: 100, small: 92 },              // °F
  { key: 'platelets', from: 22, to: 222, high: 138, small: 132 },             // thousand per µL: 150 = 1.5 lakh
  { key: 'haematocrit', from: 37.4, to: 47.4, high: 90, small: 84 },          // %
] as const;
/** The usual count, drawn as the one reference line: 1.5 lakh. */
export const USUAL = 150;
/** The three days that matter most (the rose window), and the phases the ten lines lie in. */
export const PHASES = [
  { key: 'fever', days: [1, 2, 3] },
  { key: 'watch', days: [4, 5, 6] },
  { key: 'recovery', days: [7, 8, 9, 10] },
] as const;

const W = 1000;                               // ten days of 100; day 1 stands at 50
export const dayX = (d: number): number => (d - 0.5) * 100;

/** Height of a value in its chart, 0 at the top to 1 at the foot. */
export const share = (v: number, c: { from: number; to: number }): number => (c.to - v) / (c.to - c.from);

/** A smooth line through every point that never swings past one (monotone cubic, Fritsch and Carlson): a curve that rose above
    a real reading would tell a family something untrue. Returns the line and the same line closed to the foot, for the soft fill. */
export function draw(values: number[], c: { from: number; to: number }, h: number): { line: string; fill: string } {
  const p = values.map((v, i) => [dayX(i + 1), share(v, c) * h] as const), n = p.length;
  const s = p.slice(1).map((b, i) => (b[1] - p[i]![1]) / (b[0] - p[i]![0]));
  const m = p.map((_, i) => (i === 0 ? s[0]! : i === n - 1 ? s[n - 2]! : s[i - 1]! * s[i]! <= 0 ? 0 : (s[i - 1]! + s[i]!) / 2));
  s.forEach((k, i) => {
    if (k === 0) { m[i] = 0; m[i + 1] = 0; return; }
    const a = m[i]! / k, b = m[i + 1]! / k, r = Math.hypot(a, b);
    if (r > 3) { m[i] = (3 * a * k) / r; m[i + 1] = (3 * b * k) / r; }
  });
  const f = (x: number): string => x.toFixed(1);
  let line = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p[i]!, [x1, y1] = p[i + 1]!, d = (x1 - x0) / 3;
    line += `C${f(x0 + d)} ${f(y0 + m[i]! * d)} ${f(x1 - d)} ${f(y1 - m[i + 1]! * d)} ${f(x1)} ${f(y1)}`;
  }
  return { line, fill: `${line}L${f(p[n - 1]![0])} ${h}L${f(p[0]![0])} ${h}Z` };
}
export const VIEW_W = W;
