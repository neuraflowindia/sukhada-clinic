/* Every kind of page against WCAG 2.2, A and AA, as axe-core checks it: day and night, English and Hindi.
   The site has no button to pause its motion, on purpose (the owner's decision); axe-core has no rule that asks for one, so no
   rule is turned off here. */
import AxeBuilder from '@axe-core/playwright';
import { at, PAGES } from './site.ts';
import { expect, open, test } from './visitor.ts';

/** axe-core brings its own copy of the browser's types */
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page'];
const LEVELS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

/* everything stands in its place at once: axe reads what is there, not what is still arriving */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const theme of ['day', 'night'] as const) {
  for (const lang of ['en', 'hi'] as const) {
    for (const key of PAGES) {
      test(`${at(key, lang)} by ${theme} is accessible`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('site.theme', t), theme);
        await open(page, at(key, lang));
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const { violations } = await new AxeBuilder({ page: page as unknown as AxePage }).withTags(LEVELS).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? n.none[0]?.message ?? n.all[0]?.message ?? v.help})`).join(' | ')}`)).toEqual([]);
      });
    }
  }
}
