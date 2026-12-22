/* cast.ts — where a thing's shadow lies in the one sheet of shadows, and where that cell stands around the thing: everything is
   measured in the thing's own width and height (scripts/make-checkup-shadows.mjs writes both the sheet and its grid). */
import { pictureSet, type PictureSet } from '../art/plates.ts';
import grid from '../../data/checkup-shadows.json';

const pc = (n: number): string => `${Math.round(n * 1000) / 10}%`;

export function castStyle(name: string, thing: PictureSet): string {
  const cell = grid.order.indexOf(name);
  const [w, h] = grid.cell as [number, number];
  const sheet = pictureSet('checkup', 'shadows');
  const [webp, avif] = [Object.values(sheet.webp)[0], Object.values(sheet.avif)[0]];
  return [
    `left:${pc(-grid.left / grid.thing)}`,
    `top:${pc((-grid.top / grid.thing) * (thing.w / thing.h))}`,
    `width:${pc(w / grid.thing)}`,
    `aspect-ratio:${w}/${h}`,
    `background-size:${grid.cols * 100}% ${grid.rows * 100}%`,
    `background-position:${pc((cell % grid.cols) / (grid.cols - 1))} ${pc(Math.floor(cell / grid.cols) / (grid.rows - 1))}`,
    `--sh-webp:url(${webp})`,
    `--sh-avif:image-set(url(${avif}) type("image/avif"))`,
  ].join(';');
}
