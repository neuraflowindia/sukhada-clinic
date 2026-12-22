/* The problems on a doctor's page over a slow line: the window is turned wide before the sheet's script has come. */
import { expect, test, vi } from 'vitest';
import { start } from './care.ts';
import { $, $$, frames, LAPTOP, PHONE, size } from './helpers.ts';

const line = vi.hoisted(() => { let open = (): void => {}; const slow = new Promise<void>((r) => { open = r; }); return { slow, open: () => open() }; });
vi.mock('../../../src/components/home/organ-callout.ts', async (original) => { await line.slow; return original(); });

test('the rows are tabs, and are not said to open a sheet', async () => {
  await start(PHONE);
  await size(LAPTOP);
  await vi.waitFor(() => expect($('[data-dcare-list]').getAttribute('role')).toBe('tablist'));
  line.open();
  await import('../../../src/components/home/organ-callout.ts');
  await frames();
  expect($$('[data-problem]').filter((r) => r.hasAttribute('aria-haspopup') || r.getAttribute('role') !== 'tab')).toEqual([]);
});
