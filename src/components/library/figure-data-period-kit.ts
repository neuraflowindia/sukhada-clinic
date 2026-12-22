/* figure-data-period-kit.ts — the seven things of the first-period kit (chunk 13 plan §5.5): their order, their pictures, and
   where each one lies once it is in the pouch. Their names and lines are the article's (figure.<id>). */

export interface Thing {
  /** the key in the article's `figure` words */
  id: string;
  /** the picture in src/assets/articles */
  pic: string;
  /** in the open pouch, in percent of the pouch's picture: the middle of the thing (x, y), its width (w), its turn in degrees,
      and how far back it lies (z: 1 at the back wall, 3 at the front edge) */
  in: { x: number; y: number; w: number; turn: number; z: 1 | 2 | 3 };
}

/** "Mummy's number" stands last and is the largest: a teacher can call her. */
export const THINGS: readonly Thing[] = [
  { id: 'pads', pic: 'kit-pads', in: { x: 23, y: 43, w: 33, turn: -9, z: 2 } },
  { id: 'underwear', pic: 'kit-underwear', in: { x: 71, y: 45, w: 29, turn: 7, z: 2 } },
  { id: 'paper', pic: 'kit-paper', in: { x: 63, y: 19, w: 35, turn: -16, z: 1 } },
  { id: 'soap', pic: 'kit-soap', in: { x: 50, y: 37, w: 30, turn: 3, z: 2 } },
  { id: 'dupatta', pic: 'kit-dupatta', in: { x: 32, y: 21, w: 36, turn: -5, z: 1 } },
  { id: 'calendar', pic: 'kit-calendar', in: { x: 78, y: 25, w: 22, turn: 9, z: 1 } },
  { id: 'number', pic: 'kit-number', in: { x: 46, y: 55, w: 33, turn: 10, z: 3 } },
];

/** The pouch's front edge, along the top of its zip and round the pull (percent of the picture): what is packed lies behind it. */
const EDGE = [[0, 100], [0, 34], [3.6, 33.2], [7, 38.8], [12.3, 44.6], [19.3, 51.5], [26.3, 56.7], [35, 61.7], [43.8, 63.6], [52.6, 63.9], [61.4, 62.2], [70.2, 58.4], [77.2, 54], [84.2, 47.6], [88.4, 42.4], [88.6, 32], [100, 32], [100, 100]];
export const FRONT = `polygon(${EDGE.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
