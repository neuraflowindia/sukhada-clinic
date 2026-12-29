/* desk-scene.ts — what fills a doctor's frame while a visit is being booked: a piece of that doctor's own desk, things as
   on "Our doctors" (practice/DoctorPlaces.astro), with the middle left free for the photograph and the engraved nameplate (server only).
   Every place is in pixels of the desk's own picture; x = 0 is the middle of the frame, y = 0 its foot, upwards is negative.
   The frame sets its font size to one such pixel, so the whole scene grows and shrinks by one number (booking.css). */
import { DESKS, type Box } from '../../../lib/desks.ts';
import { fallbackSrc, pictureSet, srcset } from '../../art/plates.ts';
import type { Role, Scene, ScenePicture } from './types.ts';

/** how much of the desk a frame shows from side to side; booking.css counts with the same number */
const WIDE = 1180;
/** the widest a frame gets on a screen, in CSS pixels */
const MOST = 540;
/** `cast`: a picture cut without its shadow, which the desk then gives it */
type Thing = [folder: string, key: string, box: Box, cast?: 'cast'];
const THINGS: Record<Role, Thing[]> = {
  physician: [
    ['plates', 'bp-gauge', { x: -548, y: -384, w: 362, h: 309 }, 'cast'],
    ['desk', 'desk-stethoscope', { x: 150, y: -390, w: 416, h: 278 }],
  ],
  gynaecologist: [
    ['desk', 'gynaecologist-vase', { x: -590, y: -444, w: 225, h: 448 }],
    ['tray', 'tray-women-calendar', { x: -448, y: -350, w: 312, h: 300 }],
    ['clinic', 'desk-wheel', { x: 206, y: -374, w: 320, h: 296 }],
  ],
};

function picture(folder: string, key: string, b: Box, sizes?: string): ScenePicture {
  const set = pictureSet(folder, key);
  return {
    avif: srcset(set, 'avif'), src: fallbackSrc(set), w: set.w, h: set.h, sizes: sizes ?? `${Math.round((b.w / WIDE) * MOST)}px`,
    at: `left:${b.x}em;top:${b.y}em;width:${b.w}em;height:${b.h}em`,
  };
}

function scene(role: Role, things: Thing[]): Scene {
  const d = DESKS[role];
  return {
    wall: d.wall,
    room: picture('desk', d.roomPhone, { ...d.canvas, ...d.phone, x: -718, y: -832 }, '600px'),
    light: picture('desk', d.sun, { ...d.light, x: -640, y: -660 }, '420px'),
    things: things.map(([folder, key, box, cast]) => ({ ...picture(folder, key, box), ...(cast && { cast: true as const }) })),
  };
}
export const sceneOf = (role: Role): Scene => scene(role, THINGS[role]);

/** "My booking" before a visit is found (VisitDesk.astro): the clinic's desk calendar, its reports and the stethoscope. */
export const PAGE: Box = { x: -262, y: -560, w: 480, h: 523 };
export const visitScene = (): Scene => scene('physician', [
  ['tray', 'month-blank', PAGE, 'cast'],
  ['bring', 'bring-reports', { x: -556, y: -262, w: 372, h: 222 }],
  ['desk', 'desk-stethoscope', { x: 176, y: -330, w: 400, h: 268 }],
]);
