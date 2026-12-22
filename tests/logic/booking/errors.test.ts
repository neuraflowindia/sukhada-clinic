/* Every refusal leads somewhere: a screen, or a line that is written in all three languages. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { codeOf, meets, statusOf } from '../../../src/lib/booking/errors.ts';

const words = (lang: string): { errors: Record<string, string> } =>
  parse(readFileSync(new URL(`../../../src/content/pages/booking/${lang}.yaml`, import.meta.url), 'utf8')) as { errors: Record<string, string> };
const refusal = (code: string): Error => Object.assign(new Error(code), { code });

describe('what a visitor meets', () => {
  test('a time that went to someone else leads back to the times, not to a dead end', () => {
    expect(meets(refusal('time_unavailable'))).toEqual({ to: 'times', why: 'taken' });
  });
  test('“nothing was booked” is never said about a try whose outcome is not known', () => {
    for (const code of ['turnstile_required', 'turnstile_unavailable', 'rate_limited', 'please_wait']) expect(meets(refusal(code))).not.toMatchObject({ word: 'errors.other' });
  });
  test('a refusal this website has never heard of, or a fault of its own, still has a line', () => {
    for (const e of [refusal('something_new'), new TypeError('x'), {}]) expect(meets(e)).toEqual({ to: 'details', word: 'errors.other' });
  });
  test.each(['en', 'hi', 'hinglish'])('each line it can lead to is written in %s', (lang) => {
    const { errors } = words(lang);
    for (const code of ['invalid_details', 'guardian_required', 'rate_limited', 'code_wait', 'turnstile_required', 'unheard_of']) {
      const m = meets(refusal(code));
      expect(m.to).toBe('details');
      expect(errors[(m as { word: string }).word.replace('errors.', '')]).toBeTruthy();
    }
  });
});

test('a refusal’s code and number are read; a plain error has none', () => {
  expect([codeOf(Object.assign(refusal('code_wrong'), { status: 422 })), statusOf(Object.assign(refusal('code_wrong'), { status: 422 }))]).toEqual(['code_wrong', 422]);
  expect([codeOf(new Error('x')), statusOf(new Error('x'))]).toEqual(['', 0]);
});
