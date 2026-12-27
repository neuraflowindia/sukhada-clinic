/* figure-data-fasting-day.ts — what the fasting-day figure draws beside its words (chunk 13 plan §5.1), in one place, so that
   a doctor can check it. The words of every moment are the article's (figure.ramzan.m1 …).
     tone    the sky behind the moment
     plate   'food' something is eaten · 'water' only water (or a little tea) · 'empty' nothing at all, not even water
     test    'due' always · 'ifUnwell' only when the reader feels unwell
     few     true where a reader under 65 on diet or metformin alone still tests: twice a day, and whenever they feel unwell.
             IDF-DAR 2021, chapter 7, 4.2: once or twice a day at low risk, several times a day with insulin or tablets that can push
             sugar too low, and everybody after iftar; chapter 12: from 65 on two or three times while fasting and once or twice
             after. In Ramzan just before iftar and two hours after it; in Navratri on waking and two hours after the evening
             meal (adapted, as its other tests are: the doctor confirms it) */
export type Tone = 'predawn' | 'morning' | 'midday' | 'afternoon' | 'sunset' | 'evening' | 'bedtime';
export interface Moment {
  key: string;
  tone: Tone;
  plate: 'food' | 'water' | 'empty';
  test: 'due' | 'ifUnwell';
  few?: true;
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
      { key: 'm1', tone: 'morning', plate: 'food', test: 'due', few: true },
      { key: 'm2', tone: 'midday', plate: 'food', test: 'due' },
      { key: 'm3', tone: 'afternoon', plate: 'food', test: 'ifUnwell' },
      { key: 'm4', tone: 'sunset', plate: 'food', test: 'due' },
      { key: 'm5', tone: 'evening', plate: 'water', test: 'due', few: true },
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
      { key: 'm5', tone: 'sunset', plate: 'food', test: 'due', few: true },
      { key: 'm6', tone: 'evening', plate: 'water', test: 'due', few: true },
      { key: 'm7', tone: 'bedtime', plate: 'water', test: 'ifUnwell' },
    ],
  },
];

/** What a reading means, highest first: the rows of the sugar scale (SugarScale.astro). `from` is the first number of a row, so
    90 still asks for a second test, 91 does not, and 300 is not yet "over 300". Under 70, over 300, and a second test within
    the hour at 70 to 90: IDF-DAR 2021 and the Indian consensus of 2019. 180 and more is above the target after a meal (ICMR's
    treatment workflow for type 2 diabetes): it ends no fast, but the doctor wants to see it. A morning of 250 or more: the
    article's own line. */
export const SUGAR_RANGE = { min: 50, max: 350, step: 1, start: 140 } as const;
export const SUGAR_ROWS = [
  { id: 'over', from: 301, tone: 'top' },
  { id: 'high', from: 250, tone: 'high' },
  { id: 'raised', from: 180, tone: 'pale' },
  { id: 'ok', from: 91, tone: 'ok' },
  { id: 'near', from: 70, tone: 'near' },
  { id: 'low', from: 50, tone: 'low' },
] as const;
