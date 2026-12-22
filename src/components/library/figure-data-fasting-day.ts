/* figure-data-fasting-day.ts — what the fasting-day figure draws beside its words (chunk 13 plan §5.1), in one place, so that
   a doctor can check it. The words of every moment are the article's (figure.ramzan.m1 …).
     tone    the sky behind the moment
     plate   'food' something is eaten · 'water' only water (or a little tea) · 'empty' nothing at all, not even water
     test    'due' always · 'ifUnwell' only when the reader feels unwell */
export type Tone = 'predawn' | 'morning' | 'midday' | 'afternoon' | 'sunset' | 'evening' | 'bedtime';
export interface Moment {
  key: string;
  tone: Tone;
  plate: 'food' | 'water' | 'empty';
  test: 'due' | 'ifUnwell';
}
export interface FastDay {
  id: 'navratri' | 'ramzan';
  moments: Moment[];
}

/** Navratri first: it is the first named in the article's title. The figure opens on the fast that comes next (`fasts` in
    src/data/articles.yaml). */
export const FAST_DAYS: FastDay[] = [
  {
    id: 'navratri',
    moments: [
      { key: 'm1', tone: 'morning', plate: 'food', test: 'due' },
      { key: 'm2', tone: 'midday', plate: 'food', test: 'due' },
      { key: 'm3', tone: 'afternoon', plate: 'food', test: 'ifUnwell' },
      { key: 'm4', tone: 'sunset', plate: 'food', test: 'due' },
      { key: 'm5', tone: 'evening', plate: 'water', test: 'due' },
      { key: 'm6', tone: 'bedtime', plate: 'water', test: 'ifUnwell' },
    ],
  },
  {
    id: 'ramzan',
    moments: [
      { key: 'm1', tone: 'predawn', plate: 'food', test: 'due' },
      { key: 'm2', tone: 'morning', plate: 'empty', test: 'due' },
      { key: 'm3', tone: 'midday', plate: 'empty', test: 'due' },
      { key: 'm4', tone: 'afternoon', plate: 'empty', test: 'due' },
      { key: 'm5', tone: 'sunset', plate: 'food', test: 'due' },
      { key: 'm6', tone: 'evening', plate: 'water', test: 'due' },
      { key: 'm7', tone: 'bedtime', plate: 'water', test: 'ifUnwell' },
    ],
  },
];

/** What a reading means, in the order of the numbers, then the signs that count more than any number. `stop`: the fast ends.
    `low` also says what to do when the second reading is still low, and when nothing may be given by mouth. */
export const LIMITS = [
  { key: 'low', kind: 'stop' },
  { key: 'near', kind: 'test' },
  { key: 'morning', kind: 'test' },
  { key: 'high', kind: 'stop' },
  { key: 'unwell', kind: 'stop' },
] as const;
