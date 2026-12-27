/* checkups.ts — the check-ups page's sums, rows and switches: src/data/checkups.yaml joined with the doctors' fees (practice.yaml),
   the words (content/pages/checkups) and the control room's switches. The page's parts and the booking ask here and count nothing
   themselves, so a changed fee or a switched-off part can never leave two prices that disagree.
   Checked by scripts/check-checkups.mjs. */
import { barTime, formatDayMonth, india } from './clock.ts';
import { formatRupees, plain, type Segment } from './i18n.ts';
import type { SiteState } from './site-state.ts';
import type { Age, CheckupsFile, Thing } from './source/checkups.ts';
import { bookControl, checkUpsTitle, doctorName, evalCondition, whatsappWith, type Control } from './switches.ts';
import type { Role } from './types.ts';

type Site = Pick<SiteState, 'lang' | 'switches' | 'practice' | 'checkups' | 't' | 'rich' | 'words'>;
type Dated = Site & Pick<SiteState, 'now'>;
type FileCheckup = CheckupsFile['checkups'][number];

/** a row of a check-up, as it lies on the tray; `line` in segments: the key words of the vaccines' row lead down to their prices */
export interface Row { id: string; name: string; line: Segment[]; thing: Thing }
export interface Checkup {
  /** its address on the page and in the booking */
  id: string;
  doctor: Role;
  forOther: boolean;
  /** its one name, on the choice, over the tray, in the visit's note and in the message */
  name: string;
  /** whom it is for: "With diabetes, once a year" */
  who: string;
  /** null while `fees` is off */
  price: string | null;
  /** "₹700 visit + ₹1,900 tests"; null while `fees` is off */
  split: string | null;
  rows: Row[];
  /** "Before you come", in reading order */
  prepare: { id: string; text: string }[];
}
export interface Test { id: string; name: string; line: string | null; price: string | null }
export interface Vaccine { id: string; name: string; who: string; often: string; price: string | null; dose: Segment[]; extra: string | null }
/** what is due at one age: a vaccine's name, the one line that matters there, its price */
export interface Due { id: Age; name: string; rows: (Pick<Vaccine, 'id' | 'name' | 'price' | 'dose' | 'extra'> & { line: string })[]; note: string | null }

const AGES: readonly Age[] = ['adult', 'older', 'pregnant'];
const data = (site: Site): CheckupsFile => {
  if (!site.checkups) throw new Error('src/data/checkups.yaml is missing: the check-ups page cannot be drawn');
  return site.checkups;
};
const W = (id: string) => `checkups:${id}`;
/** "₹1,000", "from ₹1,000"; null while `fees` is off */
const priceOf = (site: Site, p: { price: number; from?: true }): string | null =>
  !site.switches.fees ? null : p.from ? site.t(W('tests.from'), { price: formatRupees(p.price) }) : formatRupees(p.price);

/** The two parts of a check-up's price: the doctor's fee and the tests added up. */
export function sums(site: Pick<Site, 'practice' | 'checkups'>, c: Pick<FileCheckup, 'doctor' | 'tests'>): { visit: number; tests: number; all: number } {
  const visit = site.practice.doctors.find((d) => d.role === c.doctor)!.fee;
  const tests = c.tests.reduce((sum, t) => sum + site.checkups!.tests[t]!.price, 0);
  return { visit, tests, all: visit + tests };
}

/** the check-ups on offer: `packages`, and only those of the doctors shown */
const offered = (site: Site): FileCheckup[] =>
  site.switches.packages ? data(site).checkups.filter((c) => site.switches[`show.${c.doctor}`]) : [];

/** a check-up's one name; the age in it comes from the data (`from`) */
const nameOf = (site: Site, c: FileCheckup): string => site.t(W(`checkups.${c.words}.name`), c.from ? { n: c.from } : {});

/** the rows and the words of "Before you come" follow the switches */
function build(site: Site, c: FileCheckup): Checkup {
  const s = site.switches;
  const key = (path: string) => W(`checkups.${c.words}.${path}`);
  const rows = c.rows.filter((r) => evalCondition(r.when, s)).map((r) => {
    const own = r.id === 'vaccines' ? W('sheet.vaccines') : key(`rows.${r.id}`);
    return { id: r.id, name: site.t(`${own}.t`), line: site.rich(!s.vaccines && site.words.has(key(`${r.id}NoVaccines`)) ? key(`${r.id}NoVaccines`) : `${own}.d`), thing: r.thing };
  });
  const { visit, tests, all } = sums(site, c);
  return {
    id: c.id,
    doctor: c.doctor,
    forOther: c.forOther && s['booking.forOther'] !== false,
    name: nameOf(site, c),
    who: site.t(key('who'), c.from ? { n: c.from } : {}),
    price: s.fees ? formatRupees(all) : null,
    split: s.fees ? site.t(W('sheet.split'), { visit: formatRupees(visit), tests: formatRupees(tests) }) : null,
    rows,
    prepare: [
      { id: 'minutes', text: site.t(W('sheet.minutes'), { minutes: c.minutes }) },
      ...c.prepare.map((line) => ({ id: line, text: site.t(key(`prepare.${line}`)) })),
      ...(s.fees && c.tests.includes('pap') ? [{ id: 'hpv', text: site.t(W('sheet.hpv'), { price: formatRupees(data(site).tests.hpv!.price - data(site).tests.pap!.price) }) }] : []),
      { id: 'repeat', text: site.t(W(s.fees ? 'sheet.repeat' : 'sheet.repeatNoPrice')) },
    ],
  };
}

export const checkups = (site: Site): Checkup[] => offered(site).map((c) => build(site, c));

/** The report drawn beside "After the check-up", by check-up id: its printed lines, what the doctor writes under them, and the
    month of the next date, counted from today. */
export interface Report { lines: { name: string; value: string | null; says: string; ring: boolean }[]; notes: string[]; next: string; month: string }
export function report(site: Dated, id: string): Report {
  const c = data(site).checkups.find((x) => x.id === id)!, w = (key: string) => site.t(W(`sheet.report.${key}`));
  const [year, month] = india(site.now).dateKey.split('-').map(Number) as [number, number];
  const then = year * 12 + month - 1 + c.report.next.months;
  const day = formatDayMonth(`${Math.floor(then / 12)}-${(then % 12) + 1}-1`, site.lang);
  return {
    lines: c.report.lines.map((l) => ({ name: w(`names.${l.id}`), value: l.value ?? null, says: w(`says.${l.says}`), ring: !!l.ring })),
    notes: ['a', 'b'].map((x) => w(`notes.${c.words}.${x}`)),
    next: w(`next.${c.report.next.as}`),
    month: `${day.slice(day.indexOf(' ') + 1)} ${Math.floor(then / 12)}`,
  };
}

/** What stands on the tray while the check-ups are switched off: what the tests and vaccines need. */
export const testsTray = (site: Site): Thing[] =>
  data(site).testsTray.filter((x) => evalCondition(x.needs, site.switches)).map((x) => x.thing);

/** What the booking writes into the visit's note, by check-up id: "Diabetes check-up (₹2,600)". Empty while `booking.note`
    is off, for then nobody could read it. */
export function bookingNotes(site: Site): Record<string, { doctor: Role; note: string }> {
  if (!site.checkups || !site.switches['booking.note']) return {};
  return Object.fromEntries(offered(site).map((c) => {
    const name = nameOf(site, c);
    const note = plain(site.switches.fees ? site.t(W('booking.note'), { name, price: formatRupees(sums(site, c).all) }) : site.t(W('booking.noteNoPrice'), { name }));
    return [c.id, { doctor: c.doctor, note }];
  }));
}

/** A check-up's way to the booking: the panel, or a call or a WhatsApp message while booking is off. `say`: what to ask for where
    the address cannot carry the name. */
export function bookWay(site: SiteState, c: Checkup): (Control & { say: string | null }) | null {
  const control = bookControl(site, c.doctor);
  if (!control) return null;
  const say = site.t(W('sheet.say'), { name: c.name });
  if (control.kind === 'book') {
    const noted = !!site.switches['booking.note'];
    return { ...control, label: site.t(W('sheet.book')), href: `${control.href}${noted ? `&checkup=${c.id}` : ''}${c.forOther ? '&for=other' : ''}`, say: noted ? null : say };
  }
  if (control.kind === 'whatsapp') return { ...control, href: whatsappWith(site, plain(site.t(W('booking.whatsapp'), { name: c.name, doctor: doctorName(site, c.doctor) }))), say: null };
  return { ...control, say };
}

/** The tests by the time their result comes; a band without a test is left out. */
export function testBands(site: Site): { id: 'now' | 'day' | 'days'; title: string; tests: Test[] }[] {
  const { tests, days } = data(site);
  return (['now', 'day', 'days'] as const).map((when) => ({
    id: when,
    title: site.t(W(`tests.bands.${when}`), when === 'days' ? { n: days } : {}),
    tests: Object.entries(tests).filter(([, t]) => t.when === when && evalCondition(t.needs, site.switches)).map(([id, t]) => {
      const line = W(`tests.names.${id}.d`);
      return { id, name: site.t(W(`tests.names.${id}.t`)), line: site.words.has(line) ? site.t(line) : null, price: priceOf(site, t) };
    }),
  })).filter((band) => band.tests.length);
}

/** The lines of three reports that some price lists count as tests, and all of them added up. */
export function counted(site: Site): { groups: { id: 'blood' | 'urine' | 'cholesterol'; name: string; n: number }[]; all: number } {
  const groups = Object.entries(data(site).counted).map(([id, n]) => ({ id: id as 'blood', name: site.t(W(`leave.count.${id}`)), n }));
  return { groups, all: groups.reduce((sum, g) => sum + g.n, 0) };
}

/** The vaccines: the full list, and what is due at each of the three ages (`due` in the file). A line of its own for an age
    (rows.flu.at.pregnant) takes the place of "how often". */
export function vaccines(site: Site): { rows: Vaccine[]; due: Due[]; hpv: string | null } {
  const { vaccines: list, hpv } = data(site);
  const fees = !!site.switches.fees;
  const rows = Object.entries(list).map(([id, v]) => {
    const w = (part: string) => W(`vaccines.rows.${id}.${part}`);
    return {
      id, name: site.t(w('t')), who: site.t(w('who')), often: site.t(w('often')), price: priceOf(site, v),
      dose: fees ? site.rich(W('vaccines.dose'), { price: priceOf(site, v)! }) : [],
      extra: !fees ? null : v.booster ? site.t(w('booster'), { price: formatRupees(v.booster) })
        : v.doses ? site.t(W('vaccines.course'), { n: v.doses, price: formatRupees(v.price * v.doses) }) : null,
    };
  });
  const own = (key: string, or: string | null): string | null => (site.words.has(key) ? site.t(key) : or);
  const due = AGES.map((age) => ({
    id: age, name: site.t(W(`vaccines.ages.${age}`)), note: own(W(`vaccines.ages.${age}Note`), null),
    rows: rows.filter((v) => list[v.id]!.due?.includes(age)).map(({ id, name, often, price, dose, extra }) => ({ id, name, price, dose, extra, line: own(W(`vaccines.rows.${id}.at.${age}`), often)! })),
  }));
  return { rows, due, hpv: priceOf(site, hpv) };
}

/** The five facts about giving a sample at home. */
export function homeFacts(site: Site): { id: string; name: string; line: string }[] {
  const h = data(site).homeSamples;
  const fact = (id: string, key: string, vars = {}) => ({ id, name: site.t(W(`home.${key}.t`)), line: site.t(W(`home.${key}.d`), vars) });
  return [
    fact('where', 'where', { areas: site.words.list(h.areas[site.lang]) }),
    fact('when', 'when', { from: h.from, till: h.till }),
    fact('ask', site.switches.whatsapp ? 'ask' : 'askCall', { time: hourName(site, h.askBy) }),
    fact('who', 'who'),
    site.switches.fees ? fact('fee', 'fee', { price: formatRupees(h.price) }) : fact('fee', 'feeOff'),
  ];
}

/** "6 pm"; Hindi "शाम 6 बजे" */
const hourName = (site: Site, hour: number): string => {
  const time = barTime(hour * 60, site.lang);
  return site.lang === 'hi' ? `${hour >= 16 ? 'शाम' : hour >= 12 ? 'दोपहर' : 'सुबह'} ${time}` : time;
};

/** The page's own name with its crimson word: the four titles follow the same switches as the menu's label (checkUpsTitle). */
export function titleKey(site: Site): string {
  const s = site.switches;
  return W(`head.title.${s.packages ? (s.vaccines ? 'all' : 'noVaccines') : s.vaccines ? 'noPackages' : 'testsOnly'}`);
}

/** The browser tab's title and the search engine's description: only what is switched on is promised. */
export function meta(site: SiteState): { title: string; description: string } {
  const s = site.switches;
  const says = [s.packages && (s.fees ? 'checkups' : 'checkupsNoPrices'), 'tests', s.homeCollection && 'home', s.vaccines && 'vaccines'];
  return {
    title: plain(site.t(W(s.fees ? 'meta.title' : 'meta.titleNoPrices'), { name: checkUpsTitle(site)! })),
    description: plain(says.filter(Boolean).map((x) => site.t(W(`meta.description.${x}`))).join(' ')),
  };
}
