/* What search engines and link previews are told: true, valid, and nothing of what is switched off or not for everybody. */
import { describe, expect, test } from 'vitest';
import { articlesOf, publishedAt } from '../../src/lib/articles.ts';
import { LANG_META } from '../../src/lib/i18n.ts';
import { seoHead } from '../../src/lib/seo.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { LANGS, off, siteAt, siteWith } from './helpers.ts';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const head = (site: SiteState, more: Partial<Parameters<typeof seoHead>[1]> = {}) => seoHead(site, { title: 'T', description: 'D', ...more });
/** where the site stands, as the practice wrote it (switches.yaml `siteUrl`), without a stroke at its end */
const address = async () => { const url = (await siteAt('/')).settings.siteUrl; expect(url).toMatch(/^https:\/\/[\w.-]+\/?$/); return url.replace(/\/$/, ''); };
// what the page writes into its <script>, read back
const read = (site: SiteState) => JSON.parse(JSON.stringify(head(site).jsonLd));

describe('the clinic, as structured data', () => {
  test.each(LANGS)('%s: whole, with both doctors, and no gap', async (lang) => {
    const site = await siteAt(lang === 'en' ? '/' : `/${lang}`), d = read(site), text = JSON.stringify(d);
    expect(d).toMatchObject({ '@context': 'https://schema.org', '@type': 'MedicalClinic', telephone: site.practice.doctors.map((x) => x.phone.international), email: site.practice.doctors.map((x) => x.email) });
    /* the clinic has no number of its own; each doctor's stands with that doctor */
    expect(d.employee.map((e: { telephone: string; email: string }) => [e.telephone, e.email])).toEqual(site.practice.doctors.map((x) => [x.phone.international, x.email]));
    expect(d.employee.map((e: { '@type': string }) => e['@type'])).toEqual(['Physician', 'Physician']);
    expect(text).not.toMatch(/null|undefined|NaN|\{[a-z]|\*|\u2060|""/);
    expect(d.employee.map((e: { name: string }) => e.name).join()).not.toMatch(/\u00a0/);
    for (const url of text.match(/"https:\/\/[^"]+"/g)!) expect(() => new URL(JSON.parse(url))).not.toThrow();
  });
  test('claims no rating and no review, not even while the clinic shows them', async () => {
    for (const site of [await siteAt('/'), await siteWith({ reviews: true, 'reviews.quotes': true })]) expect(JSON.stringify(read(site))).not.toMatch(/rating|review/i);
  });
  test('the hours are each doctor’s own sittings', async () => {
    const site = await siteAt('/'), d = read(site);
    for (const [i, doctor] of site.practice.doctors.entries())
      expect(d.employee[i].openingHoursSpecification.map((h: { opens: string; closes: string; dayOfWeek: string[] }) => [h.dayOfWeek.map((x) => DAYS.indexOf(x.split('/').pop()!)), h.opens, h.closes])).toEqual(doctor.sessions.map((s) => [s.days, s.from, s.to]));
    expect(d.openingHoursSpecification).toHaveLength(site.practice.doctors.flatMap((x) => x.sessions).length);
  });
  test('a hidden doctor, a phone or an email that is off is in none of it', async () => {
    const site = await siteWith(off('show.gynaecologist', 'call', 'email')), d = read(site), text = JSON.stringify(d);
    expect(text).not.toMatch(/Parul|ynaec|Obstetric/);
    for (const x of site.practice.doctors) for (const way of [x.phone.international, x.email]) expect(text).not.toContain(way);
    const hers = JSON.stringify(read(await siteWith(off('show.physician')))), [his, her] = site.practice.doctors;
    expect(hers).toContain(her!.phone.international);
    expect(hers).not.toContain(his!.phone.international);
    expect([d.telephone, d.email, d.employee.length, d.medicalSpecialty]).toEqual([undefined, undefined, 1, ['https://schema.org/PrimaryCare']]);
  });
});

describe('addresses', () => {
  test('a page’s own address, and the same page in every language; English also for everybody else', async () => {
    const h = head(await siteAt('/hi/visit')), base = await address();
    expect(h.canonical).toBe(`${base}/hi/visit`);
    expect(h.alternates.map((a) => a.href)).toEqual([`${base}/visit`, `${base}/hinglish/visit`, `${base}/hi/visit`, `${base}/visit`]);
    expect(h.alternates.map((a) => a.hreflang)).toEqual([LANG_META.en.htmlLang, 'hi-Latn', 'hi', 'x-default']);
  });
  test('a language that is off is offered to nobody', async () => {
    const h = head(await siteAt('/visit', { switches: off('lang.hindi') }));
    expect(h.alternates.map((a) => a.href).join()).not.toContain('/hi/');
    expect(JSON.stringify(h.og.alternateLocales)).not.toMatch(/undefined/);
    expect(h.alternates).toHaveLength(3);
  });
  test('the preview’s picture: the page’s own, else the clinic’s in this language', async () => {
    const site = await siteAt('/hi'), base = await address();
    expect(head(site).og).toMatchObject({ image: `${base}/og/home-hi.png`, type: 'website', url: `${base}/hi` });
    expect(head(site, { imageSlug: 'visit' }).og.image).toMatch(/\/og\/visit-hi\.png$/);
    expect(head(site, { image: '/img/a.jpg' }).og.image).toBe(`${base}/img/a.jpg`);
    expect(head(site).og.alternateLocales).not.toContain(head(site).og.locale);
  });
});

describe('an article', () => {
  test.each(LANGS)('%s: who wrote it and when, beside the clinic; no doctor’s check is claimed', async (lang) => {
    const site = await siteAt(`${lang === 'en' ? '' : `/${lang}`}/health-library/iron-and-tiredness`);
    const a = articlesOf(site).find((x) => x.slug === 'iron-and-tiredness')!;
    const h = head(site, { image: '/img/iron.jpg', article: { author: a.author, published: publishedAt(a), headline: 'Iron' } });
    const [clinic, article] = (h.jsonLd as { '@graph': [Record<string, unknown>, Record<string, Record<string, unknown>>] })['@graph'];
    expect(h.jsonLd['@context']).toBe('https://schema.org');
    expect(clinic).not.toHaveProperty('@context');
    expect(article).toMatchObject({ '@type': 'Article', headline: 'Iron', datePublished: `${a.written}T09:00:00+05:30`, image: [`${await address()}/img/iron.jpg`], publisher: { '@id': clinic['@id'] } });
    expect(article.author!.name).not.toMatch(/Dr|डॉ|\u00a0/);
    expect(String(article.author!.url)).toMatch(/\/doctors\/gynaecologist$/);
    expect(JSON.stringify(article)).not.toMatch(/review|undefined|null/i);
    expect([h.og.type, new Date(String(article.datePublished)).toISOString()]).toEqual(['article', `${a.written}T03:30:00.000Z`]);
  });
  test('without a picture it names none', async () => {
    const site = await siteAt('/health-library/iron-and-tiredness');
    expect(JSON.stringify(head(site, { article: { author: 'gynaecologist', published: 'x', headline: 'I' } }).jsonLd)).not.toContain('"image":[');
  });
});
