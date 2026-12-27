/* checkups.ts — the shape of src/data/checkups.yaml: what each check-up holds and what every test and vaccine costs. The page's
   words are in src/content/pages/checkups. A name that stands nowhere (a test, a thing) stops the build. */
import { z } from 'astro/zod';

const id = z.string().regex(/^[a-z][a-zA-Z0-9-]*$/);
const rupees = z.number().int().positive();
/** switches joined by "&", as in the word files (lib/switches.ts, evalCondition) */
const condition = z.string().min(1);
const hour = z.number().int().min(0).max(23);
const areas = z.array(z.string().min(1)).min(1);
const price = { price: rupees, from: z.literal(true).optional() };

/** the things that can stand on the tray: pictures of src/assets/checkup */
export const THINGS = ['cuff', 'tubes', 'tape', 'torch', 'vials', 'ecg', 'cup', 'fork', 'glasses', 'pills', 'pot', 'watch', 'goldtube', 'shoes', 'tea', 'meter', 'month', 'cloth', 'risk', 'clock'] as const;
const thing = z.enum(THINGS);
export type Thing = (typeof THINGS)[number];

/** the three buttons over the vaccines: 18 to 49, 50 and over, pregnant */
const age = z.enum(['adult', 'older', 'pregnant']);
export type Age = z.infer<typeof age>;

export const checkupsSchema = z.object({
  days: z.number().int().positive(),
  tests: z.record(id, z.object({ ...price, when: z.enum(['now', 'day', 'days']), needs: condition.optional() })),
  counted: z.object({ blood: z.number().int().positive(), urine: z.number().int().positive(), cholesterol: z.number().int().positive() }),
  checkups: z.array(z.object({
    id: z.string().regex(/^[a-z][a-z-]*$/),
    words: id,
    doctor: z.enum(['physician', 'gynaecologist']),
    from: z.number().int().positive().optional(),
    minutes: z.number().int().positive(),
    /** booked for somebody else: the booking opens on the parent's name and age */
    forOther: z.boolean().default(false),
    tests: z.array(id).min(1),
    prepare: z.array(id).min(1),
    rows: z.array(z.object({ id, thing, when: condition.optional() })).min(1),
    /** the report drawn beside "After the check-up": printed lines, one value ringed by pen, and the next date */
    report: z.object({
      lines: z.array(z.object({ id, value: z.union([z.string().min(1), z.number()]).transform(String).optional(), says: id, ring: z.literal(true).optional() })).length(4),
      next: z.object({ months: z.number().int().positive(), as: z.enum(['checkup', 'visit']) }),
    }),
  })).min(1),
  testsTray: z.array(z.object({ thing, needs: condition.optional() })).min(1),
  homeSamples: z.object({ from: hour, till: hour, askBy: hour, price: rupees, areas: z.object({ en: areas, hinglish: areas, hi: areas }) }),
  vaccines: z.record(id, z.object({ ...price, booster: rupees.optional(), doses: z.number().int().min(2).optional(), due: z.array(age).min(1).optional() })),
  hpv: z.object(price),
}).superRefine((file, ctx) => {
  const wrong = (message: string) => ctx.addIssue({ code: 'custom', message });
  const ids = file.checkups.map((c) => c.id);
  if (new Set(ids).size !== ids.length) wrong(`a check-up stands twice: ${ids.join(', ')}`);
  for (const c of file.checkups) {
    for (const t of c.tests) if (!file.tests[t]) wrong(`${c.id}: there is no test "${t}"`);
    const rows = c.rows.map((r) => r.id);
    if (new Set(rows).size !== rows.length) wrong(`${c.id}: a row stands twice`);
    const shown = c.rows.map((r) => r.thing);
    if (new Set(shown).size !== shown.length) wrong(`${c.id}: two rows show the same thing`);
    if (c.report.lines.filter((l) => l.ring && l.value).length !== 1) wrong(`${c.id}: the report rings one value, no more and no fewer`);
  }
  if (file.homeSamples.till <= file.homeSamples.from) wrong('homeSamples: "till" is not after "from"');
});

export type CheckupsFile = z.infer<typeof checkupsSchema>;
