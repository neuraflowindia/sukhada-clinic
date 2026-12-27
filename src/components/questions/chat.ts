/* chat.ts — the small chat on the screen of the contact card's telephone (AskUs.astro): bubbles without words, drawn flat on a
   screen of 360 × 760 and laid onto the leaning one of the picture reception/phone (930 × 752), whose four corners stand below in
   the picture's own pixels. Worked out once on the server; the page receives plain paths. */
type Point = [number, number];
/** the screen's corners in the picture: top left, top right, bottom right, bottom left */
const CORNERS: Point[] = [[29, 104], [416, 14], [916, 557], [485, 674]];
const W = 360, H = 760;

/** the flat screen seen as the picture sees it (a square laid onto four corners) */
const lay = ((): ((x: number, y: number) => string) => {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = CORNERS as [Point, Point, Point, Point];
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, bx = x3 - x2, ay = y1 - y2, by = y3 - y2, d = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / d, h = (ax * sy - sx * ay) / d;
  return (x, y) => {
    const u = x / W, v = y / H, w = g * u + h * v + 1;
    return `${(((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w).toFixed(1)} ${(((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w).toFixed(1)}`;
  };
})();

/** a box with round corners (top left, top right, bottom right, bottom left) */
function box(x: number, y: number, w: number, h: number, r: number | [number, number, number, number]): string {
  const [a, b, c, d] = typeof r === 'number' ? [r, r, r, r] : r, k = 0.45, R = x + w, B = y + h;
  return `M${lay(x + a, y)}L${lay(R - b, y)}C${lay(R - b * k, y)} ${lay(R, y + b * k)} ${lay(R, y + b)}L${lay(R, B - c)}C${lay(R, B - c * k)} ${lay(R - c * k, B)} ${lay(R - c, B)}`
    + `L${lay(x + d, B)}C${lay(x + d * k, B)} ${lay(x, B - d * k)} ${lay(x, B - d)}L${lay(x, y + a)}C${lay(x, y + a * k)} ${lay(x + a * k, y)} ${lay(x + a, y)}Z`;
}
const disc = (x: number, y: number, r: number): string => box(x - r, y - r, 2 * r, 2 * r, r);

export const CHAT = {
  screen: box(0, 0, W, H, 56),
  /** the clinic at the top of the chat: its disc and its name's place */
  head: box(-4, -4, W + 8, 124, 0),
  clinic: disc(66, 70, 25),
  name: box(106, 58, 130, 22, 11),
  /** who writes: the visitor on the right, the clinic on the left; the last one is still being written */
  bubbles: [
    { mine: true, path: box(116, 156, 220, 74, [28, 28, 8, 28]) },
    { mine: false, path: box(24, 254, 246, 118, [28, 28, 28, 8]) },
    { mine: true, path: box(186, 396, 150, 74, [28, 28, 8, 28]) },
    { mine: false, path: box(24, 494, 138, 74, [28, 28, 28, 8]), dots: [disc(62, 531, 8), disc(93, 531, 8), disc(124, 531, 8)] },
  ] as Array<{ mine: boolean; path: string; dots?: string[] }>,
  field: box(24, 652, 244, 60, 30),
  send: disc(310, 682, 30),
};
