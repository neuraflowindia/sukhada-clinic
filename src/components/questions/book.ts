/* book.ts — what stands in the reception's book, worked out once on the server from the bank, the
   groups and the switches: the subjects with their questions, the one next step under an answer, the problems the find box
   knows, and the lists it looks in. The page's parts only draw it; scripts/check-find.mjs reads the same rows. */
import type { SiteState } from '../../lib/site-state.ts';
import type { Role } from '../../lib/types.ts';
import { questions, careVisible, type Question } from '../../lib/content.ts';
import { doorHasPage, problemHref, problemsOf } from '../../lib/problems.ts';
import { formatRupees } from '../../lib/i18n.ts';
import { formatDays, formatRangeShort, toMinutes } from '../../lib/clock.ts';
import { bookControl, checkUpsTitle, directionsHref, sharedFee, shownRoles } from '../../lib/switches.ts';
import type { FindLists, FindRow } from './find.ts';

/** The one next step under an answer. */
export interface Step { label: string; href: string; icon: 'arrow-right' | 'calendar' | 'phone' | 'whatsapp' | 'directions'; book?: boolean; external?: boolean }
export interface AskQuestion extends Question { find: string; go: Step | null; /** the fees, or the hours, as a small table, and the rest of the answer beside it; `a` stays the bank's whole answer */ fees?: FeeTable; hours?: HourTable }
export interface FeeTable { rows: Array<{ doctor: string; fee: string }>; rest: string }
/** The doctors' week from practice.yaml: one part for each sitting, with the days it is held on. */
export interface HourTable { parts: number; rows: Array<{ doctor: string; parts: Array<{ time: string; days: string }> }>; rest: string }
/** A subject's small rendered thing: a picture kind (its folder in src/assets) and its key. */
export interface Thing { folder: string; key: string }
export interface AskGroup { id: string; name: string; thing: Thing; /** its index tab's colour on the open book */ tab: string; questions: AskQuestion[]; /** the doctor these questions are about */ who: Role | null }
/** One of the questions that stand open first: its own answer, with what only the full one needs left out. */
export interface MostAsked { id: string; q: string; a: string; go: Step | null; fees?: FeeTable; hours?: HourTable }
/** What hurts: the problem's own card in its own words (content/problems), and the way to its section where that page stands. */
export interface AskProblem { id: string; name: string; find: string; about: string; when: string; danger: string | null; /** who should not wait with it (ask:soon) */ soon: string | null; signsFirst: boolean; href: string | null; role: Role }

const THINGS: Record<string, Thing> = {
  most: { folder: 'reception', key: 'bubble' },
  booking: { folder: 'reception', key: 'diary' },
  fees: { folder: 'reception', key: 'receipt' },
  coming: { folder: 'reception', key: 'door' },
  doctors: { folder: 'plates', key: 'stethoscope-gold' },
  women: { folder: 'plates', key: 'womb-pink' },
  pregnancy: { folder: 'plates', key: 'pregnancy-wheel' },
  privacy: { folder: 'reception', key: 'curtain-half' },
  tests: { folder: 'checkup', key: 'tubes' },
  urgent: { folder: 'reception', key: 'phone-112' },
};
/** The colours of the index tabs (SubjectList.astro), from the things that lie on the page: navy cloth, brass, rose, sage, enamel. */
const TABS: Record<string, string> = { most: '#2B3D70', urgent: '#A5303B', booking: '#8296CC', fees: '#CFA257', coming: '#7C9E8A', doctors: '#5E74B0', women: '#D59AA0', pregnancy: '#B9606C', privacy: '#A98CA6', tests: '#7FA9B4' };
/** The subjects that are one doctor's own: her line stands under their answers. */
const WHO: Record<string, Role> = { women: 'gynaecologist', pregnancy: 'gynaecologist' };

/** Problems that can turn within hours: what cannot wait stands before everything else in their answer. */
const SIGNS_FIRST = new Set(['fever-and-infections', 'heart-and-blood-pressure', 'cough-and-breathing', 'acidity-and-stomach']);

const WAY_ICON = { book: 'calendar', call: 'phone', whatsapp: 'whatsapp', directions: 'directions' } as const;

/** What stands in the place of WhatsApp and Call when both are off: the booking control, and with that off too the way to the door. */
export function spareWay(site: SiteState): { kind: keyof typeof WAY_ICON; icon: Step['icon']; label: string; href: string } {
  const c = bookControl(site) ?? { kind: 'directions' as const, label: site.t('actions.directions'), href: directionsHref(site) };
  return { kind: c.kind, icon: WAY_ICON[c.kind], label: c.label, href: c.href };
}

/** `go` of question-groups.yaml as a link; null where its page or its switch is off. */
function step(site: SiteState, go: string | undefined): Step | null {
  if (!go) return null;
  const s = site.switches;
  const to = (page: string, label: string, hash = ''): Step => ({ label, href: site.routes.path(page, site.lang) + hash, icon: 'arrow-right' });
  if (go === 'book') {
    const c = bookControl(site);
    return c && { label: c.label, href: c.href, icon: WAY_ICON[c.kind], book: c.kind === 'book', external: c.kind === 'whatsapp' };
  }
  if (go === 'directions') return { label: site.t('actions.directions'), href: directionsHref(site), icon: 'directions', external: true };
  if (go === 'myBooking') return s.booking && s['msg.email'] ? to('myBooking', site.t('footer.myBooking')) : null;
  if (go === 'checkUps') return s.checkUpsPage ? to('checkUps', checkUpsTitle(site)!) : null;
  if (go === 'emergency') return to('emergency', site.t('nav.emergencyPage'));
  if (go.startsWith('visit#')) return to('visit', site.t(`ask:go.${go.slice(6)}`), go.slice(5));
  if (go.startsWith('doctor:')) {
    const role = go.slice(7) as Role;
    const d = site.practice.doctors.find((x) => x.role === role);
    return d && shownRoles(site).includes(role) ? to(go, site.t('actions.aboutDoctor', { doctor: d.name.short[site.lang] })) : null;
  }
  if (go.startsWith('care:')) {
    const p = askProblems(site).find((x) => x.id === go.slice(5));
    return p?.href ? { label: p.name, href: p.href, icon: 'arrow-right' } : null;
  }
  throw new Error(`question-groups.yaml: unknown step "${go}"`);
}

/** "What does a visit cost?" as a table: a line for each doctor, or one line when both ask the same. The bank says the same in a
    sentence (`cost`, part `fees`), for the pages that have no table; it is taken out of the answer that stands below it. */
function feeTable(site: SiteState, answer: string): FeeTable | undefined {
  if (!site.switches.fees) return undefined;
  const same = sharedFee(site);
  return {
    rows: same !== null ? [{ doctor: site.t('ask:both.fee'), fee: formatRupees(same) }]
      : site.practice.doctors.filter((d) => site.switches[`show.${d.role}`]).map((d) => ({ doctor: d.name.short[site.lang], fee: formatRupees(d.fee) })),
    rest: answer.replace(site.t('questions:cost.parts.fees'), '').trim(),
  };
}

/** "When are the doctors here?" as a table: each sitting's hours and its days, a line for each doctor, or one line when both sit at
    the same hours. The line about the calendar is taken out of the answer beside it: the link below names it. */
function hourTable(site: SiteState, answer: string): HourTable | undefined {
  const doctors = site.practice.doctors.filter((d) => site.switches[`show.${d.role}`] && d.sessions.length > 0);
  if (!doctors.length) return undefined;
  const rows = doctors.map((d) => ({ doctor: d.name.short[site.lang], parts: d.sessions.map((x) => ({ time: formatRangeShort(toMinutes(x.from), toMinutes(x.to), site.lang), days: formatDays(x.days, site.lang) })) }));
  const same = rows.length > 1 && rows.every((r) => JSON.stringify(r.parts) === JSON.stringify(rows[0]!.parts));
  return {
    parts: Math.max(...doctors.map((d) => d.sessions.length)),
    rows: same ? [{ doctor: site.t('ask:both.hours'), parts: rows[0]!.parts }] : rows,
    rest: answer.replace(site.t('questions:timings.parts.calendar'), '').replace(/\s+/g, ' ').trim(),
  };
}

/** a doctor's name among the everyday words ({physician.first}) */
const named = (site: SiteState, find: string): string => find.replace(/\{([\w.]+)\}/g, (_, k: string) => String(site.words.values[k] ?? ''));

/** The subjects in order, each with its shown questions; one without questions is left out. */
export function askGroups(site: SiteState): AskGroup[] {
  return site.questionGroups.groups.map((g) => {
    const found = questions(site, g.questions.map((q) => q.id));
    return {
      id: g.id,
      name: site.t(`ask:groups.${g.id}`),
      thing: THINGS[g.id]!,
      tab: TABS[g.id]!,
      who: WHO[g.id] ?? null,
      questions: found.map((q) => { const own = g.questions.find((x) => x.id === q.id)!; return { ...q, find: named(site, own.find), go: step(site, own.go), fees: q.id === 'cost' ? feeTable(site, q.a) : undefined, hours: q.id === 'timings' ? hourTable(site, q.a) : undefined }; }),
    };
  }).filter((g) => g.questions.length > 0);
}

/** Parts of an answer that only its full form needs: under "When are the doctors here?" nobody asked about Sunday; "my mother" is
    not under 18; the map beside the address shows where to turn, and the lane is in the full answer. */
const LEFT_OUT: Record<string, string[]> = { timings: ['open'], 'for-someone-else': ['under18'], 'getting-here': ['landmark', 'parking'] };
/** "Most asked" (question-groups.yaml `most`): the questions that stand open before every subject, each only while the bank shows it. */
export function mostAsked(site: SiteState, groups: AskGroup[]): MostAsked[] {
  const all = groups.flatMap((g) => g.questions);
  return site.questionGroups.most.flatMap((id) => {
    const q = all.find((x) => x.id === id);
    if (!q) return [];
    const a = (LEFT_OUT[id] ?? []).reduce((text, part) => text.replace(site.t(`questions:${id}.parts.${part}`), ''), (q.fees ?? q.hours)?.rest ?? q.a).replace(/\s+/g, ' ').trim();
    return [{ id, q: site.has(`ask:most.${id}`) ? site.t(`ask:most.${id}`) : q.q, a, go: q.go, fees: q.fees, hours: q.hours }];
  });
}
export const MOST_THING: Thing = THINGS.most!, MOST_TAB: string = TABS.most!;

/** Which doctor stands by an answer that is medical advice: the name is written under it. A subject that is one doctor's own (WHO)
    has her line under all its answers, so the name shows only where the answer stands alone, in a search. */
const SIGNED: Record<string, Role> = { 'first-diabetes-visit': 'physician', 'heart-specialist': 'physician', 'fever-diseases': 'physician', fasting: 'physician',
  'pcos-pcod': 'gynaecologist', 'first-gyn-visit': 'gynaecologist', unplanned: 'gynaecologist', 'first-pregnancy-visit': 'gynaecologist', 'pregnancy-worry': 'gynaecologist' };
export const signedBy = (site: SiteState, id: string): Role | null => { const role = SIGNED[id]; return role && shownRoles(site).includes(role) ? role : null; };

/** The problems whose switches are on, each with its everyday words. */
export function askProblems(site: SiteState): AskProblem[] {
  const find = site.questionGroups.problems;
  return shownRoles(site).flatMap((role) => problemsOf(site, role, { all: true })).filter((p) => p.care && find[p.care]).map((p) => {
    const w = `problems:${p.role}.${p.key}`;
    return { id: p.care!, name: site.t(p.name), find: find[p.care!]!, about: site.t(`${w}.about`), when: site.t(`${w}.when`), danger: site.has(`${w}.danger`) ? site.t(`${w}.danger`) : null,
      soon: site.has(`ask:soon.${p.care}`) ? site.t(`ask:soon.${p.care}`) : null, signsFirst: SIGNS_FIRST.has(p.care!), href: problemHref(site, p), role: p.role };
  });
}

/** After the loss of a pregnancy: the quiet section's name and address, or null while that page does not stand. */
export function lossSection(site: SiteState): { name: string; href: string } | null {
  const page = site.care.pages.find((p) => p.id === 'pregnancy-loss');
  return page && careVisible(site, page) && doorHasPage(site, page.door) ? { name: page.title[site.lang], href: site.routes.path('care:pregnancy-loss', site.lang) } : null;
}

export type FindListsOf = FindLists;
export function findLists(site: SiteState): FindLists {
  const { chest, danger, poison, low, loss } = site.questionGroups;
  return { chest, danger, poison, low, loss, names: site.practice.doctors.map((d) => d.name.first[site.lang]), urgent: ['emergency', 'closed', 'pregnancy-worry'] };
}

/** The finder's rows, in the book's order: what the page writes into its markup and questions.ts reads back from it. */
export function findRows(groups: AskGroup[], problems: AskProblem[]): FindRow[] {
  return [
    ...groups.flatMap((g) => g.questions.map((q): FindRow => ({ id: q.id, kind: 'question', words: q.find, title: q.q, group: g.name, text: q.a }))),
    ...problems.map((p): FindRow => ({ id: p.id, kind: 'problem', words: p.find, title: p.name, text: p.about })),
  ];
}
