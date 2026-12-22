/* The emergency page while the clinic takes no calls: the hospital is the only way named, at every hour, and the numbers and
   the bar work as ever. */
import { expect, test, vi } from 'vitest';
import { putEmergency } from './emergency-page.ts';
import { $, $$, PHONE, shown, size } from './helpers.ts';
import { siteAt } from './site.ts';

test('nobody is sent to a clinic that does not answer', async () => {
  await size(PHONE);
  putEmergency(await siteAt('/emergency', { now: '2026-12-22T10:00', switches: { call: false } }));
  await import('../../../src/components/emergency/client.ts');
  expect($$('.em-to-map').filter(shown)).toHaveLength(1);
  expect($$('.em-to-clinic')).toEqual([]);
  window.scrollTo({ top: 1500, behavior: 'instant' });
  await vi.waitFor(() => expect(shown($('.em-bar'))).toBe(true));
  const ways = $$<HTMLAnchorElement>('.em-bar a').map((a) => a.getAttribute('href')!);
  expect(ways.slice(0, 2)).toEqual(['tel:112', 'tel:108']);
  expect(ways[2]).toMatch(/^https:/);
});
