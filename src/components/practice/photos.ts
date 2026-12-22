/* photos.ts — the photographs that join "Our doctors" one by one (chunk 10 plan §4.1, §4.3): a doctor at the desk
   (src/assets/portraits/<role>-room.jpg, 3:2, the face in the upper half) takes the desk's place in the alcove; a room of the
   clinic (src/assets/rooms/<room>.jpg, 16:9) stands above that room's words. scripts/make-images.mjs makes their sizes.
   A photograph that is not there is simply not drawn: nothing on the page says that one is missing. */
import { pictureSet, type PictureSet } from '../art/plates.ts';

const files = Object.keys(import.meta.glob('../../assets/{portraits,rooms}/*.{jpg,jpeg,png,webp}', { query: '?url' }));

/** The photograph `key` of src/assets/<folder>, or null while there is none. */
export function photograph(folder: 'portraits' | 'rooms', key: string): PictureSet | null {
  return files.some((f) => f.includes(`/${folder}/${key}.`)) ? pictureSet(folder, key) : null;
}
