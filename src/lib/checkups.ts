/* checkups.ts — the check-ups page's sums, rows and switches: src/data/checkups.yaml joined with the doctors' fees (practice.yaml),
   the words (content/pages/checkups) and the control room's switches. The page's parts and the booking ask here and count nothing
   themselves, so a changed fee or a switched-off part can never leave two prices that disagree.
   Checked by scripts/check-checkups.mjs. */
import { formatDayMonth, india } from './clock.ts';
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
  /** null while no price is shown (`prices` below) */
  price: string | null;
  /** "₹1,000 visit + ₹1,900 tests"; null while no price is shown */
  split: string | null;
  rows: Row[];
  /** "Before you come", in reading order */
  prepare: { id: string; text: string }[];
}
/** `tag`: what to do about food, or whom to tell or ask; `line`: only what the tag does not say, null where the tag says it all;
    `short`: the line is a few words and stands on a chip */
export interface Test { id: string; name: string; tag: { id: TestTag; text: string }; line: string | null; short: boolean; price: string | null }
export interface Vaccine { id: string; name: string; who: string; often: string; price: string | null; dose: Segment[]; extra: string | null }
/** what is due at one age: a vaccine's name, the one line that matters there, its price */
export interface Due { id: Age; name: string; rows: (Pick<Vaccine, 'id' | 'name' | 'price' | 'dose' | 'extra'> & { line: string })[]; note: string | null }

const AGES: readonly Age[] = ['adult', 'older', 'pregnant'];
const data = (site: Site): CheckupsFile => {
  if (!site.checkups) throw new Error('src/data/checkups.yaml is missing: the check-ups page cannot be drawn');
  return site.checkups;
};
const W = (id: string) => `checkups:${id}`;
/** A check-up, a test and a vaccine show a price only while both `testPrices` and `fees` are on. */
const prices = (site: Pick<Site, 'switches'>): boolean => !!site.switches.testPrices && !!site.switches.fees;
/** "₹1,000", "from ₹1,000"; null while no price is shown */
const priceOf = (site: Site, p: { price: number; from?: true }): string | null =>
  !prices(site) ? null : p.from ? site.t(W('tests.from'), { price: formatRupees(p.price) }) : formatRupees(p.price);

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
  const { visit, tests, all } = sums(site, c), priced = prices(site);
  return {
    id: c.id,
    doctor: c.doctor,
    forOther: c.forOther && s['booking.forOther'] !== false,
    name: nameOf(site, c),
    who: site.t(key('who'), c.from ? { n: c.from } : {}),
    price: priced ? formatRupees(all) : null,
    split: priced ? site.t(W('sheet.split'), { visit: formatRupees(visit), tests: formatRupees(tests) }) : null,
    rows,
    prepare: [
      { id: 'minutes', text: site.t(W('sheet.minutes'), { minutes: c.minutes }) },
      ...c.prepare.map((line) => ({ id: line, text: site.t(key(`prepare.${line}`)) })),
      ...(priced && c.tests.includes('pap') ? [{ id: 'hpv', text: site.t(W('sheet.hpv'), { price: formatRupees(data(site).tests.hpv!.price - data(site).tests.pap!.price) }) }] : []),
      { id: 'repeat', text: site.t(W(priced ? 'sheet.repeat' : 'sheet.repeatNoPrice')) },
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

/** What the tests and vaccines need, by their switches: the things of the tray while the check-ups are switched off. */
export const testsTray = (site: Site): Thing[] =>
  data(site).testsTray.filter((x) => evalCondition(x.needs, site.switches)).map((x) => x.thing);

/** The tray while the check-ups are switched off is the page's index: one thing for each kind, its name, and the way down to it
    (the `id` is the address of its part of the page). A thing that stands for no part of the page is left out. */
const KINDS = { blood: 'tubes', urine: 'cup', scans: 'ecg', cervix: 'pot', vaccines: 'vials' } as const satisfies Record<string, Thing>;
export interface Kind { id: keyof typeof KINDS; name: string; thing: Thing }
export function kinds(site: Site): Kind[] {
  const there = testsTray(site);
  const name = { blood: 'tests.bands.blood', urine: 'tests.bands.urine', scans: 'tests.bands.scans', cervix: 'tests.names.pap.t', vaccines: 'head.vaccines' } as const;
  return (Object.keys(KINDS) as Kind['id'][]).filter((id) => there.includes(KINDS[id])).map((id) => ({ id, name: site.t(W(name[id])), thing: KINDS[id] }));
}

/** What the booking writes into the visit's note, by check-up id: "Diabetes check-up (₹2,850)", or its name alone. Empty while `booking.note`
    is off, for then nobody could read it. */
export function bookingNotes(site: Site): Record<string, { doctor: Role; note: string }> {
  if (!site.checkups || !site.switches['booking.note']) return {};
  return Object.fromEntries(offered(site).map((c) => {
    const name = nameOf(site, c);
    const note = plain(prices(site) ? site.t(W('booking.note'), { name, price: formatRupees(sums(site, c).all) }) : site.t(W('booking.noteNoPrice'), { name }));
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
  if (control.kind === 'whatsapp') return { ...control, href: whatsappWith(site, plain(site.t(W('booking.whatsapp'), { name: c.name, doctor: doctorName(site, c.doctor) })), c.doctor), say: null };
  return { ...control, say };
}

/** The tests by kind, as somebody holding the doctor's slip looks for them, each with the one answer to "may I eat, what must I do?"
    (`tests.tags` in the words). Partner centres do them; one that has no price in the file has words only. */
export type TestTag = 'noFood' | 'afterMeal' | 'eat' | 'askCentre' | 'noPeriod' | 'tellUs';
const GROUPS = {
  blood: { fastingSugar: 'noFood', afterSugar: 'afterMeal', hba1c: 'eat', cholesterol: 'eat', bloodCount: 'eat', kidneyBlood: 'eat', kidneyUrine: 'eat', thyroid: 'eat', urine: 'eat', pregnancy: 'eat' },
  scan: { ecg: 'eat', ultrasound: 'askCentre', xray: 'tellUs', ct: 'tellUs', mri: 'tellUs' },
  cervix: { pap: 'noPeriod', hpv: 'noPeriod' },
} as const satisfies Record<string, Record<string, TestTag>>;
export type TestGroup = { id: keyof typeof GROUPS; tests: Test[] };
/** what these tests ask is said in a few words, on a chip */
const SHORT = ['kidneyBlood', 'kidneyUrine', 'thyroid', 'pregnancy'];
export function testGroups(site: Site): TestGroup[] {
  const { tests } = data(site);
  return (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => {
    return {
      id: group,
      tests: Object.entries<TestTag>(GROUPS[group]).filter(([id]) => evalCondition(tests[id]?.needs, site.switches)).map(([id, tag]) => {
        const priced = tests[id], line = W(`tests.names.${id}.d`);
        return { id, name: site.t(W(`tests.names.${id}.t`)), tag: { id: tag, text: site.t(W(`tests.tags.${tag}`)) }, line: site.words.has(line) ? site.t(line) : null, short: SHORT.includes(id), price: priced ? priceOf(site, priced) : null };
      }),
    };
  }).filter((g) => g.tests.length);
}

/** The same tests as the page lays them out: what is given or looked at (blood, urine, scans, the cervix), and inside it what the
    patient must do, said once for all the tests it holds for. What asks most of him stands first. Cholesterol asks for an empty
    stomach only where the slip says so, and stands there with these words. */
const BANDS = {
  blood: { of: 'blood', parts: ['noFood', 'afterMeal', 'eat'] },
  urine: { of: 'blood', parts: ['eat'] },
  scans: { of: 'scan', parts: ['tellUs', 'askCentre', 'eat'] },
  cervix: { of: 'cervix', parts: ['noPeriod'] },
} as const satisfies Record<string, { of: keyof typeof GROUPS; parts: TestTag[] }>;
const URINE = ['urine', 'kidneyUrine', 'pregnancy'], IF_WRITTEN = 'cholesterol';
export interface Part { tag: TestTag; title: string; more: string | null; tests: Test[]; note: string | null }
export interface Band { id: keyof typeof BANDS; title: string; parts: Part[] }
export function testBands(site: Site): Band[] {
  const groups = testGroups(site), said = (key: string): string | null => (site.words.has(W(key)) ? site.t(W(key)) : null);
  return (Object.keys(BANDS) as Band['id'][]).map((id) => {
    const { of, parts } = BANDS[id];
    const all = groups.find((g) => g.id === of)?.tests ?? [];
    const tests = of === 'blood' ? all.filter((t) => URINE.includes(t.id) === (id === 'urine')) : [...all];
    if (id === 'urine') tests.sort((a, b) => URINE.indexOf(a.id) - URINE.indexOf(b.id));
    return {
      id, title: site.t(W(`tests.bands.${id}`)),
      parts: parts.map((tag) => ({
        tag, title: site.t(W(`tests.tags.${tag}`)), more: said(`tests.more.${tag}`), note: said(`tests.notes.${id}.${tag}`),
        tests: tests.filter((t) => (t.id === IF_WRITTEN ? 'noFood' : t.tag.id) === tag),
      })).filter((p) => p.tests.length),
    };
  }).filter((b) => b.parts.length);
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
  const priced = prices(site);
  const rows = Object.entries(list).map(([id, v]) => {
    const w = (part: string) => W(`vaccines.rows.${id}.${part}`);
    return {
      id, name: site.t(w('t')), who: site.t(w('who')), often: site.t(w('often')), price: priceOf(site, v),
      dose: priced ? site.rich(W('vaccines.dose'), { price: priceOf(site, v)! }) : [],
      extra: !priced ? null : v.booster ? site.t(w('booster'), { price: formatRupees(v.booster) })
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

/** The page's own name with its crimson word: the four titles follow the same switches as the menu's label (checkUpsTitle). */
export function titleKey(site: Site): string {
  const s = site.switches;
  return W(`head.title.${s.packages ? (s.vaccines ? 'all' : 'noVaccines') : s.vaccines ? 'noPackages' : 'testsOnly'}`);
}

/** The browser tab's title and the search engine's description: only what is switched on is promised. */
export function meta(site: SiteState): { title: string; description: string } {
  const s = site.switches;
  const priced = prices(site), says = [s.packages && (priced ? 'checkups' : 'checkupsNoPrices'), 'tests', s.vaccines && 'vaccines'];
  return {
    title: plain(site.t(W(priced ? 'meta.title' : 'meta.titleNoPrices'), { name: checkUpsTitle(site)! })),
    description: plain(says.filter(Boolean).map((x) => site.t(W(`meta.description.${x}`))).join(' ')),
  };
}
