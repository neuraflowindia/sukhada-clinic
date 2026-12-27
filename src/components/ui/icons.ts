/* icons.ts — the names in the one icon sprite (src/assets/icons/sprite.svg). The Icon component takes one of these.
   The sprite is a separate, cached file (hashed by the build), so pages stay light and every page shares it. */
import spriteUrl from '../../assets/icons/sprite.svg?url';

export const ICONS = [
  'phone', 'whatsapp', 'calendar', 'clock', 'map-pin', 'video', 'report', 'prescription', 'rupee', 'wheelchair',
  'parking', 'lift', 'search', 'magnify', 'menu', 'close', 'check', 'alert', 'info', 'chevron-right', 'chevron-down',
  'arrow-left', 'arrow-right', 'user', 'heart', 'lungs', 'brain', 'bone', 'eye', 'stethoscope', 'child', 'sound-on',
  'sound-off', 'play', 'replay', 'plus', 'minus', 'pancreas', 'uterus', 'pregnancy', 'thyroid', 'drop', 'language',
  'sun', 'moon', 'textsize', 'star', 'star-line', 'external', 'mail', 'users', 'ambulance', 'hospital', 'directions',
  'home', 'meal', 'pill', 'tobacco', 'cup', 'cubes', 'printer', 'bin', 'hand',
] as const;

export type IconName = (typeof ICONS)[number];

/** The address of one icon inside the sprite, for <use href>. */
export const iconHref = (name: IconName): string => `${spriteUrl}#i-${name}`;
