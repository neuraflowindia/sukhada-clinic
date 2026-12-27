/* cast.ts — where a thing's shadow lies in the one sheet of shadows, and where that cell stands around the thing: everything is
   measured in the thing's own width and height (scripts/make-checkup-shadows.mjs writes both the sheet and its grid). And the
   porcelain of the tray itself. */
import { pictureSet, type PictureSet } from '../art/plates.ts';
import grid from '../../data/checkup-shadows.json';

const pc = (n: number): string => `${Math.round(n * 1000) / 10}%`;

/** The tray's porcelain and gilt rim, for a border-image: cut in nine, its corner (a tenth of its width) holds the whole curve.
    The tray (CheckupTray) and the chosen check-up's tab on it (CheckupHead) are cut from this one picture. */
export function trayFace(): string {
  const tray = pictureSet('checkup', 'tray');
  const at = String(tray.widths[tray.widths.length - 1]!);
  return `--tray-webp:url(${tray.webp[at]});--tray-avif:image-set(url(${tray.avif[at]}) type("image/avif"));--cut:${Math.round(Number(at) * 0.1)}`;
}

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
