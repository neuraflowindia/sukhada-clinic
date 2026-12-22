/* signs.ts — the structure of the emergency page: which sign stands where, its place on the page (`id`, the same in all three
   languages) and its lines in the order they are read. The words: content/pages/emergency/<lang>.yaml, `signs.<key>`.
   One sign, one card (SignCard.astro):
     call    the card's first line, who to call: one of the shared lines (`act.…`), or 'own' (`signs.<key>.call`)
     steps   what to do, numbered in the order it is done
     dos     what to do, in no order: ticks
     nots    what not to do: crosses; the words begin with "Do not", "No" or "Nothing"
     also    a second case of the sign, after what you see
     notes   what else belongs to the sign, last
     cases   two cases side by side, each with its own picture (only the first card, which is as wide as two)
     picture src/assets/aid/<picture>.webp, words for whoever cannot see it in `signs.<key>.picture`
   `cased` lines open with the case they are for ("Known epilepsy: …"), drawn bold up to the colon. */
import type { SiteState } from '../../lib/site-state.ts';

export interface Line { key: string; cased?: true }
export interface Sign {
  key: string;
  id: string;
  call?: 'act.now' | 'act.speaker' | 'act.go' | 'own';
  see?: false;
  also?: Line[];
  steps?: Line[];
  dos?: Line[];
  nots?: string[];
  notes?: Line[];
  cases?: { key: string; picture: string }[];
  picture?: string;
}
/** The three grounds only tell the eye how far it has come: they carry no name. */
export interface Band { ground: 'blush' | 'sky' | 'sage'; signs: Sign[] }

const c = (key: string): Line => ({ key, cased: true });
const p = (key: string): Line => ({ key });

export const BANDS: Band[] = [
  { ground: 'blush', signs: [
    { key: 'notWaking', id: 'not-waking', call: 'act.speaker', cases: [{ key: 'breathing', picture: 'side' }, { key: 'notBreathing', picture: 'push' }], nots: ['dont'] },
    { key: 'choking', id: 'choking', call: 'act.speaker', picture: 'blows', steps: [p('blows'), p('pushes'), p('again'), c('limp')] },
    { key: 'stroke', id: 'stroke', call: 'act.now', picture: 'stroke', steps: [p('time'), p('side'), p('scan')], nots: ['dont'] },
    { key: 'chestPain', id: 'chest-pain', call: 'act.now', steps: [p('sit'), c('aspirin')], nots: ['dont'] },
    { key: 'breathing', id: 'breathing', call: 'act.now', steps: [p('sit'), p('inhaler')], nots: ['dont'] },
    { key: 'swelling', id: 'swelling', call: 'act.now', steps: [p('pen'), p('lie')], nots: ['dont'] },
    { key: 'fit', id: 'fit', call: 'own', steps: [p('clear'), c('after')], nots: ['dont', 'mouth'], notes: [c('also')] },
  ] },
  { ground: 'sky', signs: [
    { key: 'sugarLow', id: 'sugar', call: 'own', steps: [c('give'), p('again')], nots: ['dont'] },
    { key: 'sugarHigh', id: 'high-sugar', call: 'act.now', dos: [p('test'), p('bring')], nots: ['dont'] },
    { key: 'fever', id: 'fever', call: 'own', dos: [p('only')], nots: ['dont'] },
    { key: 'heat', id: 'heat', call: 'act.now', steps: [p('shade'), p('cool')], nots: ['dont', 'mouth'] },
    { key: 'pregnancy', id: 'pregnancy', call: 'own', dos: [p('side'), p('go')], notes: [p('night'), c('after'), c('labour')] },
    { key: 'child', id: 'child', call: 'act.go', also: [c('baby')], dos: [c('cold'), c('feed')], nots: ['dont', 'wait'] },
  ] },
  { ground: 'sage', signs: [
    { key: 'bleeding', id: 'bleeding', call: 'act.now', steps: [p('press'), p('more')], nots: ['dont'] },
    { key: 'burn', id: 'burn', call: 'own', see: false, steps: [p('water'), p('off'), p('cover')], nots: ['dont'] },
    { key: 'fall', id: 'fall', call: 'act.now', steps: [p('hold'), c('vomit')], nots: ['dont'] },
    { key: 'poison', id: 'poison', call: 'own', steps: [p('wash'), p('line'), p('packet')], nots: ['dont', 'mouth'] },
    { key: 'snake', id: 'snake', call: 'own', steps: [p('still'), p('go')], nots: ['dont', 'healer'] },
    { key: 'bite', id: 'bite', steps: [p('wash'), p('vaccine')], nots: ['dont', 'paste'] },
  ] },
];
export const SIGNS: Sign[] = BANDS.flatMap((b) => b.signs);
export const FIND_ID = 'signs';
export const OTHER_ID = 'something-else';
export const DESPAIR_ID = 'talk';
export const OTHER_LINES = ['blood', 'pain', 'urine', 'pad', 'leg', 'bp', 'shock'] as const;

/** Whether Dr. Meera gives her pregnancy patients a night number (the number itself is never printed here). */
export const nightNumber = (site: SiteState): boolean =>
  !!site.settings.afterHours?.tel && site.switches['show.gynaecologist'] !== false && site.switches['care.pregnancy'] !== false;

/** A sentence cut at its emergency numbers, so that each number is drawn as a link. */
export type Bit = { text: string } | { number: string; tel: string; label?: string };

export function bits(site: SiteState, key: string): Bit[] {
  const e = site.practice.emergency;
  const numbers: Record<string, { number: string; label?: string }> = {
    emergency: { number: e.general, label: site.t('actions.callEmergency') },
    ambulance: { number: e.ambulance, label: site.t('actions.callAmbulance') },
    pregnancyTransport: { number: e.pregnancyTransport },
    poisonLine: { number: e.poisonLine },
    talkLine: { number: e.talkLine },
  };
  const marked = site.t(`emergency:${key}`, Object.fromEntries(Object.keys(numbers).map((k) => [k, `\u0001${k}\u0001`])));
  return marked.split('\u0001').flatMap((part, i, all): Bit[] => {
    /* "112 or 108" never parts at a line's end */
    if (i % 2 === 0 && i > 0 && i < all.length - 1 && part.length < 6) return [{ text: part.replace(/ /g, '\u00A0') }];
    if (i % 2 === 0) return part ? [{ text: part }] : [];
    const { number, label } = numbers[part];
    return [{ number, tel: number.replace(/\s/g, ''), label }];
  });
}

/** The map asked for hospitals around the person who presses it. */
export const hospitalHref = (site: SiteState): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.t('emergency:head.hospitalSearch')).replace(/%20/g, '+')}`;
