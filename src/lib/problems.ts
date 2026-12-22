/* problems.ts — each doctor's problems, in one place: read by Home's body band (HeroBody.astro, which adds where each
   one sits on the figure) and by a doctor's page ("What Dr. Arjun looks after", DoctorCare.astro). The words of a
   problem's card are in content/problems/<lang>.yaml under "<role>.<key>"; its everyday name is Home's. */
import type { SiteState } from './site-state.ts';
import type { CarePage, Role } from './types.ts';
import { careVisible } from './content.ts';

export interface Problem {
  /** the word key inside content/problems, after the doctor's role */
  key: string;
  role: Role;
  /** the word key of the everyday name ("home:body.labels.physician.sugar") */
  name: string;
  /** the care page it belongs to; its switch (`care.<id>`) takes the problem away. null: no care page of its own */
  care: string | null;
}

type Row = [key: string, group: 'labels' | 'chips', care: string | null];
const of = (role: Role, rows: Row[]): Problem[] => rows.map(([key, group, care]) => ({ key, role, name: `home:body.${group}.${role}.${key}`, care }));

/** In the order a doctor's page lists them: what people come for most, first. */
export const PROBLEMS: Record<Role, Problem[]> = {
  physician: of('physician', [
    ['sugar', 'labels', 'diabetes'],
    ['heart', 'labels', 'heart-and-blood-pressure'],
    ['thyroid', 'labels', 'thyroid'],
    ['fever', 'chips', 'fever-and-infections'],
    ['lungs', 'labels', null],
    ['stomach', 'labels', null],
    ['kidneys', 'labels', null],
    ['tiredness', 'chips', null],
    ['olderParent', 'chips', 'older-parents'],
  ]),
  gynaecologist: of('gynaecologist', [
    ['pregnancy', 'labels', 'pregnancy'],
    ['periods', 'labels', 'periods'],
    ['pcos', 'labels', 'pcos'],
    ['tryingForBaby', 'labels', 'trying-for-a-baby'],
    ['menopause', 'chips', 'menopause'],
    ['discharge', 'chips', 'infections-and-discharge'],
    ['familyPlanning', 'chips', 'contraception'],
  ]),
};

/** One problem by its key; an unknown key is a build fault. */
export function problem(role: Role, key: string): Problem {
  const p = PROBLEMS[role].find((x) => x.key === key);
  if (!p) throw new Error(`problems: no problem "${role}.${key}"`);
  return p;
}

/** The problem's care page, or null while it has none in care.yaml. */
export function carePageOf(site: SiteState, p: Problem): CarePage | null {
  return (p.care && site.care.pages.find((x) => x.id === p.care)) || null;
}

/** A doctor's problems whose switches are on, in order. */
export function problemsOf(site: SiteState, role: Role): Problem[] {
  return PROBLEMS[role].filter((p) => {
    const page = carePageOf(site, p);
    return !page || careVisible(site, page);
  });
}
