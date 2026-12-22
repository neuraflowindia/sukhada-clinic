/* The emergency page set to a fixed moment: it stays at that moment, whatever the clock of the phone says. */
import { expect, test, vi } from 'vitest';
import { putEmergency } from './emergency-page.ts';
import { $$, LAPTOP, size } from './helpers.ts';
import { siteAt } from './site.ts';

test('the page keeps the moment it was set to', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-12-22T23:00:00+05:30') });
  await size(LAPTOP);
  putEmergency(await siteAt('/hi/emergency', { now: '2026-12-22T10:00' }));
  await import('../../../src/components/emergency/client.ts');
  vi.advanceTimersByTime(3 * 3_600_000);
  expect($$('[data-em-open]:not([hidden])').map((el) => el.dataset.emOpen)).toEqual(['true', 'true']);
  vi.useRealTimers();
});
