/* articles.ts — the shape of src/data/articles.yaml: the health library's articles, in the order in which they stand.
   An article's words are in src/content/articles/<slug>/<lang>.yaml. No imports from Astro but its zod: the schema runs in the
   content loader and in scripts alike. */
import { z } from 'astro/zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date as YYYY-MM-DD');
/** a day of every year */
const yearly = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'day as MM-DD');

export const articleSchema = z.object({
  /** its address, /health-library/<slug>, and its folder in src/content/articles */
  slug: z.string().regex(/^[a-z][a-z0-9-]*$/),
  author: z.enum(['physician', 'gynaecologist']),
  written: date,
  /** the day on which its doctor read and approved it; absent until that has happened */
  checked: date.optional(),
  /** its still life: a key of src/assets/articles */
  picture: z.string().regex(/^[a-z][a-z0-9-]*$/),
  /** the one figure it stands around */
  figure: z.enum(['fastingDay', 'dengueDays', 'vaccineCard', 'ironPlate', 'periodKit', 'sayings']),
  /** the fasts to come, in order (the fasting article): first and last day; `about` where the moon decides the first */
  fasts: z.array(z.object({ fast: z.enum(['navratri', 'ramzan']), from: date, to: date, about: z.boolean().optional() })
    .refine((x) => x.from <= x.to, 'a fast ends before it begins')).optional(),
  /** the stretches of the year in which it stands first on the library's page, and why (`list.lead.<why>` in its words); `day`: a yearly date */
  leads: z.array(z.object({ why: z.string().regex(/^[a-z][a-zA-Z]*$/), from: yearly, to: yearly, day: yearly.optional() })
    .refine((x) => x.from <= x.to, 'a lead ends before it begins; split it at the New Year')
    .refine((x) => !x.day || x.day >= x.to, 'its day is over before the lead ends')).optional(),
  /** questions on the library's page that open this article at the right place: `ask` its words (`list.asks.<ask>`), `to` the
      anchor, `number` what its scale starts on (within the scale's own range) */
  asks: z.array(z.object({ ask: z.string().regex(/^[a-z][a-zA-Z0-9]*$/), to: z.string().regex(/^[a-z][a-zA-Z0-9-]*$/), number: z.number().optional() })).optional(),
  /** the guidelines it rests on: their addresses, in the order of their names in the article's words (`sources`) */
  sources: z.array(z.url({ protocol: /^https$/ })).min(1),
  /** the problems it belongs to, "<role>.<key>" as in lib/problems.ts */
  problems: z.array(z.string().regex(/^(physician|gynaecologist)\.[a-zA-Z]+$/)),
});

export const articlesSchema = z.object({
  articles: z.array(articleSchema).refine((list) => new Set(list.map((a) => a.slug)).size === list.length, 'a slug stands twice'),
});

export type Article = z.infer<typeof articleSchema>;
