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
  /** laptops, where the doctor's photograph stands in the middle: each thing's new corner and its size (1 = as in the picture).
      What is written on a thing, or belongs to it, goes with it (`stand()`) */
  round: Record<string, { x: number; y: number; k: number }>;
}
/** laptops: the middle of the photograph and of the nameplate under it, and the line on the desk where the photograph stands */
export const MIDDLE = { x: 746, foot: 683 };
/** two of her things keep a little more distance than in the picture */
const along = (b: Box, by: number): Box => ({ ...b, x: b.x + by });
const HER_CARD = 34, HER_WHEEL = 128;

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
    round: {
      plate: { x: 429, y: 674, k: 1.16 },
      meter: { x: 140, y: 636, k: 0.98 },
      stethoscope: { x: 1050, y: 658, k: 0.8 },
      pad: { x: 1500, y: 712, k: 0.92 },
    },
  },
  gynaecologist: {
    canvas: hers.canvas,
    phone: hers.phone,
    room: 'gynaecologist-room',
    roomPhone: 'gynaecologist-room-phone',
    sun: 'gynaecologist-light',
    light: hers.light,
    wall: 'linear-gradient(180deg, #DEBEB1 0 52%, #E6C2AE 52% 96%, #A27560 100%)',
    most: 0.72,
    pieces: [
      { name: 'plate', key: 'gynaecologist-plate', box: hers.pieces.plate, rise: 34, delay: 660 },
      { name: 'vase', key: 'gynaecologist-vase', box: hers.pieces.vase, rise: 44, tilt: '-2deg', delay: 300 },
      { name: 'card', key: 'gynaecologist-card', box: along(hers.pieces.card, HER_CARD), rise: 40, delay: 420 },
      { name: 'wheel', key: 'gynaecologist-wheel', box: along(hers.pieces.wheel, HER_WHEEL), rise: 48, delay: 900 },
    ],
    sizes: (n) => `(max-width: 720px) ${Math.round(n * 0.36)}px, (max-width: 1099px) ${Math.round(n * 0.77)}px, ${Math.round(n * 0.66)}px`,
    face: hers.face,
    name: { max: 72, room: 1010, delay: 1040 },
    ink: '#5E2334',
    card: along(hers.card, HER_CARD),
    disc: { ...along(hers.disc, HER_WHEEL), of: hers.disc.of, key: 'gynaecologist-disc' },
    round: {
      plate: { x: 418, y: 664, k: 0.95 },
      vase: { x: 176, y: 432, k: 0.98 },
      card: { x: 1052, y: 640, k: 1 },
      wheel: { x: 1500, y: 690, k: 0.95 },
    },
  },
};

const u = (n: number): string => `calc(${n} * var(--u))`;
/** A box's place as CSS, measured from the corner of what it stands in (the canvas, or another piece); `--u` is one source pixel. */
export const place = (within: { x: number; y: number }, b: Box): string => `left:${u(b.x - within.x)};top:${u(b.y - within.y)};width:${u(b.w)};height:${u(b.h)}`;

/** Where a box goes on laptops when the thing `name` takes its new place: a move and a size, read by the component's transform. */
export function stand(desk: Desk, name: string, b: Box): string {
  const to = desk.round[name], from = desk.pieces.find((p) => p.name === name)?.box;
  if (!to || !from) return '';
  const n = (v: number): number => Math.round(v * 100) / 100;
  return `;--dx:${n(to.x + to.k * (b.x - from.x) - b.x)};--dy:${n(to.y + to.k * (b.y - from.y) - b.y)};--k:${to.k}`;
}
