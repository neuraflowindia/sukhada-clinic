/* seo.ts — the page's head data from practice.yaml: schema.org JSON-LD (a MedicalClinic with its two Physicians),
   Open Graph fields, the canonical address and the language alternates. Base.astro renders what `seoHead()` returns.
   Follows the switches: a hidden doctor is left out; the phone and email only while `call` / `email` are on.
   Colleges, memberships and the council go out under their English names in every language.
   No aggregate rating is marked up: the rating belongs to Google's own listing. */

import { LANG_META } from './i18n.ts';
import type { Doctor, Lang, Role } from './types.ts';
import type { SiteState } from './site-state.ts';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function hours(doctors: Doctor[]) {
  return doctors.flatMap((d) =>
    d.sessions.map((s) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: s.days.map((n) => `https://schema.org/${DAY_NAMES[n]}`),
      opens: s.from,
      closes: s.to,
    })),
  );
}

const SPECIALTY: Record<Role, string[]> = {
  physician: ['https://schema.org/PrimaryCare'],
  gynaecologist: ['https://schema.org/Gynecologic', 'https://schema.org/Obstetric'],
};

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', hi: 'Hindi' };
const PAY_NAMES = { upi: 'UPI', cash: 'cash', card: 'card' } as const;

function absolute(site: SiteState, path: string): string {
  return `${site.settings.siteUrl.replace(/\/$/, '')}${path}`;
}

/** schema.org JSON-LD for every page (the clinic and its doctors). */
export function buildJsonLd(site: SiteState): Record<string, unknown> {
  const { clinic } = site.practice;
  const lang = site.lang;
  const doctors = site.practice.doctors.filter((d) => site.switches[`show.${d.role}`]);
  const clinicId = absolute(site, '/#clinic');
  const physicians = doctors.map((d) => ({
    '@type': 'Physician',
    '@id': absolute(site, `/doctors/${d.role}#doctor`),
    name: d.name.full[lang].replace(/ /g, ' '),
    url: absolute(site, site.routes.path(`doctor:${d.role}`, lang)),
    medicalSpecialty: SPECIALTY[d.role],
    ...(site.switches.call && { telephone: d.phone.international }),
    ...(site.switches.email && { email: d.email }),
    ...(d.languages.length > 0 && { knowsLanguage: d.languages.map((l) => LANGUAGE_NAMES[l]) }),
    alumniOf: [...new Set(d.degrees.flatMap((g) => (g.college ? [g.college.en] : [])))].map((name) => ({ '@type': 'CollegeOrUniversity', name })),
    hasCredential: d.degrees.map((g) => ({ '@type': 'EducationalOccupationalCredential', credentialCategory: g.id === 'dgo' ? 'diploma' : 'degree', name: g.degree })),
    ...(d.memberships.length > 0 && { memberOf: d.memberships.map((m) => ({ '@type': 'Organization', name: m.en })) }),
    identifier: { '@type': 'PropertyValue', propertyID: d.councilFull.en, value: d.registration },
    openingHoursSpecification: hours([d]),
    worksFor: { '@id': clinicId },
  }));
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    '@id': clinicId,
    name: clinic.name[lang],
    url: absolute(site, site.routes.path('home', lang)),
    image: absolute(site, `/og/home-${lang}.png`),
    address: {
      '@type': 'PostalAddress',
      streetAddress: clinic.address.line1[lang],
      addressLocality: clinic.address.city[lang],
      addressRegion: clinic.address.state[lang],
      postalCode: clinic.address.postcode,
      addressCountry: clinic.address.country,
    },
    geo: { '@type': 'GeoCoordinates', latitude: clinic.pin.lat, longitude: clinic.pin.lng },
    hasMap: clinic.google.url,
    medicalSpecialty: [...new Set(doctors.flatMap((d) => SPECIALTY[d.role]))],
    openingHoursSpecification: hours(doctors),
    paymentAccepted: clinic.paymentModes.map((m) => PAY_NAMES[m]).join(', '),
    currenciesAccepted: 'INR',
    employee: physicians,
  };
  /* the clinic answers on its doctors' own numbers and addresses */
  if (site.switches.call) data.telephone = doctors.map((d) => d.phone.international);
  if (site.switches.email) data.email = doctors.map((d) => d.email);
  return data;
}

/** An article of the health library: who wrote it, when it was published, its picture (a path of this site). */
export interface ArticleSeo {
  author: Role;
  /** with the time and India's offset: 2026-12-22T09:00:00+05:30 */
  published: string;
}

/** The clinic and one article of its library, in one graph. */
function articleGraph(site: SiteState, opts: { title: string; description: string; image?: string; article: ArticleSeo }): Record<string, unknown> {
  const { '@context': context, ...clinic } = buildJsonLd(site);
  const lang = site.lang;
  const d = site.practice.doctors.find((x) => x.role === opts.article.author)!;
  const url = absolute(site, site.currentPath);
  const article = {
    '@type': 'Article',
    '@id': `${url}#article`,
    headline: opts.title,
    description: opts.description,
    ...(opts.image && { image: [absolute(site, opts.image)] }),
    datePublished: opts.article.published,
    dateModified: opts.article.published,
    inLanguage: LANG_META[lang].htmlLang,
    mainEntityOfPage: { '@type': 'MedicalWebPage', '@id': url },
    publisher: { '@id': clinic['@id'] },
    author: {
      '@type': 'Person',
      name: d.name.full[lang].replace(/\u00A0/g, ' ').replace(/^(Dr\.?|डॉ\.?)\s*/, ''),
      honorificPrefix: 'Dr.',
      jobTitle: site.t(`home:doctors.role.${d.role}`),
      url: absolute(site, site.routes.path(`doctor:${d.role}`, lang)),
    },
  };
  return { '@context': context, '@graph': [clinic, article] };
}

export interface OpenGraph {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  locale: string;
  alternateLocales: string[];
  siteName: string;
  type: 'website' | 'article';
}

/** What a page tells seoHead: `imageSlug` names its preview picture among public/og/, `image` is the path of any other one. */
interface SeoOptions {
  title: string;
  description: string;
  imageSlug?: string;
  image?: string;
  /** an article of the health library: its own node beside the clinic's. `headline` is its title as the page prints it */
  article?: ArticleSeo & { headline: string };
}

/** Open Graph fields (the link preview on WhatsApp and elsewhere). The picture defaults to /og/<page>-<lang>.png. */
export function buildOpenGraph(site: SiteState, opts: SeoOptions): OpenGraph {
  const lang = site.lang;
  const others = site.routes.languagesOn().filter((l) => l !== lang);
  return {
    title: opts.title,
    description: opts.description,
    url: absolute(site, site.currentPath),
    image: absolute(site, opts.image ?? `/og/${opts.imageSlug ?? 'home'}-${lang}.png`),
    imageAlt: site.practice.clinic.name[lang],
    locale: LANG_META[lang].ogLocale,
    alternateLocales: [...new Set(others.map((l) => LANG_META[l].ogLocale).filter((l) => l !== LANG_META[lang].ogLocale))],
    siteName: site.practice.clinic.name[lang],
    type: opts.article ? 'article' : 'website',
  };
}

export interface SeoHead {
  title: string;
  description: string;
  canonical: string;
  /** hreflang alternates, including x-default (English) */
  alternates: Array<{ hreflang: string; href: string }>;
  og: OpenGraph;
  jsonLd: Record<string, unknown>;
}

/** Everything Base.astro needs in <head> for one page. */
export function seoHead(site: SiteState, opts: SeoOptions): SeoHead {
  const alts = site.routes.alternates(site.englishPath);
  const alternates = (Object.entries(alts) as Array<[Lang, string]>).map(([l, href]) => ({ hreflang: LANG_META[l].htmlLang, href: absolute(site, href) }));
  alternates.push({ hreflang: 'x-default', href: absolute(site, site.englishPath) });
  return {
    title: opts.title,
    description: opts.description,
    canonical: absolute(site, site.currentPath),
    alternates,
    og: buildOpenGraph(site, opts),
    jsonLd: opts.article ? articleGraph(site, { title: opts.article.headline, description: opts.description, image: opts.image, article: opts.article }) : buildJsonLd(site),
  };
}
