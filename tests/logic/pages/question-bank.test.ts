/* What the answers of the question bank say about the clinic is what the clinic's own data say: the days in words, the fee, each
   doctor's own number; and nothing the clinic does not do is named. */
import { describe, expect, test } from 'vitest';
import { askGroups } from '../../../src/components/questions/book.ts';
import { formatRupees } from '../../../src/lib/i18n.ts';
import { siteAt, type SiteState } from './site-words.ts';

const PAGES = ['/questions', '/hinglish/questions', '/hi/questions'];
const all = (site: SiteState) => askGroups(site).flatMap((g) => g.questions);
const answer = (site: SiteState, id: string): string => all(site).find((q) => q.id === id)!.a;

test('"In the evening, from Monday to Saturday. On Sunday, in the morning only." is what practice.yaml says of both doctors', async () => {
  for (const d of (await siteAt('/')).practice.doctors) {
    const on = (evening: boolean): number[] => [...new Set(d.sessions.filter((s) => (s.from >= '16:00') === evening).flatMap((s) => s.days))].sort((a, b) => a - b);
    expect(on(true), `${d.role}: evenings`).toEqual([1, 2, 3, 4, 5, 6]);
    expect(on(false), `${d.role}: mornings`).toEqual([0, 1, 2, 3, 4, 5, 6]);
  }
});

describe.each(PAGES)('%s', (path) => {
  test('the fee and the worried mother-to-be’s number come from the clinic’s data', async () => {
    const site = await siteAt(path), her = site.practice.doctors.find((d) => d.role === 'gynaecologist')!;
    expect(answer(site, 'cost')).toContain(formatRupees(her.fee));
    expect(answer(site, 'pregnancy-worry')).toContain(site.words.values['phone.gynaecologist']);
  });

  test('nothing the clinic does not do is named', async () => {
    const gone = /video|वीडियो|insurance|इंश्योरेंस|ayushman|आयुष्मान|cashless|home visit|attendant|सहायक|at night|raat ka number|रात का नंबर|\bcard\b(?! too)|\blift\b|लिफ़्ट|front desk|फ़्रंट डेस्क/i;
    for (const q of all(await siteAt(path))) if (q.id !== 'bring') expect(`${q.q} ${q.a}`, q.id).not.toMatch(gone);   // `bring` names the mother and child card
  });

  test('an answer about danger names the emergency number', async () => {
    const site = await siteAt(path), number = site.practice.emergency.general;
    for (const id of ['emergency', 'closed', 'worse', 'pregnancy-worry', 'fever-diseases', 'heart-specialist', 'first-pregnancy-visit', 'whatsapp-reports']) expect(answer(site, id), id).toContain(number);
  });
});
