/* The vaccines of the check-ups page: three buttons, each shows only what is due at that age; the full list is folded away. */
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { vaccines } from '../../../src/lib/checkups.ts';
import { putVaccines } from './checkup-page.ts';
import { $, $$, clean, LAPTOP, PHONE, shown, size, text } from './helpers.ts';
import { siteAt } from './site.ts';

beforeEach(async () => { await size(LAPTOP); });
afterEach(clean);
const due = (): string[][] => $$('.vx-due').filter(shown).map((el) => $$('li b', el).map(text));

test.each(['/check-ups', '/hinglish/check-ups', '/hi/check-ups'])('%s: a button shows its own list only, and each vaccine once', async (path) => {
  const site = await siteAt(path), { due: ages, rows } = vaccines(site);
  putVaccines(site);
  expect($$('.vx-key').map(text)).toEqual(ages.map((a) => a.name));
  for (const [i, age] of ages.entries()) {
    await userEvent.click($$('.vx-key')[i]!);
    expect(due()).toEqual([age.rows.map((v) => v.name)]);
    expect(new Set(age.rows.map((v) => v.id)).size).toBe(age.rows.length);
    expect(age.rows.every((v) => v.line.length > 3)).toBe(true);
  }
  expect(shown($('.vx-all table'))).toBe(false);
  await userEvent.click($('.vx-all summary'));
  expect($$('.vx-all tr').filter(shown)).toHaveLength(rows.length);
});

test('who is pregnant is shown flu, tetanus with diphtheria, and whooping cough only, and shingles stands from 50', async () => {
  const { due: ages } = vaccines(await siteAt('/check-ups')), ids = (age: string): string[] => ages.find((a) => a.id === age)!.rows.map((v) => v.id);
  expect(ids('pregnant').sort()).toEqual(['flu', 'td', 'tdap']);
  expect(ids('older')).toContain('shingles');
  expect(ids('adult')).not.toContain('shingles');
  expect(ages.flatMap((a) => a.rows.map((v) => v.id))).not.toContain('hepatitisA');      // only by illness or journey: in the full list
});

test('by the keyboard, and on a phone the three buttons stand side by side, wide enough for a finger', async () => {
  await size(PHONE);
  putVaccines(await siteAt('/hi/check-ups'));
  const keys = $$('.vx-key').map((k) => k.getBoundingClientRect());
  expect(new Set(keys.map((k) => Math.round(k.top))).size).toBe(1);
  expect(Math.min(...keys.map((k) => k.height))).toBeGreaterThanOrEqual(44);
  $('[data-vx-pick="1"]').focus();
  await userEvent.keyboard('{ArrowRight}');
  expect($<HTMLInputElement>('[data-vx-pick="2"]').checked).toBe(true);
  expect(due()).toHaveLength(1);
});
