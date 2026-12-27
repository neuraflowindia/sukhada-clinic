/* tray.ts — placing the cut pieces of a doctor's tray (TrayGeneral, TrayWomen). Boxes are in the source picture's own pixels;
   `--u` is the size of one of those pixels on the screen (ConditionHead), so one number scales it all. Never em: Firefox rounds a
   font size this small down, and the things drift off the tray. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const u = (n: number): string => `calc(${n} * var(--u))`;
/** a box's place, measured from the corner (x, y) of the part of the picture that is shown */
export const placer = (x: number, y: number) => (b: Box): string => `left:${u(b.x - x)};top:${u(b.y - y)};width:${u(b.w)};height:${u(b.h)}`;
/** how wide a piece of n source pixels stands on the screen, for the browser's choice of file */
export const sizes = (n: number): string => `(max-width: 720px) ${Math.round(n * 0.26)}px, ${Math.round(n * 0.55)}px`;
/** a thing set down elsewhere than in the picture: its foot moves from one point to another, and it grows as things do that stand nearer */
export const stand = (foot: { x: number; y: number }, to: { x: number; y: number }, size = 1) => (b: Box): Box => {
  const n = (v: number) => Math.round(v * 10) / 10;
  return { x: n(to.x + (b.x - foot.x) * size), y: n(to.y + (b.y - foot.y) * size), w: n(b.w * size), h: n(b.h * size) };
};
