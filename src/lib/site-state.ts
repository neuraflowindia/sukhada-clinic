/* site-state.ts — the one path for switches, settings, time and words (chunk 03 plan §3).
   Every page calls `getSiteState(Astro)` once; templates and components receive the result as a `site` prop and
   never import data files. Values come through the source layer (src/lib/source/); under `astro dev` the review
   panel's `dev-overrides` cookie is merged on top (never in a build).

     const site = await getSiteState(Astro);
     site.switches['booking']          every switch of switches.yaml, plus derived keys (switches.ts)
     site.settings.holidays            settings (holidays, leave, minChildAge, afterHours, siteUrl)
     site.now                          the moment drawn (the panel's clock override under dev)
     site.lang                         'en' | 'hinglish' | 'hi', decided by the address
     site.t('home:hero.headline')      words (i18n.ts); site.rich(…) keeps the crimson key word
     site.clock.topLine                the open-now line, drawn by the server (clock-client.ts refreshes it)
     site.practice / site.care         the practice's facts and the care catalogue
     site.articles / .checkups / .questionGroups   the data of the library, the check-ups page and the questions page
     site.routes.path('care:pcos', site.lang)   any address in any language */

import { computeClock, fromIndiaLocal, india, type ClockInput, type ClockTemplates, type ClockView } from './clock.ts';
import type { ClockPayload } from './clock-client.ts';
import { DEV_COOKIE, parseOverrides, type DevOverrides } from './dev-overrides.ts';
import { formatRupees, Words, type Segment, type Vars } from './i18n.ts';
import { makeRoutes, resolve, type Resolution, type Routes } from './routes.ts';
import { readArticles, readCare, readCheckups, readPlates, readPractice, readQuestionGroups, readSwitchCatalogue, readWordBundles, type WordBundles } from './source/index.ts';
import type { Article } from './source/articles.ts';
import type { CheckupsFile } from './source/checkups.ts';
import type { QuestionGroups } from './source/question-groups.ts';
import { leaveFromPractice } from './source/convert.ts';
import { channelsPhrase, contactUsPhrase, deriveSwitches, feeListVars, guardWarnings, messageChannelsPhrase } from './switches.ts';
import type { Care, Lang, Practice, Settings, SwitchDef, Switches } from './types.ts';
import { compareLanguage, flatten } from './words-check.ts';
import { LANGS } from './types.ts';

export interface FallbackSummary {
  namespace: string;
  lang: Lang;
  missing: string[];
}

export interface SiteState {
  lang: Lang;
  switches: Switches;
  settings: Settings;
  now: Date;
  /** the route of this address (page, notFound, redirect or dev) */
  route: Resolution;
  /** the address as requested, and the same page's English address (for alternates) */
  currentPath: string;
  englishPath: string;
  practice: Practice;
  care: Care;
  plates: Record<string, unknown>;
  /** the health library's articles, in the order of articles.yaml (empty while the file is missing); lib/articles.ts applies the switches */
  articles: Article[];
  /** prices and contents of the check-ups page (checkups.yaml), or null while the file is missing */
  checkups: CheckupsFile | null;
  /** the groups of /questions and what its find box looks in (question-groups.yaml) */
  questionGroups: QuestionGroups;
  routes: Routes;
  words: Words;
  t: (key: string, vars?: Vars) => string;
  rich: (key: string, vars?: Vars) => Segment[];
  has: (key: string) => boolean;
  clock: ClockView;
  /** serialise into <script type="application/json" data-clock-input> for clock-client.ts */
  clockPayload: ClockPayload;
  /** raw word files (structure for content.ts); components use site.t / content.ts instead */
  bundles: WordBundles;
  dev: {
    enabled: boolean;
    overrides: DevOverrides | null;
    catalogue: SwitchDef[];
    defaults: Switches;
    /** keys that fall back to English under dev, per word file */
    fallbacks: FallbackSummary[];
    guardWarnings: string[];
  };
}

/** What getSiteState needs from Astro (the page's `Astro` object fits). */
export interface AstroLike {
  url: URL;
  cookies: { get(name: string): { value: string } | undefined };
}

const CLOCK_KEYS: Record<keyof ClockTemplates, string> = {
  openNow: 'status.openNow',
  closedNow: 'status.closedNow',
  doctorTill: 'status.doctorTill',
  doctorFrom: 'status.doctorFrom',
  doctorAway: 'status.doctorAway',
  opensToday: 'status.opensToday',
  opensTomorrow: 'status.opensTomorrow',
  opensOn: 'status.opensOn',
  hereTill: 'status.hereTill',
  hereToday: 'status.hereToday',
  hereTomorrow: 'status.hereTomorrow',
  hereOn: 'status.hereOn',
  hereAway: 'status.hereAway',
  row: 'status.row',
  line: 'status.line',
  weekly: 'status.weekly',
  replyFrom: 'status.replyFrom',
  replyOn: 'status.replyOn',
  emergencyWithAmbulance: 'emergency.withAmbulance',
  noticeClosedOn: 'notice.closedOn',
  noticeMorningOnly: 'notice.morningOnly',
  noticeAway: 'notice.away',
  noticeAwayDay: 'notice.awayDay',
  noticeOtherAsUsual: 'notice.otherAsUsual',
};

/** Fills the page-wide values in a template and keeps the per-moment ones ({time}, {doctor} …) for the clock. */
function partial(template: string, vars: Readonly<Vars>): string {
  return template.replace(/\{([\w.-]+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

function fallbackSummary(bundles: WordBundles): FallbackSummary[] {
  const out: FallbackSummary[] = [];
  for (const [namespace, files] of Object.entries(bundles)) {
    const en = flatten(files.en ?? {});
    for (const lang of LANGS.filter((l) => l !== 'en')) {
      const report = compareLanguage(namespace, lang, en, flatten(files[lang] ?? {}));
      if (report.missing.length) out.push({ namespace, lang, missing: report.missing });
    }
  }
  return out;
}

/** The page-wide placeholder values ({physician}, {fee.physician}, {emergency} …) in the page's language. */
function baseVars(practice: Practice, settings: Settings, lang: Lang, now: Date, words: Words): Vars {
  const c = practice.clinic;
  const vars: Vars = {
    clinic: c.name[lang],
    'clinic.short': c.short[lang],
    area: c.address.area[lang],
    city: c.address.city[lang],
    address: `${c.address.line1[lang]}, ${c.address.city[lang]} ${c.address.postcode}`,
    landmark: c.landmark[lang],
    phone: c.phone.display,
    whatsapp: c.whatsapp.display,
    email: c.email,
    emergency: practice.emergency.general,
    ambulance: practice.emergency.ambulance,
    pregnancyTransport: practice.emergency.pregnancyTransport,
    poisonLine: practice.emergency.poisonLine,
    talkLine: practice.emergency.talkLine,
    pndt: c.pndtRegistration,
    clinicRegistration: c.clinicRegistration,
    since: c.since,
    year: india(now).wall.getUTCFullYear(),
    rating: c.google.rating.toFixed(1),
    reviewCount: c.google.reviewCount,
    followUpDays: c.followUpFreeDays,
    parkingSpaces: c.parkingSpaces,
    arriveEarlyMinutes: c.arriveEarlyMinutes,
    visitMinutes: c.visitMinutes,
  };
  for (const d of practice.doctors) {
    vars[d.role] = d.name.short[lang];
    vars[`${d.role}.full`] = d.name.full[lang];
    vars[`${d.role}.first`] = d.name.first[lang];
    vars[`fee.${d.role}`] = formatRupees(d.fee);
    vars[`videoFee.${d.role}`] = formatRupees(d.videoFee);
  }
  words.addVars(vars);
  const age = settings.minChildAge;
  words.addVars({ minChildAge: words.t(age === 1 ? 'grammar.year' : 'grammar.years', { n: age }).replace(' ', '\u00a0') });
  return vars;
}

export async function getSiteState(Astro: AstroLike): Promise<SiteState> {
  const devEnabled = import.meta.env.DEV;
  const [practiceFile, catalogue, care, plates, articles, checkups, questionGroups, bundles] = await Promise.all([
    readPractice(),
    readSwitchCatalogue(),
    readCare(),
    readPlates(),
    readArticles(),
    readCheckups(),
    readQuestionGroups(),
    readWordBundles(),
  ]);

  const overrides = devEnabled ? parseOverrides(Astro.cookies.get(DEV_COOKIE)?.value) : null;

  /* switches: defaults → dev override → derived keys */
  const switches = deriveSwitches({ ...catalogue.defaults, ...(overrides?.switches ?? {}) });

  /* settings and leave: the data files → dev override */
  let practice = practiceFile;
  if (overrides?.leave) {
    const leave = overrides.leave;
    practice = { ...practice, doctors: practice.doctors.map((d) => ({ ...d, leave: leave.filter((l) => l.doctor === d.role).map(({ from, to }) => ({ from, to })) })) };
  }
  const settings: Settings = {
    ...catalogue.settings,
    holidays: overrides?.holidays ?? catalogue.settings.holidays,
    minChildAge: overrides?.minChildAge ?? catalogue.settings.minChildAge,
    leave: leaveFromPractice(practice),
  };

  const now = overrides?.now ? fromIndiaLocal(overrides.now) : new Date();

  const routeCtx = { care, practice, articles };
  const route = resolve(Astro.url.pathname, routeCtx, switches, { dev: devEnabled });
  const lang: Lang = route.kind === 'page' || route.kind === 'notFound' ? route.lang : 'en';
  const englishPath = route.kind === 'page' || route.kind === 'notFound' ? route.englishPath : '/';
  /* Hindi pages show the doctors' monograms in Devanagari (fit review, 16 Dec 2026): every disc reads d.initials */
  if (lang === 'hi') practice = { ...practice, doctors: practice.doctors.map((d) => ({ ...d, initials: d.initialsHi ?? d.initials })) };
  const routes = makeRoutes(routeCtx, switches);

  const words = new Words({ lang, bundles, allowFallback: devEnabled });
  baseVars(practice, settings, lang, now, words);

  /* the state object is completed below; the switch helpers need t() and routes, which exist now */
  const site = {
    lang,
    switches,
    settings,
    now,
    route,
    currentPath: Astro.url.pathname,
    englishPath,
    practice,
    care,
    plates,
    articles,
    checkups,
    questionGroups,
    routes,
    words,
    t: (key: string, vars?: Vars) => words.t(key, vars),
    rich: (key: string, vars?: Vars) => words.rich(key, vars),
    has: (key: string) => words.has(key),
    bundles,
  } as SiteState;

  /* values that depend on the switches and other words */
  words.addVars({ channels: channelsPhrase(site), contactUs: contactUsPhrase(site), messageChannels: messageChannelsPhrase(site) });
  words.addVars(feeListVars(site));
  /* {physician.who} begins a sentence: the doctor's name, or "A physician" while that doctor is hidden */
  words.addVars(Object.fromEntries(practice.doctors.map((d) => [`${d.role}.who`, switches[`show.${d.role}`] ? d.name.short[lang] : words.t(`doctor.anyone.${d.role}`)])));

  /* the clock: same input on the server and in the browser */
  const templates = Object.fromEntries(
    Object.entries(CLOCK_KEYS).map(([k, key]) => [k, partial(words.raw(key), words.values)]),
  ) as unknown as ClockTemplates;
  const input: ClockInput = {
    lang,
    doctors: practice.doctors
      .filter((d) => switches[`show.${d.role}`])
      .map((d) => ({ role: d.role, name: d.name.short[lang], sessions: d.sessions, leave: d.leave })),
    holidays: settings.holidays,
    templates,
    live: !!switches.openNow,
  };
  site.clock = computeClock(input, now);
  site.clockPayload = overrides?.now ? { input, fixedAt: overrides.now } : { input };

  site.dev = {
    enabled: devEnabled,
    overrides,
    catalogue: catalogue.defs,
    defaults: catalogue.defaults,
    fallbacks: devEnabled ? fallbackSummary(bundles) : [],
    guardWarnings: devEnabled ? guardWarnings(switches) : [],
  };
  return site;
}
