/* The check-ups page while the check-ups are switched off: only the tray of tests and vaccines stands there, and its light works. */
import { beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { checkups, testsTray } from '../../../src/lib/checkups.ts';
import { $, LAPTOP, looked, put, size, tabHidden } from './helpers.ts';
import { siteAt } from './site.ts';

const failed = vi.fn();
beforeAll(async () => {
  await size(LAPTOP);
  window.addEventListener('error', failed);
  document.documentElement.dataset.motion = 'full';
  document.documentElement.dataset.tier = 'full';
  const site = await siteAt('/check-ups', { switches: { packages: false } });
  expect(checkups(site)).toEqual([]);
  put(`<div class="ct" data-ct aria-hidden="true">${testsTray(site).map((p) => `<span class="ct-place" data-thing="${p.thing}" style="--on1:1">${p.thing}</span>`).join('')}</div><a href="/hi/check-ups" hreflang="hi">हिंदी</a>`);
  window.addEventListener('click', (e) => e.preventDefault());
  await import('../../../src/components/checkups/checkups.ts');
});

test('the tray lives, and nothing else is asked of the page', async () => {
  await looked();
  expect($('[data-ct]').classList.contains('is-live')).toBe(true);
  tabHidden(true);
  expect($('[data-ct]').classList.contains('is-live')).toBe(false);
  await userEvent.click($('a'));
  expect(sessionStorage.getItem('site.checkup')).toBeNull();
  expect(failed).not.toHaveBeenCalled();
});
