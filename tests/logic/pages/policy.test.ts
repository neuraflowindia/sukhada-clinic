/* The three policy pages: their contents in reading order, what the switches leave out, their links and numbers, in three languages. */
import { describe, expect, test } from 'vitest';
import { line, policyParts, POLICY_PAGES, postAddress, type Block, type Line } from '../../../src/components/policy/policy.ts';
import { siteAt, type SiteState } from './site-words.ts';

const off = (...keys: string[]) => ({ switches: Object.fromEntries(keys.map((k) => [k, false])) });
const linesOf = (b: Block): Line[] => (b.kind === 'text' ? [b.line] : b.kind === 'list' ? b.lines : b.kind === 'tiles' ? b.tiles.map((t) => t.line)
  : b.kind === 'times' ? b.moments.flatMap((m) => m.lines) : b.kind === 'folds' ? b.folds.flatMap((f) => f.blocks.flatMap(linesOf)) : []);
const all = (site: SiteState, page: (typeof POLICY_PAGES)[number]): Line[] => policyParts(site, page).flatMap((p) => p.blocks.flatMap(linesOf));
const said = (l: Line): string => l.pieces.map((p) => p.text).join('');
const PATH = { privacy: '/privacy', terms: '/terms', cancellations: '/cancellations' };

describe.each(POLICY_PAGES)('%s', (page) => {
  test.each(['', '/hinglish', '/hi'])('"%s": every part has a name, a place of its own and something to say', async (lang) => {
    const site = await siteAt(lang + PATH[page]), parts = policyParts(site, page), ids = parts.map((p) => p.id);
    expect(ids[0]).toBe('short');
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of parts) { expect(p.title, p.id).toBeTruthy(); expect(p.blocks.length, p.id).toBeGreaterThan(0); }
    for (const l of all(site, page)) expect(said(l)).not.toMatch(/[{}*]|undefined/);
  });

  test('the contents are the same in all three languages', async () => {
    const of = async (lang: string) => policyParts(await siteAt(lang + PATH[page]), page).map((p) => [p.id, p.blocks.map((b) => b.kind)]);
    expect(await of('/hi')).toEqual(await of(''));
    expect(await of('/hinglish')).toEqual(await of(''));
  });

  test('a line that leads somewhere leads to a part of this page or to another policy page', async () => {
    const site = await siteAt(PATH[page]), parts = policyParts(site, page), pages = POLICY_PAGES.map((p) => site.routes.path(p, 'en'));
    const ids = [...parts.map((p) => p.id), ...parts.flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'folds' ? b.folds.map((f) => f.id) : [])))].map((id) => `#${id}`);
    for (const l of all(site, page)) if (l.to) { expect([...ids, ...pages]).toContain(l.to.href); expect(l.to.label).toBeTruthy(); }
  });
});

const moments = async (lang = '', ...keys: string[]) => policyParts(await siteAt(`${lang}/privacy`, off(...keys)), 'privacy').flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'times' ? b.moments : [])));

describe('what the clinic keeps, and until when', () => {
  test('the day of booking, 12 months, 3 years, the tax law’s time; without booking nothing of a booking is said', async () => {
    expect((await moments()).map((m) => m.id)).toEqual(['book', 'year', 'care', 'tax']);
    expect((await moments('', 'booking')).map((m) => m.id)).toEqual(['write', 'message', 'care']);
    const without = JSON.stringify(policyParts(await siteAt('/privacy', off('booking')), 'privacy'));
    for (const word of [/booking number/i, /calendar/i, /tax/i, /Neon|Resend|Cloudflare/, /cookie, only/]) expect(without).not.toMatch(word);
  });
  test('a line follows its own switch', async () => {
    const book = async (...keys: string[]) => (await moments('', ...keys))[0]!.lines.map(said).join(' ');
    expect(await book()).toMatch(/note to the doctor/);
    expect(await book('booking.note')).not.toMatch(/note to the doctor/);
    expect(await book('booking.forOther')).not.toMatch(/Who booked/);
    expect(await book()).toMatch(/call link/);
    expect(await book('video')).not.toMatch(/call link/);
  });
  /* the card, the time line and the closed part say the same: the booking goes after 12 months, the notes stay 3 years, and nothing
     is kept "until" somebody thinks of it */
  test.each([['', /12 months/, /3 years/], ['/hinglish', /12 mahine/, /3 saal/], ['/hi', /12 महीने/, /3 साल/]])('"%s": the card and the time line agree', async (lang, year, care) => {
    const site = await siteAt(`${lang}/privacy`), parts = policyParts(site, 'privacy'), card = parts[0]!.blocks.flatMap(linesOf).map(said).join(' ');
    const at = Object.fromEntries((await moments(lang)).map((m) => [m.id, m.when]));
    for (const [words, id] of [[year, 'year'], [care, 'care']] as const) { expect(card).toMatch(words); expect(at[id]).toMatch(words); }
  });
});

describe('what is paid and what comes back', () => {
  const table = async (set: Record<string, boolean> = {}, lang = '') => {
    const site = await siteAt(`${lang}/cancellations`, { switches: set });
    const b = policyParts(site, 'cancellations')[0]!.blocks.find((x) => x.kind === 'outcomes');
    return b?.kind === 'outcomes' ? b : undefined;
  };
  const answers = async (set?: Record<string, boolean>) => Object.fromEntries((await table(set))!.rows.map((r) => [r.id, r.cells.map((c) => c.is).join(' ')]));

  test('paid at the clinic: nothing to pay for a visit there; a video visit cancelled comes back, missed the fee is kept, and both are said first', async () => {
    expect(await answers()).toEqual({ clinic: 'free', video: 'back kept back', mistake: 'extra' });
    const kept = (await table())!.rows.find((r) => r.id === 'video')!.cells[1]!;
    expect(kept.text).toBe('Fee not returned');
    expect(kept.also).toMatch(/within 7 days for one new time, free/);
  });
  test('each row follows its switches', async () => {
    expect(await answers({ video: false })).toEqual({ clinic: 'free', mistake: 'extra' });
    expect(await answers({ payment: true })).toEqual({ clinicOnline: 'back kept back', clinicLater: 'free', video: 'back kept back', mistake: 'extra' });
    expect(await answers({ payment: true, 'payment.atClinic': false })).not.toHaveProperty('clinicLater');
  });
  test('each doctor’s fee stands beside the visit, from practice.yaml, while fees are shown', async () => {
    const site = await siteAt('/cancellations'), fees = async (set?: Record<string, boolean>) => Object.fromEntries((await table(set))!.rows.map((r) => [r.id, r.fees.map((f) => f.fee)]));
    expect(await fees()).toEqual({ clinic: site.practice.doctors.map((d) => `₹${d.fee}`), video: site.practice.doctors.map((d) => `₹${d.videoFee}`), mistake: [] });
    expect((await fees({ fees: false })).clinic).toEqual([]);
    expect((await fees({ 'video.gynaecologist': false })).video).toHaveLength(1);
  });
  test.each(['', '/hinglish', '/hi'])('"%s": every answer is a few words, and names its case where there are three', async (lang) => {
    for (const r of (await table({ payment: true }, lang))!.rows) for (const a of r.cells) { expect(a.text.split(' ').length, a.text).toBeLessThanOrEqual(4); if (r.cells.length > 1) expect(a.case).toBeTruthy(); }
  });
  /* one length of time for money to come back, here and in Questions, and one for telling us of a missed call */
  test.each([['', '7 working days'], ['/hinglish', '7 working days'], ['/hi', '7 कामकाजी दिनों']])('"%s": money comes back within the same 7 working days everywhere', async (lang, words) => {
    for (const payment of [false, true]) {
      const site = await siteAt(`${lang}/cancellations`, { switches: { payment } }), text = all(site, 'cancellations').map(said).join(' ');
      expect(text).toContain(words);
      expect(text).not.toMatch(/\b5 (to|se) 7|5 से 7/);
    }
    expect((await siteAt(`${lang}/questions`)).t('questions:change-cancel.parts.money')).toContain(words);
  });
  test('the UPI details come from a number that is on the page', async () => {
    const pay = async (...keys: string[]) => all(await siteAt('/cancellations', off(...keys)), 'cancellations').map(said).find((t) => t.includes('UPI')) ?? '';
    const { clinic } = (await siteAt('/')).practice;
    expect(await pay()).toContain(clinic.whatsapp.display);
    expect(await pay('whatsapp')).toContain(clinic.phone.display);
    expect(await pay('video')).toBe('');
  });
});

describe('who can see it, and the closed parts', () => {
  test.each(['', '/hinglish', '/hi'])('"%s": people first, companies only in the closed part', async (lang) => {
    const parts = policyParts(await siteAt(`${lang}/privacy`), 'privacy'), see = parts.find((p) => p.id === 'see')!;
    expect(see.blocks[0]!.kind === 'people' && see.blocks[0]!.people.map((p) => p.id)).toEqual(['doctor', 'staff', 'lab', 'family']);
    expect(JSON.stringify(parts.filter((p) => p.id !== 'more').map((p) => p.blocks))).not.toMatch(/Vercel|Neon|Resend|Cloudflare/);
    const folds = parts.find((p) => p.id === 'more')!.blocks.flatMap((b) => (b.kind === 'folds' ? b.folds : []));
    expect(folds.map((f) => f.id)).toEqual(['where', 'device', 'google']);
    for (const f of folds) { expect(f.say.length, f.say).toBeLessThan(80); expect(f.title).toBeTruthy(); }
    for (const firm of ['Vercel', 'Cloudflare', 'Google', 'Resend', 'Neon']) expect(JSON.stringify(folds[0]!.blocks)).toContain(firm);
  });
  test('what Google’s own review asks for: what is read, why, never sold, never for advertising, Limited Use', async () => {
    const google = policyParts(await siteAt('/privacy'), 'privacy').flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'folds' ? b.folds : []))).find((f) => f.id === 'google')!;
    const text = google.blocks.flatMap(linesOf).map(said).join(' ');
    for (const words of [/reads only the email address/, /add, move and remove your visit/, /never sell/, /never use it for advertising/, /Limited Use/]) expect(text).toMatch(words);
  });
});

test('privacy says each thing once', async () => {
  const text = all(await siteAt('/privacy'), 'privacy').map(said).join(' ');
  for (const once of [/make a locked copy/g, /last copy/g, /Google’s? calendar|doctors’ calendar/g, /Limited Use/g, /runs our booking system/g, /never your name/g]) expect(text.match(once), String(once)).toHaveLength(1);
});

test('emergency numbers are calls, links to other sites carry their address, and the words stay whole', async () => {
  const lines = (await Promise.all(POLICY_PAGES.map(async (p) => all(await siteAt(PATH[p]), p)))).flat(), pieces = lines.flatMap((l) => l.pieces);
  const sos = pieces.filter((p) => p.kind === 'sos'), out = pieces.filter((p) => p.kind === 'out');
  expect(sos.length).toBeGreaterThan(0);
  for (const p of sos) expect(p.href).toBe(`tel:${p.text}`);
  for (const p of out) expect(p.href).toMatch(/^https:\/\//);
  expect(pieces.some((p) => p.kind === 'strong')).toBe(true);
});

describe('a mistake in the words stops the build', () => {
  const broken = async (layout: unknown): Promise<SiteState> => { const site = await siteAt('/privacy'); return { ...site, bundles: { ...site.bundles, privacy: { ...site.bundles.privacy, en: { ...(site.bundles.privacy!.en as object), layout } } } } as SiteState; };
  test('no layout', async () => { const site = await broken(undefined); expect(() => policyParts(site, 'privacy')).toThrow(/no layout/); });
  test('a link on words the sentence does not hold', async () => { const site = await siteAt('/privacy'); expect(() => line(site, 'privacy', 'short', { b: 's2', link: 'words that are not there', href: 'https://example.org' })).toThrow(/does not hold the linked words/); });
  test('a row of answers that is not whole, or an icon that is not ours', async () => {
    const wrong = async (block: unknown) => { const site = await siteAt('/cancellations'); return { ...site, bundles: { ...site.bundles, cancellations: { ...site.bundles.cancellations, en: { ...(site.bundles.cancellations!.en as object), layout: [{ id: 'short', blocks: [block] }] } } } } as SiteState; };
    const row = await wrong({ outcomes: 'pay', rows: [{ id: 'clinic', cells: [{ is: 'free' }, { is: 'back' }] }] }), tile = await wrong({ tiles: [{ b: 's1', icon: 'unicorn' }] });
    expect(() => policyParts(row, 'cancellations')).toThrow(/three answers/);
    expect(() => policyParts(tile, 'cancellations')).toThrow(/no icon/);
  });
  test('a closed part without its one line', async () => {
    const site = await broken([{ id: 'short', blocks: ['s2'] }, { id: 'more', blocks: [{ folds: [{ id: 'where', say: [{ b: 'say', when: '!booking' }], blocks: ['p3'] }] }] }]);
    expect(() => policyParts(site, 'privacy')).toThrow(/one line that answers it/);
  });
  test('a list or a time line whose lines are all hidden is left out, and so is its part', async () => {
    const site = await broken([{ id: 'short', blocks: ['s2'] }, { id: 'keep', blocks: [[{ b: 's1', when: '!booking' }], { times: 'times', moments: [{ id: 'year', lines: [{ b: 'gone', when: '!booking' }] }] }] }]);
    expect(policyParts(site, 'privacy').map((p) => p.id)).toEqual(['short']);
  });
});

test('the address for the post, in the page’s language', async () => {
  expect(postAddress(await siteAt('/privacy'))).toBe('Sukhada Clinic, B-1/27 Vipul Khand, Gomti Nagar, Lucknow 226010');
  expect(postAddress(await siteAt('/hi/privacy'))).toMatch(/लखनऊ 226010$/);
});
