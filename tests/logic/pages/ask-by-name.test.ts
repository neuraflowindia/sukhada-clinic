/* Whom a button reaches: at the end of Questions and at the top of Visit us each doctor is named, with the ways that are on. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { SiteState } from '../../../src/lib/site-state.ts';
import { inLang, off, siteAt } from '../helpers.ts';
import { links, markup, start, state, words } from './site.ts';

let stop: () => Promise<void>, site: SiteState;
beforeAll(async () => { stop = await start(); site = await siteAt('/'); }, 120_000);
afterAll(() => stop());

/** names hold together with a space that does not break; the drawn words have plain ones */
const plain = (text: string): string => text.replace(/\u00a0/g, ' ');
/** the part of a drawn page from `from` to `to` */
async function part(path: string, from: string, to: string, switches: Record<string, boolean> = {}): Promise<string> {
  const html = markup((await state({ switches })(path)).html), a = html.indexOf(from), b = html.indexOf(to, a);
  expect(a, `${path}: ${from}`).toBeGreaterThan(-1);
  expect(b, `${path}: ${to}`).toBeGreaterThan(a);
  return html.slice(a, b);
}
const closing = (switches = {}, path = '/questions'): Promise<string> => part(path, 'aria-labelledby="qu-title"', '</section>', switches);
const head = (switches = {}, path = '/visit'): Promise<string> => part(path, 'aria-labelledby="vh-title"', '</section>', switches);
const tel = (role: string): string => `tel:${site.practice.doctors.find((d) => d.role === role)!.phone.tel}`;
const chat = (role: string): string => `https://wa.me/${site.practice.doctors.find((d) => d.role === role)!.whatsapp.number}?`;
const reached = (html: string): string[] => links(html).filter((x) => /^tel:|wa\.me\/91|#call|#whatsapp/.test(x)).map((x) => x.replace(/text=.*/, ''));

describe('the end of Questions', () => {
  test.each(['en', 'hinglish', 'hi'] as const)('%s: both doctors by name and speciality, each with WhatsApp and a call of their own', async (lang) => {
    const here = await siteAt(inLang('/questions', lang)), html = await closing({}, inLang('/questions', lang)), said = words(html);
    for (const d of here.practice.doctors) {
      expect(said).toContain(plain(d.name.full[lang]));
      expect(said).toContain(plain(here.t(`doctor.specialty.${d.role}`)));
    }
    expect(reached(html)).toEqual([chat('physician'), tel('physician'), chat('gynaecologist'), tel('gynaecologist')]);
  });
  test('a way that is off goes; the other stays with both doctors', async () => {
    expect(reached(await closing(off('call')))).toEqual([chat('physician'), chat('gynaecologist')]);
    expect(reached(await closing(off('whatsapp')))).toEqual([tel('physician'), tel('gynaecologist')]);
  });
  test('one doctor shown: one card', async () => {
    expect(reached(await closing(off('show.physician')))).toEqual([chat('gynaecologist'), tel('gynaecologist')]);
  });
  test('with both ways off the card still leads on: to booking', async () => {
    const html = await closing(off('call', 'whatsapp'));
    expect(reached(html)).toEqual([]);
    expect(links(html)).toEqual([expect.stringMatching(/^\/book\b/)]);
  });
});

describe('the top of Visit us', () => {
  test('a call says whom, and the way to the driver’s card is there', async () => {
    const html = await head(), said = words(html);
    expect(reached(html)).toEqual([tel('physician'), tel('gynaecologist')]);
    for (const d of site.practice.doctors) expect(said).toContain(plain(site.t('actions.callTo', { doctor: d.name.short.en })));
    expect(links(html)).toContain('#driver');
  });
  test('no call where calls are off', async () => {
    expect(reached(await head(off('call')))).toEqual([]);
  });
});
