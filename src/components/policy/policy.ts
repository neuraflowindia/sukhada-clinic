/* policy.ts — what a policy page shows (chunk 15 plan §5, §10). The English word file of each page holds its structure under
   `layout` (explained at the top of content/pages/privacy/en.yaml); this reads it, applies the switches and gives the words,
   so the components only draw. A part whose blocks are all hidden is left out, and so leaves the contents list too.
   Anything the layout names that is not known here stops the build. */
import { evalCondition } from '../../lib/switches.ts';
import { formatRupees } from '../../lib/i18n.ts';
import type { SiteState } from '../../lib/site-state.ts';
import { ICONS, type IconName } from '../ui/icons.ts';

export type PolicyPage = 'privacy' | 'terms' | 'cancellations';
export const POLICY_PAGES: PolicyPage[] = ['privacy', 'terms', 'cancellations'];

/** A piece of a sentence: plain, standing out (`strong`), a link to another site (`out`), or an emergency number (`sos`). */
export interface Piece { text: string; kind?: 'strong' | 'out' | 'sos'; href?: string }
export interface Line { pieces: Piece[]; /** the sentence leads somewhere: a part of this page, or another policy page */ to?: { href: string; label?: string } }
/** One moment of the time line on the privacy page: when, what is noted, deleted or stays then, and what it is for. */
export interface Moment { id: string; when: string; lines: Line[]; why?: string }
/** Someone who can see a patient's details, and on what condition. */
export interface Person { id: string; name: string; note?: string }
/** One answer on the cancellations page: what happens (`case`), what it means for the money (`is` gives its colour and icon),
    and what else is true of it (`also`). */
export interface Answer { is: 'free' | 'back' | 'kept' | 'extra'; case?: string; text: string; also?: string }
/** One kind of visit: its fee with each doctor (while `fees` is on), when it is paid, and an answer for each case. */
export interface OutcomeRow { id: string; name: string; note: string; fees: Array<{ who: string; fee: string }>; cells: Answer[] }
export interface Tile { line: Line; icon: IconName }
/** A part that few people need: closed, with its answer in one line; its whole text opens on demand. */
export interface Fold { id: string; title: string; say: string; blocks: Block[] }
export type Block =
  | { kind: 'text'; line: Line }
  | { kind: 'list'; lines: Line[] }
  | { kind: 'times'; moments: Moment[] }
  | { kind: 'people'; people: Person[] }
  | { kind: 'outcomes'; rows: OutcomeRow[] }
  | { kind: 'tiles'; tiles: Tile[] }
  | { kind: 'folds'; folds: Fold[] }
  | { kind: 'contacts' }
  | { kind: 'actions' };
export interface Part { id: string; title: string; /** a picture beside its name (PolicyText.astro) */ pic?: string; blocks: Block[] }

interface RawLine { b: string; when?: string; link?: string; href?: string; to?: string }
interface RawTimes { times: string; moments: Array<{ id: string; when?: string; lines: RawItem[] }> }
interface RawPeople { people: string; rows: string[] }
interface RawFolds { folds: Array<{ id: string; when?: string; say: RawItem[]; blocks: RawBlock[] }> }
interface RawOutcomes { outcomes: string; when?: string; rows: Array<{ id: string; when?: string; fee?: 'fee' | 'videoFee'; cells: Array<{ case?: string; is: Answer['is'] }> }> }
interface RawTiles { tiles: Array<RawLine & { icon: IconName }> }
type RawItem = string | RawLine;
type RawBlock = RawItem | RawItem[] | RawTimes | RawPeople | RawOutcomes | RawTiles | RawFolds;
interface RawPart { id: string; when?: string; pic?: string; blocks: RawBlock[] }

const PARTS: Record<string, 1> = { contacts: 1, actions: 1 };

/** Cuts `text` at every place where `re` matches; the matches go through `make`. */
function cut(pieces: Piece[], re: RegExp, make: (match: string) => Piece): Piece[] {
  return pieces.flatMap((p) => (p.kind ? [p] : p.text.split(re).filter(Boolean).map((t) => (t.match(re)?.[0] === t ? make(t) : { text: t }))));
}
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One sentence of the words as the parts draw it; its emergency numbers call. */
export function line(site: SiteState, ns: PolicyPage, group: string, raw: RawItem): Line {
  const item: RawLine = typeof raw === 'string' ? { b: raw } : raw;
  const key = `${ns}:${group}.${item.b}`;
  let pieces: Piece[] = site.rich(key).map((s) => (s.key ? { text: s.text, kind: 'strong' } : { text: s.text }));
  if (item.link) {
    const words = item.link;
    if (!pieces.some((p) => p.text.includes(words))) throw new Error(`policy: "${key}" does not hold the linked words "${words}"`);
    pieces = cut(pieces, new RegExp(`(${escape(words)})`), (text) => ({ text, kind: 'out', href: item.href }));
  }
  /* the emergency numbers of a sentence that names them are call links */
  if (/\{(emergency|ambulance)\}/.test(site.words.raw(key))) {
    const { general, ambulance } = site.practice.emergency;
    pieces = cut(pieces, new RegExp(`\\b(${escape(general)}|${escape(ambulance)})\\b`), (text) => ({ text, kind: 'sos', href: `tel:${text}` }));
  }
  if (!item.to) return { pieces };
  const page = POLICY_PAGES.find((p) => p === item.to);
  return { pieces, to: page ? { href: site.routes.path(page, site.lang), label: site.t(`footer.${page}`) } : { href: `#${item.to}`, label: site.t(`${ns}:sections.${item.to}.title`) } };
}

/** Each doctor's fee, for a visit or a video visit; nothing while `fees` is off. */
function feesOf(site: SiteState, kind: 'fee' | 'videoFee'): OutcomeRow['fees'] {
  const s = site.switches;
  if (!s.fees) return [];
  return site.practice.doctors.filter((d) => s[`show.${d.role}`] && (kind === 'fee' || s[`videoFor.${d.role}`])).map((d) => ({ who: d.name.short[site.lang], fee: formatRupees(d[kind]) }));
}

/** The parts of a page in reading order; the first is always "In short". */
export function policyParts(site: SiteState, ns: PolicyPage): Part[] {
  const layout = (site.bundles[ns]?.en as { layout?: RawPart[] } | undefined)?.layout;
  if (!layout?.length) throw new Error(`policy: content/pages/${ns}/en.yaml has no layout`);
  const on = (x: { when?: string } | string): boolean => typeof x === 'string' || evalCondition(x.when, site.switches);
  const has = (key: string): string | undefined => (site.has(key) ? site.t(key) : undefined);
  const read = (group: string, raw: RawBlock[]): Block[] => raw.flatMap((b): Block[] => {
    if (Array.isArray(b)) {
      const lines = b.filter(on).map((x) => line(site, ns, group, x));
      return lines.length ? [{ kind: 'list', lines }] : [];
    }
    if (typeof b === 'object' && 'times' in b) {
      const moments = b.moments.filter(on).map((m): Moment => ({ id: m.id, when: site.t(`${ns}:${b.times}.${m.id}.when`), why: has(`${ns}:${b.times}.${m.id}.why`), lines: m.lines.filter(on).map((x) => line(site, ns, `${b.times}.${m.id}`, x)) })).filter((m) => m.lines.length);
      return moments.length ? [{ kind: 'times', moments }] : [];
    }
    if (typeof b === 'object' && 'people' in b) return [{ kind: 'people', people: b.rows.map((id) => ({ id, name: site.t(`${ns}:${b.people}.${id}.name`), note: has(`${ns}:${b.people}.${id}.note`) })) }];
    if (typeof b === 'object' && 'outcomes' in b) {
      const k = `${ns}:${b.outcomes}`;
      const rows = b.rows.filter(on).map((r): OutcomeRow => ({
        id: r.id, name: site.t(`${k}.rows.${r.id}.name`), note: site.t(`${k}.rows.${r.id}.note`), fees: r.fee ? feesOf(site, r.fee) : [],
        cells: r.cells.map((c) => ({ is: c.is, case: c.case && site.t(`${k}.cases.${c.case}`), text: site.t(`${k}.answers.${c.is}`), also: has(`${k}.also.${c.is}`) })),
      }));
      for (const r of rows) if (r.cells.length !== 1 && r.cells.length !== 3) throw new Error(`policy: the row "${r.id}" needs three answers, or one for all`);
      return [{ kind: 'outcomes', rows }];
    }
    if (typeof b === 'object' && 'tiles' in b) {
      const tiles = b.tiles.filter(on).map((t) => { if (!ICONS.includes(t.icon)) throw new Error(`policy: no icon "${t.icon}"`); return { line: line(site, ns, group, t), icon: t.icon }; });
      return tiles.length ? [{ kind: 'tiles', tiles }] : [];
    }
    if (typeof b === 'object' && 'folds' in b) {
      const folds = b.folds.filter(on).map((f): Fold => {
        const say = f.say.filter(on);
        if (say.length !== 1) throw new Error(`policy: the closed part "${f.id}" needs one line that answers it`);
        return { id: f.id, title: site.t(`${ns}:sections.${f.id}.title`), say: line(site, ns, `sections.${f.id}`, say[0]!).pieces.map((p) => p.text).join(''), blocks: read(`sections.${f.id}`, f.blocks) };
      }).filter((f) => f.blocks.length);
      return folds.length ? [{ kind: 'folds', folds }] : [];
    }
    if (typeof b === 'string' && b in PARTS) return [{ kind: b as 'contacts' | 'actions' }];
    return on(b) ? [{ kind: 'text', line: line(site, ns, group, b) }] : [];
  });
  return layout.filter(on).flatMap((raw): Part[] => {
    const group = raw.id === 'short' ? 'short' : `sections.${raw.id}`, blocks = read(group, raw.blocks);
    return blocks.length ? [{ id: raw.id, title: site.t(`${ns}:${group}.title`), pic: raw.pic, blocks }] : [];
  });
}

/** The clinic's name and address in one line, for the letterhead on paper and the post. */
export function postAddress(site: SiteState): string {
  const { name, address } = site.practice.clinic;
  return `${name[site.lang]}, ${address.line1[site.lang]}, ${address.city[site.lang]} ${address.postcode}`;
}
