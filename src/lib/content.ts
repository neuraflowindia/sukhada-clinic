/* content.ts — the structured words, resolved for one page view: the finder's chips and answer cards, the question
   bank, and the care pages for menus and tiles. Each follows the switches (website plan §5) so components only draw. */

import { bookControl, shownRoles, type Control } from './switches.ts';
import { evalCondition } from './switches.ts';
import { DOOR_OF_ROLE, ROLES, type CarePage, type DoorId, type Role } from './types.ts';
import type { SiteState } from './site-state.ts';

export type Danger = 'none' | 'line' | 'first';
export type Lights = { plate: string; region?: string } | { door: DoorId; strength: 'low' };

export interface Chip {
  id: string;
  label: string;
  /** 'answer': the chip opens its answer card; 'link': a plain link (`finder` off, or its care page off) */
  mode: 'answer' | 'link';
  /** where a 'link' chip goes; also the answer card's care link */
  href: string;
  /** the care page's (or door's) title, for the answer card's link: "More about Diabetes care" */
  careLink: string;
  /** shown doctors the card names, the first one leads */
  doctors: Role[];
  both: boolean;
  danger: Danger;
  when: string | null;
  dangerLine: string | null;
  otherwise: string | null;
  doctorNote: string | null;
  followUp: string | null;
  under18: string | null;
  lights: Lights;
  /** "Book with Dr. …" (one doctor) or "Book a visit" (both); "Call to book …" when booking is off; null when nothing is left */
  book: Control | null;
}

export interface FinderDoor {
  door: DoorId;
  role: Role;
  chips: Chip[];
}

interface ChipStructure {
  doctors: Role[];
  danger: Danger;
  care: string;
  lights: Lights;
  under18?: boolean;
}

function enData(site: SiteState, namespace: string): Record<string, unknown> {
  return (site.bundles[namespace]?.en ?? {}) as Record<string, unknown>;
}

function careFor(site: SiteState, id: string): CarePage | undefined {
  return site.care.pages.find((p) => p.id === id);
}

/** A care page is shown while its switch is on and its door's doctor is shown (D-043: it belongs to that doctor). */
export function careVisible(site: SiteState, page: CarePage): boolean {
  const s = site.switches;
  return s[`care.${page.id}`] !== false && s[`show.${page.lead}`] !== false;
}

/** The finder's word file groups its chips under its own keys (src/content/finder/en.yaml `doors`). */
const FINDER_GROUP: Record<DoorId, string> = { general: 'family', women: 'women' };

/** Home's two doors with their chips (and the booking panel's "Help me choose"). A hidden doctor's door is left out. */
export function finderDoors(site: SiteState): FinderDoor[] {
  const en = enData(site, 'finder') as { doors: Record<string, string[]>; chips: Record<string, ChipStructure> };
  const shown = shownRoles(site), hidden = ROLES.filter((r) => !shown.includes(r));
  const out: FinderDoor[] = [];
  for (const role of shown) {
    const door = DOOR_OF_ROLE[role];
    const chips: Chip[] = [];
    for (const id of en.doors[door] ?? en.doors[FINDER_GROUP[door]] ?? []) {
      const c = en.chips[id];
      if (!c) throw new Error(`finder: door "${door}" lists "${id}", which has no chip`);
      const doctors = c.doctors.filter((r) => shown.includes(r));
      if (!doctors.length) continue;
      const doorPage = site.care.doors.find((d) => d.id === door)!;
      let href = site.routes.path(`door:${door}`, site.lang);
      let careLink = doorPage.title[site.lang];
      let mode: Chip['mode'] = site.switches.finder ? 'answer' : 'link';
      if (!c.care.startsWith('door:')) {
        const page = careFor(site, c.care);
        if (!page) throw new Error(`finder: chip "${id}" points to an unknown care page "${c.care}"`);
        if (careVisible(site, page)) {
          href = site.routes.path(`care:${page.id}`, site.lang);
          careLink = page.title[site.lang];
        } else {
          mode = 'link';
        }
      }
      /* a line that names a hidden doctor goes with that doctor */
      const text = (field: string): string | null => {
        const key = `finder:chips.${id}.${field}`;
        return site.has(key) && !hidden.some((r) => site.words.raw(key).includes(`{${r}`)) ? site.t(key) : null;
      };
      const both = doctors.length > 1;
      chips.push({
        id,
        label: site.t(`finder:chips.${id}.label`),
        mode,
        href,
        careLink: site.t('finder:ui.careLink', { title: careLink }),
        doctors,
        both,
        danger: c.danger,
        when: text('when'),
        dangerLine: text('dangerLine'),
        otherwise: text('otherwise'),
        doctorNote: text('doctorNote'),
        followUp: text('followUp'),
        under18: c.under18 ? site.t('finder:ui.under18') : null,
        lights: c.lights,
        book: both ? bookControl(site) : bookControl(site, doctors[0]),
      });
    }
    out.push({ door, role, chips });
  }
  return out;
}

export interface Question {
  id: string;
  q: string;
  a: string;
}

interface QuestionStructure {
  when?: string;
  order: Array<{ part: string; when?: string }>;
}

/** Questions from the bank by id, with answers built from the parts whose conditions hold. Hidden questions are left out. */
export function questions(site: SiteState, ids: string[]): Question[] {
  const en = enData(site, 'questions') as Record<string, QuestionStructure>;
  const out: Question[] = [];
  for (const id of ids) {
    const q = en[id];
    if (!q) throw new Error(`questions: no question "${id}"`);
    if (!evalCondition(q.when, site.switches)) continue;
    const parts = q.order.filter((p) => evalCondition(p.when, site.switches)).map((p) => site.t(`questions:${id}.parts.${p.part}`));
    out.push({ id, q: site.t(`questions:${id}.q`), a: parts.join(' ') });
  }
  return out;
}

export interface LinkedItem {
  id: string;
  text: string;
  href: string;
}

/** Care pages for menus and tiles: listed, switched on, with a shown doctor. */
export function carePagesFor(site: SiteState, door: DoorId): CarePage[] {
  return site.care.pages.filter((p) => p.door === door && p.listed && careVisible(site, p));
}
