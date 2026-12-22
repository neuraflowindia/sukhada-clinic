/* site-words.ts — tests/page/pages/site.ts for tests without a page. */
export type { SiteState } from '../../page/pages/site.ts';
export const { siteAt } = await import('../../page/pages/site.ts');
await siteAt('/');   // every word file is read here, once, and not inside the first test's time
