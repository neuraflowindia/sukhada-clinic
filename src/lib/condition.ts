/* condition.ts — how a condition page (T4) is put together (chunk 08 plan §4, D-082; chunk 16 plan §4): its chapters in the
   order families think (his: a number on a report, this week, a while; hers: every month, nine months, through the years),
   and the problems of each. A problem's name, switch and address are lib/problems.ts; its words are its card's
   (content/problems) and the page's own (content/pages/condition). */
import type { DoorId, Role } from './types.ts';
import { problemsOf, type Problem } from './problems.ts';
import { careVisible } from './content.ts';
import type { SiteState } from './site-state.ts';
import { DOOR_OF_ROLE } from './types.ts';

export type ChapterId = 'number' | 'week' | 'while' | 'month' | 'nine' | 'years';
/** what a problem's own tool is */
export type Tool = 'sugarChart' | 'bpChart' | 'tshRows' | 'steps' | 'notes' | 'checklist' | 'periodCheck' | 'weekFinder' | 'rows';
export interface Section extends Problem {
  /** the section's address on the page: its care page's id */
  id: string;
  tool: Tool;
  /** the picture's key in the plate registry */
  picture: string;
}
export interface Chapter {
  id: ChapterId;
  sections: Section[];
}

/** In the order the page shows them. */
const PLAN: Partial<Record<DoorId, Array<{ id: ChapterId; sections: Array<[key: string, tool: Tool, picture: string]> }>>> = {
  general: [
    { id: 'number', sections: [['sugar', 'sugarChart', 'sugar-meter'], ['heart', 'bpChart', 'bp-monitor'], ['thyroid', 'tshRows', 'thyroid']] },
    { id: 'week', sections: [['fever', 'steps', 'thermometer'], ['lungs', 'steps', 'lungs'], ['kidneys', 'steps', 'kidneys']] },
    { id: 'while', sections: [['stomach', 'notes', 'stomach'], ['tiredness', 'notes', 'blood-tube'], ['olderParent', 'checklist', 'pill-organiser']] },
  ],
  women: [
    { id: 'month', sections: [['periods', 'periodCheck', 'month-page'], ['pcos', 'notes', 'ovary'], ['discharge', 'rows', 'swab-tube']] },
    { id: 'nine', sections: [['tryingForBaby', 'notes', 'two-cups'], ['pregnancy', 'weekFinder', 'pregnancy-wheel'], ['pregnancyNumbers', 'bpChart', 'bp-monitor']] },
    { id: 'years', sections: [['familyPlanning', 'rows', 'contraception'], ['screening', 'rows', 'womb-pink'], ['menopause', 'notes', 'hand-fan']] },
  ],
};

/** The address of a problem's own tool, where the instruments on the tray in the first screen lead ("What does my number mean?"). */
export const TOOL_ID: Partial<Record<string, string>> = { sugar: 'sugar-number', heart: 'bp-number', thyroid: 'tsh-number', periods: 'period-check', pregnancy: 'my-weeks', pregnancyNumbers: 'bp-in-pregnancy' };

/** The doctor whose page it is. */
export const roleOfDoor = (door: DoorId): Role => (Object.keys(DOOR_OF_ROLE) as Role[]).find((r) => DOOR_OF_ROLE[r] === door)!;

/** The page's chapters with the problems whose switches are on; a chapter left empty is left out. */
export function chaptersOf(site: SiteState, door: DoorId): Chapter[] {
  const plan = PLAN[door];
  if (!plan) return [];
  const on = new Map(problemsOf(site, roleOfDoor(door), { all: true }).map((p) => [p.key, p]));
  return plan
    .map(({ id, sections }) => ({
      id,
      sections: sections.flatMap(([key, tool, picture]) => {
        const p = on.get(key);
        return p?.care ? [{ ...p, id: p.care, tool, picture }] : [];
      }),
    }))
    .filter((c) => c.sections.length > 0);
}

/** The quiet section after the chapters (after a pregnancy loss), or null where the page has none or its switch is off.
    It is never part of a chapter: it is the last, quiet line of the page's two lists, and one link inside Pregnancy leads to
    it. No menu and no search names it. Its name is the section's own title, the same words everywhere. */
export function quietOf(site: SiteState, door: DoorId): { id: string; name: string } | null {
  const page = door === 'women' && site.care.pages.find((x) => x.id === 'pregnancy-loss');
  return page && careVisible(site, page) ? { id: page.id, name: site.rich(`condition:${door}.loss.title`).map((x) => x.text).join('') } : null;
}

/** the check-up made for a problem, where it has one (its id on the check-ups page) */
const CHECKUP_OF: Record<string, string> = { sugar: 'diabetes', olderParent: 'older-parent' };

/** What happens at the visit for a problem, two lines at most, and its links: `more`, the care explained step by step (Pregnancy: the six
    stops, week by week), and one quiet one: after a loss (Pregnancy), or the check-up made for it. Phones show the lines and the quiet
    link inside the problem's row, where the care itself stands right above; laptops all of it, once for each chapter (ChapterClose). */
export interface VisitLink { href: string; text: string }
export function visitOf(site: SiteState, section: Section): { lines: string[]; more: VisitLink | null; quiet: VisitLink | null } {
  const door = DOOR_OF_ROLE[section.role], own = `condition:${door}.problems.${section.key}`;
  const loss = section.tool === 'weekFinder' ? quietOf(site, door) : null;
  return {
    lines: ['v1', 'v2'].map((v) => `${own}.visit.${v}`).filter((k) => site.has(k)).map((k) => site.t(k)),
    more: site.has(`${own}.stops`) ? { href: `#${TOOL_ID[section.key]}`, text: site.t(`${own}.stops`) } : null,
    quiet: loss ? { href: `#${loss.id}`, text: loss.name }
      : site.has(`${own}.checkup`) && site.switches.checkUpsPage && site.switches.packages ? { href: `${site.routes.path('checkUps', site.lang)}#${CHECKUP_OF[section.key] ?? 'women'}`, text: site.t(`${own}.checkup`) } : null,
  };
}
