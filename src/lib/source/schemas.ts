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
  degrees: z.array(z.object({ id: recordId, degree: z.string(), college: localized, collegeShort: localized, year: z.number().int() })).min(1),
  council: localized,
  councilFull: localized,
  registration: z.string().min(1),
  inPracticeSince: z.number().int(),
  languages: z.array(z.enum(['en', 'hi'])).min(1),
  training: z.array(z.object({ id: recordId, title: localized, issuer: localized, issuerShort: localized.optional(), year: z.number().int() })),
  experience: z.array(z.object({ from: z.number().int(), to: z.number().int().optional(), role: localized, place: localized })).optional(),
  memberships: z.array(localized),
  certificates: z.array(z.object({ id: recordId, photo: z.string().regex(/^[a-z0-9-]+$/) })),
  fee: z.number().int().positive(),
  videoFee: z.number().int().positive(),
  sessions: z.array(session).min(1),
  leave: z.array(dateRange),
}).superRefine((d, ctx) => {
  const ids = [...d.degrees.map((x) => x.id), ...d.training.map((x) => x.id), 'registration'];
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: `an id is used twice among this doctor's degrees and training (${ids.join(', ')})` });
  for (const c of d.certificates) if (!ids.includes(c.id)) ctx.addIssue({ code: 'custom', message: `certificates: "${c.id}" is not one of ${ids.join(', ')}` });
});

/* A patient's review (chunk 05 §7.6; D-043: each review is about one doctor, named in `mentions`, and never names
   the other). `quote`, `name` (first name and initial) and `place` (a Lucknow area) are written in each language;
   `writtenIn` is the language the patient wrote in (the other two are faithful translations). */
const review = z
  .object({
    id: z.string(),
    quote: localized,
    writtenIn: z.enum(['en', 'hinglish', 'hi']),
    name: localized,
    place: localized,
    stars: z.number().int().min(1).max(5),
    care: z.string(),
    mentions: z.array(role).length(1),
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
    phone: z.object({ display: z.string(), international: z.string(), tel: z.string() }),
    whatsapp: z.object({ display: z.string(), international: z.string(), number: z.string().regex(/^\d+$/) }),
    email: z.email(),
    pndtRegistration: z.string(),
    clinicRegistration: z.string(),
    google: z.object({ rating: z.number(), reviewCount: z.number().int(), url: z.url() }),
    paymentModes: z.array(z.string()),
    receiptsForInsurance: z.boolean(),
    parkingSpaces: z.number().int(),
    arriveEarlyMinutes: z.number().int(),
    visitMinutes: z.string(),
    followUpFreeDays: z.number().int(),
    accreditation: z.array(z.unknown()),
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
    minChildAge: z.number().int().min(0),
    holidays: z.array(z.object({ date: isoDate, kind: z.enum(['closed', 'morningOnly']) })),
    afterHours: z.object({ display: z.string(), tel: z.string() }),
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
