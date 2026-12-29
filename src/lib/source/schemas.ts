/* The shapes of the data files in src/data/. A file that does not match fails the build (and shows an
   error under `astro dev`). plates.yaml belongs to the plates stream; it is read loosely here. */

import { z } from 'astro/zod';
import { articlesSchema } from './articles.ts';
import { checkupsSchema } from './checkups.ts';
import { questionGroupsSchema } from './question-groups.ts';

const localized = z.object({ en: z.string().min(1), hinglish: z.string().min(1), hi: z.string().min(1) });
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time as HH:MM (24-hour, India time)');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date as YYYY-MM-DD');
const role = z.enum(['physician', 'gynaecologist']);
const door = z.enum(['general', 'women']);

const session = z.object({ days: z.array(z.number().int().min(0).max(6)).min(1), from: hhmm, to: hhmm });
const dateRange = z.object({ from: isoDate, to: isoDate });

/** a degree's, course's or certificate's short id; `registration` is kept for the council's own certificate */
const recordId = z.string().regex(/^[a-z][a-z0-9-]*$/);

const doctor = z.object({
  order: z.number().int(),
  gender: z.enum(['male', 'female']),
  door,
  initials: z.string().min(1),
  initialsHi: z.string().min(1).optional(),
  name: z.object({ full: localized, short: localized, first: localized, slug: z.string().regex(/^[a-z][a-z-]*$/) }),
  phone: z.object({ display: z.string(), international: z.string(), tel: z.string().regex(/^\+\d+$/) }),
  whatsapp: z.object({ display: z.string(), international: z.string(), number: z.string().regex(/^\d+$/) }),
  email: z.email(),
  degrees: z.array(z.object({ id: recordId, degree: z.string(), title: localized.optional(), college: localized.optional(), collegeShort: localized.optional(), year: z.number().int().optional() })).min(1),
  council: localized,
  councilFull: localized,
  registration: z.string().min(1),
  inPracticeSince: z.number().int(),
  languages: z.array(z.enum(['en', 'hi'])).default([]),
  training: z.array(z.object({ id: recordId, title: localized, issuer: localized, year: z.number().int() })),
  experience: z.array(z.object({ from: z.number().int(), to: z.number().int().optional(), role: localized, place: localized })).optional(),
  honours: z.array(z.object({ id: recordId, title: localized, issuer: localized, year: z.number().int() })).default([]),
  memberships: z.array(localized),
  certificates: z.array(z.object({ id: recordId, photo: z.string().regex(/^[a-z0-9-]+$/) })),
  fee: z.number().int().positive(),
  /** only while video visits are offered */
  videoFee: z.number().int().positive().optional(),
  sessions: z.array(session).min(1),
  leave: z.array(dateRange),
}).superRefine((d, ctx) => {
  const ids = [...d.degrees.map((x) => x.id), ...d.training.map((x) => x.id), ...d.honours.map((x) => x.id), 'registration'];
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: `an id is used twice among this doctor's degrees, training and honours (${ids.join(', ')})` });
  for (const c of d.certificates) if (!ids.includes(c.id)) ctx.addIssue({ code: 'custom', message: `certificates: "${c.id}" is not one of ${ids.join(', ')}` });
});

/* A patient's review: `quote` and `name` (first name and initial) in each language; `writtenIn` is the language the patient wrote
   in (the other two are translations). `about`: the one doctor it speaks of; without it, it speaks of the clinic. */
const review = z.strictObject({
  id: recordId,
  writtenIn: z.enum(['en', 'hinglish', 'hi']),
  about: role.optional(),
  name: localized,
  quote: localized,
});

export const practiceSchema = z.object({
  clinic: z.object({
    name: localized,
    short: localized,
    since: z.number().int(),
    address: z.object({
      line1: localized,
      city: localized,
      area: localized,
      postcode: z.string(),
      state: localized,
      stateCode: z.string(),
      country: z.string(),
    }),
    landmark: localized,
    pin: z.object({ lat: z.number(), lng: z.number() }),
    pndtRegistration: z.string().min(1).optional(),
    clinicRegistration: z.string().min(1).optional(),
    google: z.object({ rating: z.number().optional(), reviewCount: z.number().int().optional(), url: z.url() }),
    paymentModes: z.array(z.enum(['upi', 'cash', 'card'])).min(1),
    arriveEarlyMinutes: z.number().int(),
    visitMinutes: z.number().int().positive(),
    accreditation: z.array(z.object({ id: z.string(), name: localized, short: localized, body: localized, number: z.string().optional(), until: isoDate.optional() })),
    facilities: z.array(z.object({ id: z.string(), switch: z.string().optional(), text: localized })),
  }),
  emergency: z.object({ general: z.string(), ambulance: z.string(), pregnancyTransport: z.string(), poisonLine: z.string(), talkLine: z.string() }),
  doctors: z.object({ physician: doctor, gynaecologist: doctor }),
  reviews: z.array(review),
});

export const switchesSchema = z.object({
  groups: z.array(
    z.object({
      label: z.string(),
      switches: z.array(z.object({ key: z.string().min(1), label: z.string(), default: z.boolean(), off: z.string() })),
    }),
  ),
  settings: z.object({
    holidays: z.array(z.object({ date: isoDate, kind: z.enum(['closed', 'morningOnly']) })),
    siteUrl: z.url(),
  }),
});

export const careSchema = z.object({
  doors: z.array(z.object({ id: door, path: z.string().startsWith('/'), lead: role.nullable(), plates: z.array(z.string()), title: localized, menu: localized })),
  pages: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]+$/),
      door,
      lead: role,
      with: role.optional(),
      plates: z.array(z.string()),
      variant: z.enum(['standard', 'twoDoctor', 'quiet']),
      listed: z.boolean().default(true),
      title: localized,
      menu: localized,
    }),
  ),
});

export const platesSchema = z.record(z.string(), z.unknown());

export const DATA_SCHEMAS = {
  practice: practiceSchema,
  switches: switchesSchema,
  care: careSchema,
  plates: platesSchema,
  articles: articlesSchema,
  checkups: checkupsSchema,
  'question-groups': questionGroupsSchema,
} as const;

export type PracticeFile = z.infer<typeof practiceSchema>;
export type SwitchesFile = z.infer<typeof switchesSchema>;
export type CareFile = z.infer<typeof careSchema>;
