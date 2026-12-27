/* A person making a booking: what she taps and types, counted. */
import type { Locator, Page } from '@playwright/test';
import { word, type Lang } from '../site.ts';
import { expect, press } from '../visitor.ts';

export class Booker {
  taps = 0;
  fields = 0;
  constructor(readonly page: Page, readonly lang: Lang = 'en') {}

  say(key: string, values: Record<string, string | number> = {}): string { return word(`booking:${key}`, this.lang, values); }
  async tap(target: Locator): Promise<void> { this.taps += 1; await press(target); }
  async type(id: string, value: string): Promise<void> { this.fields += 1; await this.page.locator(`#bk-${id}`).fill(value); }
  /** The note's field stands behind "Add a note for Dr. …" until she wants it. */
  async note(value: string): Promise<void> { await this.tap(this.page.locator('.bk-add')); await this.type('note', value); }

  /** "Which doctor?": the button with this doctor's next free time, and "Other times" beside it. */
  first(role: string): Locator { return this.page.locator(`.bk-doc[aria-labelledby="bk-doc-${role}"] .bk-first`); }
  others(role: string): Locator { return this.page.locator(`.bk-doc[aria-labelledby="bk-doc-${role}"] .va-btn--quiet`); }
  get times(): Locator { return this.page.locator('.bk-time[data-at]'); }
  get notice(): Locator { return this.page.locator('.bk-notice'); }
  get slip(): Locator { return this.page.locator('.sl.is-booked'); }
  at(time: string): Locator { return this.page.locator(`.bk-time[data-at="${time}"]`); }

  /** The n-th day that has free times, counted from 0; answers with its first free time. */
  async day(n: number): Promise<string> {
    await expect(this.times.first()).toBeVisible();
    await this.tap(this.page.locator('.bk-day.is-free').nth(n));
    await expect(this.page.locator('.bk-day.is-free').nth(n)).toHaveAttribute('aria-pressed', 'true');
    return (await this.times.first().getAttribute('data-at'))!;
  }
  async time(at?: string): Promise<string> {
    const time = at ? this.at(at) : this.times.first();
    await expect(time).toBeVisible();
    const chosen = (await time.getAttribute('data-at'))!;
    await this.tap(time);
    await expect(this.page.locator('.bk-form')).toBeVisible();
    return chosen;
  }
  async details(name: string, age: number, mobile: string): Promise<void> {
    await this.type('name', name);
    await this.type('age', String(age));
    await this.type('mobile', mobile);
  }
  async confirm(): Promise<void> { await this.tap(this.page.locator('.bk-main')); }
  /** The slip is there; its number, digits only. */
  async booked(): Promise<string> {
    await expect(this.page.locator('.bk-booked')).toBeVisible({ timeout: 20_000 });
    await expect(this.slip.locator('.sl-stub-n')).toHaveText(/\d/);
    return (await this.slip.locator('.sl-stub-n').innerText()).replace(/\D/g, '');
  }
}
/** The same moment, however it is written. */
export const moment = (iso: string): number => Date.parse(iso);
