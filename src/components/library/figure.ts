/* figure.ts — what every article's figure asks of its article. Runs on the server only. */
import type { SiteState } from '../../lib/site-state.ts';

interface Part { id: string; blocks: unknown[] }

/** The article's word file: "articles/iron-and-tiredness". */
export const articleWords = (slug: string): string => `articles/${slug}`;

/** The key of the heading that stands on the board: the title of the section that opens with the figure. A figure in the
    middle of a section has none, because its heading already stands on the sheet above it. */
export function boardTitle(site: SiteState, slug: string): string | undefined {
  const layout = (site.bundles[articleWords(slug)]?.en as { layout?: Part[] } | undefined)?.layout ?? [];
  const part = layout.find((p) => p.blocks[0] === 'figure');
  return part && `${articleWords(slug)}:sections.${part.id}.title`;
}
