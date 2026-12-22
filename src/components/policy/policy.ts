/* policy.ts — what a policy page shows (chunk 15 plan §5, §10). The English word file of each page holds its structure under
   `layout` (explained at the top of content/pages/privacy/en.yaml); this reads it, applies the switches and gives the words,
   so the components only draw. A part whose blocks are all hidden is left out, and so leaves the contents list too.
   Anything the layout names that is not known here stops the build. */
import { evalCondition } from '../../lib/switches.ts';
import type { SiteState } from '../../lib/site-state.ts';

export type PolicyPage = 'privacy' | 'terms' | 'cancellations';
export const POLICY_PAGES: PolicyPage[] = ['privacy', 'terms', 'cancellations'];

/** A piece of a sentence: plain, standing out (`strong`), a link to another site (`out`), or an emergency number (`sos`). */
export interface Piece { text: string; kind?: 'strong' | 'out' | 'sos'; href?: string }
export interface Line { pieces: Piece[]; /** the sentence leads somewhere: a part of this page, or another policy page */ to?: { href: string; label?: string } }
export interface KeepRow { id: string; what: string; why: string }
export interface KeepGroup { id: string; long: string; rows: KeepRow[] }
export type Block =
  | { kind: 'text'; line: Line }
  | { kind: 'list'; lines: Line[] }
  | { kind: 'table'; groups: KeepGroup[] }
  | { kind: 'contacts' }
  | { kind: 'actions' };
export interface Part { id: string; title: string; blocks: Block[] }

interface RawLine { b: string; when?: string; link?: string; href?: string; to?: string }
interface RawTable { table: string; groups: Array<{ id: string; when?: string; rows: Array<{ id: string; when?: string }> }> }
type RawItem = string | RawLine;
interface RawPart { id: string; when?: string; blocks: Array<RawItem | RawItem[] | RawTable> }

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
  return { pieces, to: page ? { href: site.routes.path(page, site.lang), label: site.t(`footer.${page}`) } : { href: `#${item.to}` } };
}

/** The parts of a page in reading order; the first is always "In short". */
export function policyParts(site: SiteState, ns: PolicyPage): Part[] {
  const layout = (site.bundles[ns]?.en as { layout?: RawPart[] } | undefined)?.layout;
  if (!layout?.length) throw new Error(`policy: content/pages/${ns}/en.yaml has no layout`);
  const on = (x: { when?: string } | string): boolean => typeof x === 'string' || evalCondition(x.when, site.switches);
  return layout.filter(on).flatMap((raw): Part[] => {
    const group = raw.id === 'short' ? 'short' : `sections.${raw.id}`;
    const blocks = raw.blocks.flatMap((b): Block[] => {
      if (Array.isArray(b)) {
        const lines = b.filter(on).map((x) => line(site, ns, group, x));
        return lines.length ? [{ kind: 'list', lines }] : [];
      }
      if (typeof b === 'object' && 'table' in b) {
        const groups = b.groups.filter(on).map((g) => ({
          id: g.id, long: site.t(`${ns}:${b.table}.groups.${g.id}`),
          rows: g.rows.filter(on).map((r) => ({ id: r.id, what: site.t(`${ns}:${b.table}.rows.${r.id}.what`), why: site.t(`${ns}:${b.table}.rows.${r.id}.why`) })),
        })).filter((g) => g.rows.length);
        return groups.length ? [{ kind: 'table', groups }] : [];
      }
      if (typeof b === 'string' && b in PARTS) return [{ kind: b as 'contacts' | 'actions' }];
      return on(b) ? [{ kind: 'text', line: line(site, ns, group, b) }] : [];
    });
    return blocks.length ? [{ id: raw.id, title: site.t(`${ns}:${group}.title`), blocks }] : [];
  });
}

/** The clinic's name and address in one line, for the letterhead on paper and the post. */
export function postAddress(site: SiteState): string {
  const { name, address } = site.practice.clinic;
  return `${name[site.lang]}, ${address.line1[site.lang]}, ${address.city[site.lang]} ${address.postcode}`;
}
