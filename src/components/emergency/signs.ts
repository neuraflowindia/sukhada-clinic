/* signs.ts — the structure of the emergency page: which sign stands where, its place on the page (`id`, the same in all three
   languages) and its lines in the order they are read. The words: content/pages/emergency/<lang>.yaml, `signs.<key>`.
   One sign, one card (SignCard.astro):
     call    the card's first line, who to call, beside the two buttons: one of the shared lines (`act.…`), or 'own' (`signs.<key>.call`)
     none    before anything else: another card is the right one (a link to it), `signs.<key>.none`
     steps   what to do, numbered in the order it is done
     dos     what to do, in no order: ticks
     nots    what not to do: crosses; the words begin with "Do not", "No" or "Nothing"
     also    a second case of the sign, after what you see
     notes   what else belongs to the sign, last
     stops   last of all: if breathing stops, the way to the chest pushes (`act.stops`)
     check   how to tell which of the two cases it is, before both
     cases   two cases, the deadly one first, each with its own picture, and its steps, or one line of words (only the first card, as
             wide as two)
     picture src/assets/aid/<picture>.webp (its place on the cloth: Aid.astro), words for whoever cannot see it in `signs.<key>.picture`
     small   the same act as a stamp, in the list of signs: src/assets/aid-small/<small>.webp (scripts/make-aid-thumbs.mjs)
   `cased` lines open with the case they are for ("Known epilepsy: …"), drawn bold up to the colon. */
import type { SiteState } from '../../lib/site-state.ts';

export interface Line { key: string; cased?: true }
export interface Sign {
  key: string;
  id: string;
  small: string;
  call?: 'act.now' | 'act.speaker' | 'act.go' | 'own';
  none?: string;
  see?: false;
  also?: Line[];
  steps?: Line[];
  dos?: Line[];
  nots?: string[];
  notes?: Line[];
  stops?: true;
  check?: string;
  cases?: { key: string; picture: string; steps?: Line[]; notes?: Line[] }[];
  picture?: string;
}
/** Three groups, the same in the list and over the cards: their names are `groups.<ground>`. */
export interface Band { ground: 'blush' | 'sky' | 'sage'; signs: Sign[] }

const c = (key: string): Line => ({ key, cased: true });
const p = (key: string): Line => ({ key });

/* On a laptop the cards stand two by two, so the order inside a group is also who stands beside whom. */
export const BANDS: Band[] = [
  { ground: 'blush', signs: [
    { key: 'notWaking', id: 'not-waking', small: 'side', call: 'act.speaker', check: 'check', cases: [
      { key: 'notBreathing', picture: 'push', steps: [p('floor'), p('hands'), p('push'), p('keep')], notes: [c('child'), c('baby')] },
      { key: 'breathing', picture: 'side' },
    ], nots: ['dont'] },
    { key: 'choking', id: 'choking', small: 'blows', call: 'act.speaker', picture: 'blows', steps: [p('blows'), p('pushes'), p('again'), c('limp')] },
    { key: 'stroke', id: 'stroke', small: 'stroke-face', call: 'act.now', picture: 'stroke', steps: [p('time'), p('side'), p('scan')], nots: ['dont'] },
    { key: 'chestPain', id: 'chest-pain', small: 'chest', call: 'act.now', picture: 'chest', steps: [p('sit'), c('aspirin')], nots: ['dont'], stops: true },
    { key: 'breathing', id: 'breathing', small: 'breath', call: 'act.now', none: 'not-waking', picture: 'breath', steps: [p('sit'), p('inhaler')], nots: ['dont'] },
    { key: 'swelling', id: 'swelling', small: 'swollen', call: 'act.now', picture: 'legs', steps: [p('pen'), p('lie')], nots: ['dont'], stops: true },
    { key: 'fit', id: 'fit', small: 'fit', call: 'own', picture: 'fit', steps: [p('clear'), c('after')], nots: ['dont', 'mouth'], notes: [c('also')] },
  ] },
  { ground: 'sky', signs: [
    { key: 'sugarLow', id: 'sugar', small: 'sip', call: 'own', picture: 'sip', steps: [c('give'), p('again'), p('better')], nots: ['dont'] },
    { key: 'sugarHigh', id: 'high-sugar', small: 'meter', call: 'act.now', picture: 'meter', dos: [p('test'), p('bring')], nots: ['dont'] },
    { key: 'fever', id: 'fever', small: 'thermometer', call: 'own', picture: 'thermometer', dos: [p('only')], nots: ['dont'] },
    { key: 'heat', id: 'heat', small: 'heat', call: 'act.now', picture: 'heat', steps: [p('shade'), p('cool')], nots: ['dont', 'mouth'] },
    { key: 'pregnancy', id: 'pregnancy', small: 'left', call: 'own', picture: 'left', dos: [p('side'), p('go')], notes: [p('night'), c('after'), c('labour')] },
    { key: 'child', id: 'child', small: 'baby', call: 'act.go', picture: 'baby', also: [c('baby')], dos: [c('cold'), c('feed')], nots: ['dont', 'wait'] },
  ] },
  { ground: 'sage', signs: [
    { key: 'bleeding', id: 'bleeding', small: 'press', call: 'act.now', picture: 'press', steps: [p('press'), p('more')], nots: ['dont'], stops: true },
    { key: 'burn', id: 'burn', small: 'tap', call: 'own', see: false, picture: 'tap', steps: [p('water'), p('off'), p('cover')], nots: ['dont'], stops: true },
    { key: 'fall', id: 'fall', small: 'fall', call: 'act.now', picture: 'head', steps: [p('hold'), c('vomit')], nots: ['dont'], stops: true },
    { key: 'bite', id: 'bite', small: 'wash', picture: 'wash', steps: [p('wash'), p('vaccine')], nots: ['dont', 'paste'] },
    { key: 'poison', id: 'poison', small: 'packet', call: 'own', picture: 'packet', steps: [p('wash'), p('line'), p('packet')], nots: ['dont', 'mouth'], stops: true },
    { key: 'snake', id: 'snake', small: 'splint', call: 'own', picture: 'splint', steps: [p('still'), p('go')], nots: ['dont', 'healer'] },
  ] },
];
export const SIGNS: Sign[] = BANDS.flatMap((b) => b.signs);
export const FIND_ID = 'signs';
export const OTHER_ID = 'something-else';
export const DESPAIR_ID = 'talk';
export const OTHER_LINES = ['blood', 'pain', 'urine', 'pad', 'leg', 'bp', 'drowning', 'shock'] as const;

/** Whether Dr. Meera gives her pregnancy patients a night number (the number itself is never printed here). */
export const nightNumber = (site: SiteState): boolean =>
  !!site.settings.afterHours?.tel && site.switches['show.gynaecologist'] !== false && site.switches['care.pregnancy'] !== false;

/** The four acts on the sheet for the fridge: each with a small picture and a few words (`sheet.<picture>`). */
export const SHEET_ACTS = ['push', 'blows', 'press', 'tap'] as const;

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
