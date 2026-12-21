/* convert.ts — turns the checked data files into the shapes the site uses. Pure (no Astro imports), so
   scripts/check-lib.ts runs the same code on the same files. */

import { ROLES, type Care, type Practice, type Role, type Settings, type SwitchDef, type Switches } from '../types.ts';
import { careSchema, practiceSchema, switchesSchema } from './schemas.ts';

export function toPractice(raw: unknown): Practice {
  const file = practiceSchema.parse(raw);
  const doctors = ROLES.map((role) => ({ role, ...file.doctors[role] })).sort((a, b) => a.order - b.order);
  return { clinic: file.clinic, emergency: file.emergency, doctors, reviews: file.reviews };
}

export function toCare(raw: unknown): Care {
  const file = careSchema.parse(raw);
  return {
    doors: file.doors,
    pages: file.pages.map((p) => ({ ...p, switchKey: `care.${p.id}`, path: `${file.doors.find((d) => d.id === p.door)!.path}#${p.id}` })),
  };
}

export interface SwitchCatalogue {
  defs: SwitchDef[];
  defaults: Switches;
  /** settings from switches.yaml; `leave` is added from practice.yaml by the source layer */
  settings: Omit<Settings, 'leave'>;
}

export function toSwitchCatalogue(raw: unknown): SwitchCatalogue {
  const file = switchesSchema.parse(raw);
  const defs: SwitchDef[] = file.groups.flatMap((g) => g.switches.map((s) => ({ ...s, group: g.label })));
  const seen = new Set<string>();
  for (const d of defs) {
    if (seen.has(d.key)) throw new Error(`switches.yaml: the key "${d.key}" appears twice`);
    seen.add(d.key);
  }
  const defaults: Switches = Object.fromEntries(defs.map((d) => [d.key, d.default]));
  return { defs, defaults, settings: file.settings };
}

/** Every doctor's leave from practice.yaml, flattened. */
export function leaveFromPractice(practice: Practice): Settings['leave'] {
  return practice.doctors.flatMap((d) => d.leave.map((r) => ({ doctor: d.role as Role, from: r.from, to: r.to })));
}
