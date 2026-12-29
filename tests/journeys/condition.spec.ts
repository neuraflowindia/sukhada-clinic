/* The two condition pages: one Book for each group of problems with every problem's facts still there, the weeks dial with
   its example and her own week, and the doctor's week above the doctor's card. The sugar reading is in patient.spec.ts. */
import { at, LANGS, practice } from './site.ts';
import { expect, noSidewaysScroll, open, press, test } from './visitor.ts';
import DIAL from '../../src/assets/tray/tray-women-meta.json' with { type: 'json' };

const SIDES = [['care:diabetes', 'physician'], ['care:pregnancy', 'gynaecologist']] as const;

for (const [key, role] of SIDES) {
  test(`${at(key)}: one Book for each group, and nothing of a problem lost`, async ({ page }, { project }) => {
    await open(page, at(key));
    const groups = page.locator('.cn-chapter');
    await expect(groups).toHaveCount(3);
    /* the only Book inside a problem is the older parent's own, for somebody else */
    await expect(page.locator('.cnp [data-book]:not([data-book-for])')).toHaveCount(0);
    for (const group of await groups.all()) {
      const close = group.locator('.cc');
      await expect(close.locator('a[data-book]')).toHaveAttribute('href', `${at('book')}?doctor=${role}`);
      if (project.name.endsWith('phone')) { await expect(close).toBeHidden(); continue; }
      await expect(close.locator('a[data-book]')).toBeVisible();
      /* what happens at the visit: every problem of the group, by its name, with the lines its own row has on a phone */
      const problems = group.locator('.cnp');
      await expect(close.locator('h4')).toHaveText(await problems.locator('.cnp-h').allTextContents());
      const lines = (await problems.locator('.cnp-visit li').allTextContents()).map((x) => x.trim());
      expect(lines.length).toBeGreaterThan(0);
      expect((await close.locator('li:not(.cc-read li)').allTextContents()).map((x) => x.trim())).toEqual(lines);
    }
  });

  test(`${at(key)}: the doctor's week stands above the doctor's card`, async ({ page }) => {
    await open(page, at(key));
    const week = page.locator('.wn-week'), card = page.locator('.wn-card');
    await week.scrollIntoViewIfNeeded();
    await expect(week).toBeVisible();
    await expect(week).toContainText(practice.doctors.find((d) => d.role === role)!.name.short.en);
    expect((await week.boundingBox())!.y).toBeLessThan((await card.boundingBox())!.y);
    await noSidewaysScroll(page, at(key));
  });
}

for (const lang of LANGS) {
  test(`the weeks dial shows an example, then her own week (${lang})`, async ({ page }, { project }) => {
    await open(page, at('care:pregnancy', lang));
    const dial = page.locator('[data-wf]'), rows = dial.locator('[data-wf-row]'), said = dial.locator('[data-wf-out]');
    if (project.name.endsWith('phone')) await expect(dial).toBeVisible();   // the link has opened its row
    await expect(dial.locator('.ww-big')).toHaveText('8');
    await expect(rows.first()).toHaveAttribute('data-at', 'example');
    await expect(rows.first().locator('[data-wf-tag]')).toBeHidden();
    /* the scale stands round and in the middle of the pictured face: as wide as high, its middle at the disc's */
    const face = (await dial.locator('.wf-scale').boundingBox())!, picture = (await dial.locator('.wf-thing img').boundingBox())!;
    const part = picture.width / DIAL.pieces.wheel.w;
    expect(Math.abs(face.width / (DIAL.wheel.rx * 2) - face.height / (DIAL.wheel.ry * 2))).toBeLessThan(0.01);
    expect(Math.abs(face.x + face.width / 2 - picture.x - (DIAL.disc.cx - DIAL.pieces.wheel.x) * part)).toBeLessThan(3);
    expect(Math.abs(face.y + face.height / 2 - picture.y - (DIAL.disc.cy - DIAL.pieces.wheel.y) * part)).toBeLessThan(3);
    /* the first day of the month three before this one: between 12 and 18 weeks, whatever the day */
    await dial.locator('[data-wf-in="month"]').selectOption({ index: 4 });
    await dial.locator('[data-wf-in="day"]').selectOption({ index: 1 });
    await expect(said).not.toHaveAttribute('data-state', 'example');
    const weeks = (await dial.locator('.ww-big').textContent())!;
    expect(Number(weeks)).toBeGreaterThan(8);
    await expect(said.locator('b')).toContainText(weeks);
    /* without a graphics card Safari's engine draws the whole long page again when the answer grows, seconds for one frame */
    await expect(said).toBeInViewport({ ratio: 1, timeout: 30_000 });
    await expect(dial.locator('[data-at="now"], [data-at="next"]')).not.toHaveCount(0);
    await expect(dial.locator('[data-at="example"]')).toHaveCount(0);
    await noSidewaysScroll(page, 'the weeks dial');
  });
}

/* the instruments in the first screen: a press lands on the tool that answers, open and clear of the bars */
for (const [key, tools] of [['care:diabetes', ['bp-number', 'sugar-number']], ['care:pregnancy', ['my-weeks', 'period-check', 'bp-in-pregnancy']]] as const) {
  test(`${at(key)}: an instrument on the tray leads to its tool`, async ({ page }) => {
    for (const id of tools) {
      await open(page, at(key).split('#')[0]!);
      await page.locator(`.cnh-hit[href="#${id}"] .cnh-ask`).click();
      const title = page.locator(`#${id} :is(.nc-title, .pk-title, .wf-title)`);
      await expect(title).toBeInViewport({ ratio: 1 });
      await expect.poll(() => title.evaluate((e) => { const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return !!top && e.contains(top); }), id).toBe(true);
    }
  });
}

test('a BP reading: its range is tapped, nothing is typed, and at home the line is lower', async ({ page }) => {
  await open(page, at('care:diabetes').split('#')[0]!);
  await page.locator('.cnh-hit[href="#bp-number"] .cnh-ask').click();
  const tool = page.locator('[data-nc="bp"]'), answer = tool.locator('[data-nc-out]'), row = tool.locator('.nc-row[data-on]');
  const range = (band: string) => tool.locator(`.nc-seg:has(input[value="${band}"])`);
  await expect(tool.locator('input:not([type="radio"])')).toHaveCount(0);
  await expect(answer).toHaveText(/\S/);
  await expect(row).toHaveCount(0);
  await press(range('high'));
  await expect(row).toHaveAttribute('data-band', 'high');
  await expect(range('high').locator('visible=true').filter({ hasText: '135' }).first()).toBeVisible();
  await expect(answer.locator('a[data-book]')).toBeVisible();
  await press(tool.locator('label:has(input[value="clinic"])'));
  await expect(range('high').locator('visible=true').filter({ hasText: '140' }).first()).toBeVisible();
  await press(range('raised'));
  await expect(row).toHaveAttribute('data-band', 'raised');
  await expect(answer.locator('a[data-book]')).toHaveCount(0);
  await press(range('veryHigh'));
  await expect(row).toHaveAttribute('data-band', 'veryHigh');
  await expect(answer.locator(`a[href="tel:${practice.emergency.general}"]`)).toBeVisible();
  await expect(answer).toBeInViewport();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the dial is a picture with its example, and asks for no date', async ({ page }) => {
    await page.goto(at('care:pregnancy'));
    const dial = page.locator('.wf');
    await expect(dial.locator('.wf-out')).toHaveText(/\S/);
    await expect(dial.locator('.wf-form')).toBeHidden();
    await expect(dial.locator('.wf-row')).toHaveCount(6);
  });
  test('a number chart is read as printed, and offers nothing to tap', async ({ page }) => {
    await page.goto(at('care:diabetes'));
    const chart = page.locator('[data-nc="sugar"]');
    await expect(chart.locator('.nc-title')).toHaveText(/\S/);
    await expect(chart.locator('.nc-form')).toBeHidden();
    /* asked at the row's own place on the screen: Playwright takes everything inside a closed <details> for hidden in Safari's engine */
    const rows = chart.locator('.nc-row');
    await expect(rows).toHaveCount(5);
    for (const row of await rows.all()) {
      expect(await row.evaluate((e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), 'the row is printed').toBe(true);
    }
  });
});

test('a problem opened from a link is not drawn round with a ring', async ({ page }) => {
  await open(page, at('care:thyroid'));
  const problem = page.locator('#thyroid');
  await expect(problem).toBeInViewport();
  expect(await problem.evaluate((e) => { e.focus({ focusVisible: true } as FocusOptions); const s = getComputedStyle(e); return [s.outlineStyle, s.boxShadow]; })).toEqual(['none', 'none']);
});
