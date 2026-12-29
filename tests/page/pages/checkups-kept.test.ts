/* The check-ups page read on in another language: the choice made there is open here, once. */
import { beforeAll, expect, test } from 'vitest';
import { ON, putCheckups } from './checkup-page.ts';
import { $, $$, LAPTOP, shown, size, text } from './helpers.ts';
import { siteAt } from './site.ts';

beforeAll(async () => {
  await size(LAPTOP);
  putCheckups(await siteAt('/hi/check-ups', { switches: ON }));
  sessionStorage.setItem('site.checkup', 'women');
  await import('../../../src/components/checkups/checkups.ts');
});

test('the kept choice is open, its Book is everywhere, and it is not kept any longer', () => {
  const open = $$('.cs-one').filter(shown);
  expect(open.map((a) => a.getAttribute('aria-labelledby'))).toEqual(['cs-women']);
  expect(text($('.cs-name', open[0]))).toMatch(/[ऀ-ॿ]/);
  expect($<HTMLInputElement>('#women').checked).toBe(true);
  expect($<HTMLAnchorElement>('.sf-head-book').href).toMatch(/\/hi\/book\?doctor=gynaecologist&checkup=women/);
  expect(sessionStorage.getItem('site.checkup')).toBeNull();
});
