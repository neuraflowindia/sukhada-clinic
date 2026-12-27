/* week.ts — a week board as WeekCalendar.astro hands it over: the same input, the same markup. */
import { bookControl, doctorName, shownRoles } from '../../../src/lib/switches.ts';
import type { Role } from '../../../src/lib/types.ts';
import { letterOf, renderWeek, type WeekInput } from '../../../src/components/parts/week-calendar.ts';
import type { SiteState } from './site.ts';

const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const keep = (...names: string[]): Record<string, string> => Object.fromEntries(names.map((n) => [n, `{${n}}`]));

export function weekInput(site: SiteState, roles: Role[] = shownRoles(site)): WeekInput {
  const end = bookControl(site, roles.length === 1 ? roles[0] : undefined);
  return {
    lang: site.lang,
    doctors: roles.map((role) => {
      const d = site.practice.doctors.find((x) => x.role === role)!, book = bookControl(site, role);
      return { role, name: d.name.short[site.lang], fullName: d.name.full[site.lang], letter: letterOf(doctorName(site, role, 'first')), sessions: d.sessions, leave: d.leave, book: book && { href: book.href, label: book.label, online: book.kind === 'book' } };
    }),
    book: end && { href: end.href, label: site.t(end.kind === 'book' ? 'actions.bookShort' : `actions.${end.kind}`), online: end.kind === 'book' },
    holidays: site.settings.holidays,
    live: !!site.switches.openNow,
    words: {
      boardLabel: site.t('home:timings.boardLabel'), today: site.t('status.today'), closed: site.t('status.dayClosed'), onLeave: site.t('home:timings.onLeave'), noEvening: site.t('home:timings.noEvening'),
      now: site.t('home:timings.now', keep('time')), dayDate: site.t('home:timings.dayDate', keep('day', 'date')), blockLabel: site.t('home:timings.blockLabel', keep('doctor', 'day', 'time')),
      days: DOW.map((d) => site.t(`days.short.${d}`)),
    },
  };
}
/** the board as the server drew it at `drawn` */
export const weekHtml = (input: WeekInput, drawn: Date, layout: 'board' | 'strip' = 'board'): string =>
  `<div class="wk wk--${layout}" role="region" aria-label="${input.words.boardLabel}" data-week data-doctors="${input.doctors.length}">`
  + `<script type="application/json" data-wk-input>${JSON.stringify(input).replace(/</g, '\\u003c')}</script><div class="wk-body" data-wk-body>${renderWeek(input, drawn)}</div></div>`;
