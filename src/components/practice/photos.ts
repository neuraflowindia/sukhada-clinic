/* photos.ts — a doctor's photographs, wherever a page has a place for them (src/assets/portraits/): <role>-room.jpg, at the desk, 1200 x 774,
   both heads of one size with the eyes at 0.31 and the chin at 0.54 of the width from the top (the alcoves of "Our doctors"); <role>.jpg, 4:5, head and shoulders (the frames); <role>-face.jpg, square (the
   small discs). scripts/make-images.mjs makes their sizes.
   A photograph that is not there is simply not drawn: nothing on the page says that one is missing. */
import { pictureSet, type PictureSet } from '../art/plates.ts';

const files = Object.keys(import.meta.glob('../../assets/{portraits,rooms}/*.{jpg,jpeg,png,webp}', { query: '?url' }));

/** The photograph `key` of src/assets/<folder>, or null while there is none. */
export function photograph(folder: 'portraits' | 'rooms', key: string): PictureSet | null {
  return files.some((f) => f.includes(`/${folder}/${key}.`)) ? pictureSet(folder, key) : null;
}
