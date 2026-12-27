/* question-groups.ts — the shape of src/data/question-groups.yaml: the groups of the page /questions with their questions in
   order, the everyday words its find box looks in, the one next step under an answer, and the words that bring a warning first. */
import { z } from 'astro/zod';

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);

export const questionGroupsSchema = z.object({
  /** asked most often: these stand open before the groups, in this order */
  most: z.array(id).min(1),
  groups: z.array(
    z.object({
      id,
      questions: z.array(
        z.object({
          /** a question of src/content/questions */
          id,
          /** everyday words for it in all three languages, with the usual misspellings; never shown */
          find: z.string().min(1),
          /** the one next step under its answer: a page key of lib/routes.ts (`care:diabetes`, `visit#fees`), `book` or `directions` */
          go: z.string().optional(),
        }),
      ),
    }),
  ),
  /** chest pain, a heart attack, trouble breathing: their own line stands first ("even mild") */
  chest: z.array(z.string()),
  /** typed words that are a sign of danger: the emergency line stands first (every word of an entry has to be typed; `a|b`: one of them) */
  danger: z.array(z.string()),
  /** the danger words that are about poison: the free poison line stands under the emergency line */
  poison: z.array(z.string()).default([]),
  /** typed words of someone in despair: the free line for mental health stands first */
  low: z.array(z.string()),
  /** the whole words for the loss of a pregnancy: one quiet row, nothing else (D-073) */
  loss: z.array(z.string()).default([]),
  /** what hurts, by care page (care.yaml): a match shows that problem's row */
  problems: z.record(z.string(), z.string()),
}).superRefine((file, ctx) => {
  const ids = file.groups.flatMap((g) => g.questions.map((q) => q.id));
  const twice = ids.filter((x, i) => ids.indexOf(x) !== i);
  const unknown = file.most.filter((x) => !ids.includes(x));
  if (unknown.length) ctx.addIssue({ code: 'custom', message: `most: no group holds ${unknown.join(', ')}` });
  if (twice.length) ctx.addIssue({ code: 'custom', message: `a question stands in two groups: ${twice.join(', ')}` });
});

export type QuestionGroups = z.infer<typeof questionGroupsSchema>;
