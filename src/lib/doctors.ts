/* doctors.ts — what a page says about a doctor in one short fact, from practice.yaml and the words. A fact nobody has given
   (a college, a year) is left out of its line; the line stays whole without it. */
import { india } from './clock.ts';
import type { SiteState } from './site-state.ts';
import type { Doctor, Role } from './types.ts';

export const doctorOf = (site: SiteState, role: Role): Doctor => site.practice.doctors.find((d) => d.role === role)!;

/** Whole years since the doctor began. */
export const yearsInPractice = (site: SiteState, role: Role): number => india(site.now).wall.getUTCFullYear() - doctorOf(site, role).inPracticeSince;

/** The degree people look for, and the college where it is known: "MD (Medicine)" and "KGMU"; "MBBS, DGO" alone. */
export function degreeOf(site: SiteState, role: Role): { degree: string; college?: string } {
  return { degree: site.t(`home:doctors.degree.${role}`), college: doctorOf(site, role).degrees.at(-1)!.collegeShort?.[site.lang] };
}

/** The two as one fact: "MD (Medicine), KGMU"; "MBBS, DGO". */
export function degreeLine(site: SiteState, role: Role): string {
  const { degree, college } = degreeOf(site, role);
  return college ? site.t(`doctor:${role}.head.degree`, { degree, college }) : degree;
}

/** A doctor's honour with its year, short: "Gold medal in physiology, 1985"; null for a doctor without one. */
export function honourOf(site: SiteState, role: Role): string | null {
  const h = doctorOf(site, role).honours[0];
  return h ? `${h.title[site.lang]}, ${h.year}` : null;
}
