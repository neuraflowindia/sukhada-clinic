/* week-line.ts — a doctor's week in one line, from the same sessions as the clock and the week calendar:
   "Mon to Sat, 9:30 am to 1:30 pm and 6 to 9 pm"; Hindi says the part of the day at both ends ("सुबह 11 से दोपहर 2 बजे तक").
   Days that share their times make one part. It is what people who listen to the page hear in place of the strip (WeekStrip.astro). */
import { formatDays, joinList, spokenRange } from '../../lib/clock.ts';
import type { SiteState } from '../../lib/site-state.ts';
import type { Role } from '../../lib/types.ts';

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function weekLine(site: SiteState, role: Role): string[] {
  const { lang } = site;
  const groups = new Map<string, { days: number[]; times: string[] }>();
  for (const s of site.practice.doctors.find((d) => d.role === role)!.sessions) {
    const days = [...s.days].sort((a, b) => a - b);
    const group = groups.get(days.join()) ?? { days, times: [] };
    group.times.push(spokenRange(minutes(s.from), minutes(s.to), lang));
    groups.set(days.join(), group);
  }
  const to = ` ${site.t('practice:doctors.to')} `;
  return [...groups.values()].map((g) => site.t('practice:doctors.hours', { days: formatDays(g.days, lang), times: joinList(g.times, lang) }).replaceAll(/\s*–\s*/g, to));
}
