/* tray.ts — placing the cut pieces of a doctor's tray (TrayGeneral, TrayWomen). Boxes are in the source picture's own pixels;
   one em inside the tray is one of those pixels (TrayFrame sets the tray's font size to it), so one number scales it all. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** a box's place, measured from the corner (x, y) of the part of the picture that is shown */
export const placer = (x: number, y: number) => (b: Box): string => `left:${b.x - x}em;top:${b.y - y}em;width:${b.w}em;height:${b.h}em`;
/** how wide a piece of n source pixels stands on the screen, for the browser's choice of file */
export const sizes = (n: number): string => `(max-width: 720px) ${Math.round(n * 0.26)}px, ${Math.round(n * 0.55)}px`;
/** a thing set down elsewhere than in the picture: its foot moves from one point to another, and it grows as things do that stand nearer */
export const stand = (foot: { x: number; y: number }, to: { x: number; y: number }, size = 1) => (b: Box): Box => {
  const n = (v: number) => Math.round(v * 10) / 10;
  return { x: n(to.x + (b.x - foot.x) * size), y: n(to.y + (b.y - foot.y) * size), w: n(b.w * size), h: n(b.h * size) };
};
