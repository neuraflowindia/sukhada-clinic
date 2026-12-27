/* desks.ts — each doctor's desk: the one rendered picture that opens the doctor's page (DoctorHead.astro), cut into
   layers by scripts/make-desk-layers.mjs. This file says which pictures belong to which doctor, where each thing
   stands and how it is set down; a component only draws what the record holds.

   Every place is in pixels of the picture itself ("source pixels"), measured from the picture's own corner; the
   canvas starts left of it (canvas.x is negative). A component sets `--u` to the size of one source pixel on the screen
   and `place()` multiplies by it, so the whole desk scales by one number. Never em: Firefox rounds a font size this small
   down, and the things drift off the desk.
   Picture keys belong to `pictureSet('desk', key)` (components/art/plates.ts). */
import type { Role } from './types.ts';
import his from '../assets/desk/desk-meta.json';
import hers from '../assets/desk/gynaecologist-meta.json';

export interface Box { x: number; y: number; w: number; h: number }
export interface DeskPiece {
  name: string;
  /** its picture: `pictureSet('desk', key)`, cut out with its own shadow */
  key: string;
  box: Box;
  /** how it arrives: from how far below (source pixels), at which angle, and when */
  rise: number;
  tilt?: string;
  delay: number;
}
export interface Desk {
  /** the whole picture, wider than the source on both sides, and the cut of it that phones load */
  canvas: Box;
  phone: { x: number; w: number };
  room: string;
  roomPhone: string;
  /** the window's light on the wall, a layer of its own */
  sun: string;
  light: Box;
  /** the room's own colours, until its picture is in */
  wall: string;
  /** the largest one source pixel may get on a laptop, so that the things end before the visiting card beside them */
  most: number;
  /** the things, back to front */
  pieces: DeskPiece[];
  /** the `sizes` of a thing that is n source pixels wide */
  sizes(n: number): string;
  /** the porcelain of the nameplate, and the name on it: its largest size, the width it may fill (size x letters), when it settles */
  face: Box;
  name: { max: number; room: number; delay: number };
  /** the colour of everything written on the desk */
  ink: string;
  /** the clinic's mark, printed on the pad */
  mark?: Box;
  /** the place that catches the light now and then */
  glint?: Box;
  /** the face of the folded card that carries the doctor's own words */
  card?: Box;
  /** the round inner disc of a thing, a picture of its own that turns about its middle */
  disc?: Box & { of: string; key: string };
}

export const DESKS: Record<Role, Desk> = {
  physician: {
    canvas: his.canvas,
    phone: his.phone,
    room: 'desk-room',
    roomPhone: 'desk-room-phone',
    sun: 'desk-light',
    light: his.light,
    wall: 'linear-gradient(180deg, #DCCDC2 0 52%, #DFC9B8 52% 96%, #A48A76 100%)',
    most: 0.72,
    pieces: [
      { name: 'pad', key: 'desk-pad', box: his.pieces.pad, rise: 40, delay: 300 },
      { name: 'meter', key: 'desk-meter', box: his.pieces.meter, rise: 48, tilt: '-3deg', delay: 440 },
      { name: 'stethoscope', key: 'desk-stethoscope', box: his.pieces.stethoscope, rise: 56, tilt: '3deg', delay: 720 },
      { name: 'plate', key: 'desk-plate', box: his.pieces.plate, rise: 34, delay: 580 },
    ],
    sizes: (n) => `(max-width: 1099px) ${Math.round(n * 0.6)}px, ${Math.round(n * 0.75)}px`,
    face: his.face,
    name: { max: 62, room: 840, delay: 960 },
    ink: '#26376A',
    mark: { x: 668, y: 636, w: 66, h: 62 },
    glint: { x: 975, y: 690, w: 150, h: 130 },
  },
  gynaecologist: {
    canvas: hers.canvas,
    phone: hers.phone,
    room: 'gynaecologist-room',
    roomPhone: 'gynaecologist-room-phone',
    sun: 'gynaecologist-light',
    light: hers.light,
    wall: 'linear-gradient(180deg, #DEBEB1 0 52%, #E6C2AE 52% 96%, #A27560 100%)',
    most: 0.63,
    pieces: [
      { name: 'plate', key: 'gynaecologist-plate', box: hers.pieces.plate, rise: 34, delay: 660 },
      { name: 'vase', key: 'gynaecologist-vase', box: hers.pieces.vase, rise: 44, tilt: '-2deg', delay: 300 },
      { name: 'card', key: 'gynaecologist-card', box: hers.pieces.card, rise: 40, delay: 420 },
      { name: 'wheel', key: 'gynaecologist-wheel', box: hers.pieces.wheel, rise: 48, delay: 900 },
      { name: 'womb', key: 'gynaecologist-womb', box: hers.pieces.womb, rise: 46, delay: 540 },
      { name: 'listener', key: 'gynaecologist-listener', box: hers.pieces.listener, rise: 52, tilt: '3deg', delay: 780 },
    ],
    sizes: (n) => `(max-width: 720px) ${Math.round(n * 0.36)}px, (max-width: 1099px) ${Math.round(n * 0.77)}px, ${Math.round(n * 0.66)}px`,
    face: hers.face,
    name: { max: 72, room: 1010, delay: 1040 },
    ink: '#5E2334',
    card: hers.card,
    disc: { ...hers.disc, key: 'gynaecologist-disc' },
  },
};

const u = (n: number): string => `calc(${n} * var(--u))`;
/** A box's place as CSS, measured from the corner of what it stands in (the canvas, or another piece); `--u` is one source pixel. */
export const place = (within: { x: number; y: number }, b: Box): string => `left:${u(b.x - within.x)};top:${u(b.y - within.y)};width:${u(b.w)};height:${u(b.h)}`;
