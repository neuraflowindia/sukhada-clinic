/* condition.ts — how a condition page (T4) is put together (chunk 08 plan §4, D-082): its chapters in the order families
   think (a number on a report, this week, a while), and the problems of each. A problem's name, switch and address are
   lib/problems.ts; its words are its card's (content/problems) and the page's own (content/pages/condition). */
import type { DoorId, Role } from './types.ts';
import { problemsOf, type Problem } from './problems.ts';
import type { SiteState } from './site-state.ts';
import { DOOR_OF_ROLE } from './types.ts';

export type ChapterId = 'number' | 'week' | 'while';
/** what a problem's own tool is: one kind for each chapter, the last two under "while" */
export type Tool = 'sugarChart' | 'bpChart' | 'tshRows' | 'steps' | 'notes' | 'checklist';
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

const PLAN: Partial<Record<DoorId, Record<ChapterId, Array<[key: string, tool: Tool, picture: string]>>>> = {
  general: {
    number: [['sugar', 'sugarChart', 'sugar-meter'], ['heart', 'bpChart', 'bp-monitor'], ['thyroid', 'tshRows', 'thyroid']],
    week: [['fever', 'steps', 'thermometer'], ['lungs', 'steps', 'lungs'], ['kidneys', 'steps', 'kidneys']],
    while: [['stomach', 'notes', 'stomach'], ['tiredness', 'notes', 'blood-tube'], ['olderParent', 'checklist', 'pill-organiser']],
  },
};

/** The doctor whose page it is. */
export const roleOfDoor = (door: DoorId): Role => (Object.keys(DOOR_OF_ROLE) as Role[]).find((r) => DOOR_OF_ROLE[r] === door)!;

/** The page's chapters with the problems whose switches are on; a chapter left empty is left out. */
export function chaptersOf(site: SiteState, door: DoorId): Chapter[] {
  const plan = PLAN[door];
  if (!plan) return [];
  const on = new Map(problemsOf(site, roleOfDoor(door)).map((p) => [p.key, p]));
  return (Object.keys(plan) as ChapterId[])
    .map((id) => ({
      id,
      sections: plan[id].flatMap(([key, tool, picture]) => {
        const p = on.get(key);
        return p?.care ? [{ ...p, id: p.care, tool, picture }] : [];
      }),
    }))
    .filter((c) => c.sections.length > 0);
}
