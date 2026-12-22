/* problems.ts — each doctor's problems, in one place: read by Home's body band (HeroBody.astro, which adds where each
   one sits on the figure), by a doctor's page ("What Dr. Arjun looks after", DoctorCare.astro) and by the condition
   page (condition.ts). The words of a problem's card are in content/problems/<lang>.yaml under "<role>.<key>"; its
   everyday name is Home's; its address is problemHref(). */
import type { SiteState } from './site-state.ts';
import { DOOR_OF_ROLE, type CarePage, type DoorId, type Lang, type Role } from './types.ts';
import { careVisible } from './content.ts';

export interface Problem {
  /** the word key inside content/problems, after the doctor's role */
  key: string;
  role: Role;
  /** the word key of the everyday name ("home:body.labels.physician.sugar") */
  name: string;
  /** the care page it belongs to; its switch (`care.<id>`) takes the problem away. null: no care page of its own */
  care: string | null;
  /** it stands on its door's page only: Home's figure and the doctor's own list leave it out */
  pageOnly?: true;
}

type Row = [key: string, group: 'labels' | 'chips', care: string | null, pageOnly?: true];
const of = (role: Role, rows: Row[]): Problem[] =>
  rows.map(([key, group, care, pageOnly]) => ({ key, role, name: `home:body.${group}.${role}.${key}`, care, ...(pageOnly && { pageOnly }) }));

/** In the order a doctor's page lists them: what people come for most, first. */
export const PROBLEMS: Record<Role, Problem[]> = {
  physician: of('physician', [
    ['sugar', 'labels', 'diabetes'],
    ['heart', 'labels', 'heart-and-blood-pressure'],
    ['thyroid', 'labels', 'thyroid'],
    ['fever', 'chips', 'fever-and-infections'],
    ['lungs', 'labels', 'cough-and-breathing'],
    ['kidneys', 'labels', 'kidney-and-urine'],
    ['stomach', 'labels', 'acidity-and-stomach'],
    ['tiredness', 'chips', 'tiredness'],
    ['olderParent', 'chips', 'older-parents'],
  ]),
  gynaecologist: of('gynaecologist', [
    ['periods', 'labels', 'periods'],
    ['pregnancy', 'labels', 'pregnancy'],
    ['pcos', 'labels', 'pcos'],
    ['tryingForBaby', 'labels', 'trying-for-a-baby'],
    ['menopause', 'chips', 'menopause'],
    ['discharge', 'chips', 'infections-and-discharge'],
    ['familyPlanning', 'chips', 'contraception'],
    ['pregnancyNumbers', 'labels', 'pregnancy-with-diabetes-or-bp', true],
    ['screening', 'labels', 'screening', true],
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

/** A doctor's problems whose switches are on, in order; with `all`, also those that stand on the door's page only. */
export function problemsOf(site: SiteState, role: Role, { all = false } = {}): Problem[] {
  return PROBLEMS[role].filter((p) => {
    if (p.pageOnly && !all) return false;
    const page = carePageOf(site, p);
    return !page || careVisible(site, page);
  });
}

/** A door has a page once that page's words are written (content/pages/condition/<lang>.yaml, one group per door). */
export function doorHasPage(site: SiteState, door: DoorId): boolean {
  return site.has(`condition:${door}.meta.title`);
}

/** The address of the problem's section on its door's page, or null: no page yet, no section of its own, or switched off. */
export function problemHref(site: SiteState, p: Problem, lang: Lang = site.lang): string | null {
  const page = carePageOf(site, p);
  if (!page || !careVisible(site, page) || !doorHasPage(site, DOOR_OF_ROLE[p.role])) return null;
  return site.routes.path(`care:${page.id}`, lang);
}
