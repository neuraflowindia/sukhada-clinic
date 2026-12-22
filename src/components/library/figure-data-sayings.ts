/* figure-data-sayings.ts — how the sayings of the pregnancy article are sorted (chunk 13 plan §5.6). The verdict of each saying
   stands in the article itself (figure.<id>.verdict in en.yaml: right | partly | wrong). A saying that a doctor adds there goes
   into its tray by itself, after the ones named here. */

export type Verdict = 'right' | 'partly' | 'wrong';

/** The three trays. No red for "not true": nobody at home did anything wrong. */
export const TRAYS = [
  { verdict: 'right', tone: 'sage', mark: 'check', turn: -3 },
  { verdict: 'partly', tone: 'honey', mark: 'half', turn: 2.5 },
  { verdict: 'wrong', tone: 'slate', mark: 'cross', turn: -2 },
] as const;

/** The order in which they are read. */
const ORDER = ['stomach', 'coconut', 'papaya', 'chai', 'two', 'pineapple', 'eggs', 'milk', 'kesar', 'ghee'];

/** The ids of the sayings with this verdict, from the English article's `figure` group. */
export function sayingsOf(figure: Record<string, unknown>, verdict: Verdict): string[] {
  const place = (id: string): number => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  return Object.keys(figure)
    .filter((id) => (figure[id] as { verdict?: string } | null)?.verdict === verdict)
    .sort((a, b) => place(a) - place(b));
}

/** Where a saying comes from before it settles: across and down in pixels, and its turn in degrees; ten mouths, no two alike. */
export const FROM = [
  [-34, 10, -2], [26, -8, 1.6], [-18, -14, 1.2], [38, 12, 2], [-40, 6, -1.4],
  [14, -16, -1.8], [32, 9, 1.5], [-28, 14, 1.8], [10, 16, -1.6], [36, -10, -2],
] as const;
