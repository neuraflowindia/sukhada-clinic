/* clinic-rooms.ts — where the five rooms lie in the porcelain model of the clinic (src/assets/clinic/clinic-model.webp), measured on
   the picture itself, in its own pixels. The order is the order of a visit. The rooms' evening shades (shade-<room>.webp) are
   worked out from the same measures, each on the whole picture's canvas, so they lie on the model with no offset. */
export type Room = 'reception' | 'waiting' | 'physician' | 'tests' | 'gynaecologist';

export const MODEL = { w: 1533, h: 870 } as const;

export const ROOMS: Array<{
  id: Room;
  /** the walls and the floor that answer a press */
  outline: string;
  /** the middle of the room's sign: it stands on the back wall's edge, or hangs on the plinth */
  sign: { x: number; on: 'wall' | 'plinth' };
  /** the globe of the lamp and its size */
  lamp: { x: number; y: number; r: number };
  /** the middle of the room: the view leans towards it */
  middle: { x: number; y: number };
}> = [
  { id: 'reception', outline: '142,383 158,411 861,411 866,645 886,768 1000,866 20,866 5,712', sign: { x: 452, on: 'plinth' }, lamp: { x: 691, y: 473, r: 23 }, middle: { x: 480, y: 610 } },
  { id: 'waiting', outline: '861,411 1383,411 1392,383 1411,383 1528,712 1512,866 1000,866 886,768 866,645', sign: { x: 1196, on: 'plinth' }, lamp: { x: 909, y: 462, r: 16 }, middle: { x: 1170, y: 610 } },
  { id: 'physician', outline: '177,8 623,8 597,249 606,411 158,411 121,383 85,250', sign: { x: 405, on: 'wall' }, lamp: { x: 416, y: 85, r: 20 }, middle: { x: 380, y: 210 } },
  { id: 'tests', outline: '623,8 906,8 932,249 922,411 606,411 597,249', sign: { x: 764, on: 'wall' }, lamp: { x: 761, y: 82, r: 20 }, middle: { x: 766, y: 210 } },
  { id: 'gynaecologist', outline: '906,8 1353,8 1448,250 1410,383 1383,411 922,411 932,249', sign: { x: 1126, on: 'wall' }, lamp: { x: 1116, y: 85, r: 20 }, middle: { x: 1150, y: 210 } },
];
