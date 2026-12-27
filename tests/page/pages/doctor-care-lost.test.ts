/* The problems on a doctor's page when the sheet's script does not come: the line breaks, or the site was renewed meanwhile. */
import { expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { start } from './care.ts';
import { $, $$, frames, PHONE } from './helpers.ts';

vi.mock('../../../src/components/home/organ-callout.ts', () => { throw new Error('the line broke'); });

test('a pressed row leads to the problem\'s own page, and nothing breaks', async () => {
  const lost: unknown[] = [];
  window.addEventListener('unhandledrejection', (e) => { lost.push(e.reason); });
  const root = await start(PHONE);
  const row = $$('[data-problem]', root)[1]!;
  const more = document.createElement('a');
  more.className = 'pc-more';
  more.href = '#its-own-page';
  $(`[data-panel="${row.dataset.problem}"]`, root).append(more);
  await userEvent.click(row);
  await vi.waitFor(() => expect(location.hash).toBe('#its-own-page'));
  await frames(3);
  expect(lost).toEqual([]);
  history.replaceState(null, '', location.pathname + location.search);
});
