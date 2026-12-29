/* The check-ups page while online booking is off, in a browser that keeps nothing, without the tray: the choice still works and
   the header's own way to the clinic is left alone. */
import { beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { ON, putCheckups } from './checkup-page.ts';
import { $, $$, LAPTOP, shown, size } from './helpers.ts';
import { siteAt } from './site.ts';

beforeAll(async () => {
  await size(LAPTOP);
  putCheckups(await siteAt('/check-ups', { switches: { ...ON, booking: false } }), { tray: false });
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  await import('../../../src/components/checkups/checkups.ts');
});

test('choosing shows the sheet with that doctor’s number to call; the header’s button stays the call for either', async () => {
  const head = $<HTMLAnchorElement>('.sf-head-book').href;
  expect(head).toMatch(/\/visit#call$/);        // whose number is asked there: the header speaks for both doctors
  await userEvent.click($('#diabetes').closest('label')!);
  const open = $$('.cs-one').filter(shown);
  expect(open.map((a) => a.getAttribute('aria-labelledby'))).toEqual(['cs-diabetes']);
  expect($<HTMLAnchorElement>('.cs-book', open[0]).href).toMatch(/^tel:/);
  expect($<HTMLAnchorElement>('.sf-head-book').href).toBe(head);
});
