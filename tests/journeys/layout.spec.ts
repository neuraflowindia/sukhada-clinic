/* What one browser, or one narrow phone, lays out differently from the others; each was found that way on 27 December 2026.
   See tests/journeys/README.md, "The other browsers". */
import { at } from './site.ts';
import { expect, open, press, test } from './visitor.ts';

const WIDTHS = { laptop: [1920, 1210], phone: [393, 360] } as const;
/** the week's bars are as long as the sittings: the shortest one is tried on every size of laptop */
const WEEKS = { laptop: [1920, 1440, 1366, 1210, 1100], phone: WIDTHS.phone } as const;
const sizeOf = (project: string): 'laptop' | 'phone' => (project.endsWith('phone') ? 'phone' : 'laptop');

for (const lang of ['en', 'hi'] as const) {
  for (const key of ['home', 'visit', 'doctor:physician', 'doctor:gynaecologist', 'care:diabetes', 'care:pregnancy']) {
    test(`the hours stay inside their bars: ${at(key, lang)}`, async ({ page }, { project }) => {
      for (const width of WEEKS[sizeOf(project.name)]) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, at(key, lang));
        const bars = page.locator('.wk-sit');
        expect(await bars.count()).toBeGreaterThan(0);
        const out = await bars.evaluateAll((all) => all.filter((bar) => bar.checkVisibility()).flatMap((bar) => {
          const box = bar.getBoundingClientRect(), row = bar.closest('.wk-lane')!.getBoundingClientRect(), says = [...bar.querySelectorAll('.wk-hours, .wk-bare')].find((x) => x.checkVisibility());
          if (!says) return bar.querySelector('.wk-leave') ? [] : [`${bar.textContent!.trim().slice(0, 40)}: no hours to be seen`];
          const text = document.createRange(); text.selectNodeContents(says);
          const t = text.getBoundingClientRect(), name = says.textContent!.trim();
          return [
            ...(t.left < box.left - 1 || t.right > box.right + 1 ? [`"${name}" leaves its bar by ${Math.round(Math.max(box.left - t.left, t.right - box.right))}px`] : []),
            ...(says.clientHeight > box.height + 1 ? [`"${name}" stands on more lines than its bar holds`] : []),
            ...(box.height > row.height + 1 ? [`"${name}" makes its bar ${Math.round(box.height)}px high in a row of ${Math.round(row.height)}px`] : []),
          ];
        }));
        expect([...new Set(out)], `${width} wide`).toEqual([]);
      }
    });
  }
}

/* the last cards change with the clock: in clinic hours they carry the doctors' numbers and the "Open now" line */
const MOMENTS = { open: '2026-12-28T11:10:00+05:30', closed: '2026-12-28T15:00:00+05:30' } as const;
for (const lang of ['en', 'hinglish', 'hi'] as const) {
  for (const moment of ['open', 'closed'] as const) {
    test(`every card of the signs stands inside the window, clinic ${moment}: ${at('emergency', lang)}`, async ({ page }, { project }) => {
      await page.clock.setFixedTime(new Date(MOMENTS[moment]));
      /* the page clips what is too wide, so a sideways scroll would never tell */
      for (const width of sizeOf(project.name) === 'phone' ? [393, 360, 320] : WIDTHS.laptop) {
        await page.setViewportSize({ width, height: 800 });
        await open(page, at('emergency', lang));
        await expect(page.locator(`[data-em-open="${moment === 'open'}"]`)).toBeVisible();
        for (const size of ['normal', 'large']) {
          await page.evaluate((s) => { document.documentElement.dataset.textSize = s; }, size);
          const cards = page.locator('.em-sign, .em-talk');
          expect(await cards.count()).toBeGreaterThan(12);
          const out = await cards.evaluateAll((all) => all.flatMap((card) => [card, ...card.querySelectorAll('h2, h3, li, p, a, img, .va-status-t')]
            .filter((e) => e.checkVisibility()).map((e) => ({ e, box: e.getBoundingClientRect() }))
            .filter(({ box }) => box.left < -1 || box.right > innerWidth + 1)
            .map(({ e, box }) => `${card.id} ${e.tagName}: ${Math.round(box.left)} to ${Math.round(box.right)}`)));
          expect([...new Set(out)], `${width} wide, ${size} text`).toEqual([]);
        }
      }
    });
  }
}

const SCENES = [['doctor:physician', '.dh-desk'], ['doctor:gynaecologist', '.dh-desk'], ['care:diabetes', '.cnh-tray'], ['care:pregnancy', '.cnh-tray']] as const;
for (const [key, scene] of SCENES) {
  test(`every thing on the desk or the tray stands where its picture has it: ${at(key)}`, async ({ page }, { project }) => {
    for (const width of WIDTHS[sizeOf(project.name)]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page, at(key));
      const things = page.locator(`${scene} [style*="left:calc("]`);
      expect(await things.count()).toBeGreaterThan(5);
      /* its place is written in the picture's own pixels; the scene's real width says how large one of them is */
      const out = await things.evaluateAll((all, scene) => all.map((e) => e as HTMLElement).filter((e) => e.checkVisibility() && e.offsetParent === e.closest(scene)).flatMap((e) => {
        const box = e.closest<HTMLElement>(scene)!, css = getComputedStyle(box), u = box.getBoundingClientRect().width / Number(css.getPropertyValue('--cw') || css.getPropertyValue('--w'));
        const [left, top, wide] = ['left', 'top', 'width'].map((side) => Number(new RegExp(`(?:^|;)${side}:\\s*calc\\((-?[\\d.]+)`).exec(e.getAttribute('style')!)![1]) * u);
        const off = Math.max(Math.abs(e.offsetLeft - parseFloat(getComputedStyle(e).marginLeft) - left!), Math.abs(e.offsetTop - top!), Math.abs(e.offsetWidth - Math.min(wide!, box.offsetWidth)));
        return off < 2 ? [] : [`${e.className}: ${off.toFixed(1)}px off`];
      }), scene);
      expect(out, `${width} wide`).toEqual([]);
    }
  });
}

test('after a tap on Menu nothing wears the keyboard\'s ring', async ({ page }) => {
  await open(page, at('home'));
  await press(page.locator('.sf-menu-btn').locator('visible=true').first());
  await expect(page.locator('#sf-menu-h')).toBeVisible();
  await expect(page.locator('#sf-menu-h')).toHaveCSS('box-shadow', 'none');
  await expect(page.locator('#sf-menu-h')).toHaveCSS('outline-style', 'none');
});

test('at the top of the iron scale the blood still stands on the foot of its tube', async ({ page }, { project }) => {
  for (const width of WIDTHS[sizeOf(project.name)]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, `${at('article:iron-and-tiredness')}?number=15`);
    const gap = await page.locator('.bs-well').evaluate((well) => well.getBoundingClientRect().bottom - well.querySelector('.bs-blood')!.getBoundingClientRect().bottom);
    expect(gap, `${width} wide`).toBeLessThanOrEqual(0.5);
  }
});
