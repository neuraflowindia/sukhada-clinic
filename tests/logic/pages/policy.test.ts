/* The three policy pages: their contents in reading order, what the switches leave out, their links and numbers, in three languages. */
import { describe, expect, test } from 'vitest';
import { line, policyParts, POLICY_PAGES, postAddress, type Block, type Line } from '../../../src/components/policy/policy.ts';
import { formatRupees } from '../../../src/lib/i18n.ts';
import { siteAt, type SiteState } from './site-words.ts';

const off = (...keys: string[]) => ({ switches: Object.fromEntries(keys.map((k) => [k, false])) });
const linesOf = (b: Block): Line[] => (b.kind === 'text' ? [b.line] : b.kind === 'list' ? b.lines
  : b.kind === 'times' ? b.moments.flatMap((m) => m.lines) : b.kind === 'folds' ? b.folds.flatMap((f) => f.blocks.flatMap(linesOf)) : []);
const all = (site: SiteState, page: (typeof POLICY_PAGES)[number]): Line[] => policyParts(site, page).flatMap((p) => p.blocks.flatMap(linesOf));
const said = (l: Line): string => l.pieces.map((p) => p.text).join('');
const PATH = { privacy: '/privacy', terms: '/terms', cancellations: '/cancellations' };

describe.each(POLICY_PAGES)('%s', (page) => {
  test.each(['', '/hinglish', '/hi'])('"%s": every part has a name, a place of its own and something to say', async (lang) => {
    const site = await siteAt(lang + PATH[page]), parts = policyParts(site, page), ids = parts.map((p) => p.id);
    expect(ids[0]).toBe('short');
    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(ids.at(-1)).toBe('person');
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

describe('what the clinic keeps', () => {
  test('from booking and from the visit; without booking nothing of a booking is said', async () => {
    expect((await moments()).map((m) => m.id)).toEqual(['book', 'care']);
    expect((await moments('', 'booking')).map((m) => m.id)).toEqual(['write', 'care']);
    const without = JSON.stringify(policyParts(await siteAt('/privacy', off('booking')), 'privacy'));
    for (const word of [/booking number/i, /calendar/i, /tax/i, /Neon|Resend|Cloudflare/, /cookie, only/]) expect(without).not.toMatch(word);
  });
  test('a line follows its own switch', async () => {
    const book = async (switches: Record<string, boolean> = {}) => policyParts(await siteAt('/privacy', { switches }), 'privacy').flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'times' ? b.moments : [])))[0]!.lines.map(said).join(' ');
    expect(await book()).toMatch(/note to the doctor/);
    expect(await book({ 'booking.note': false })).not.toMatch(/note to the doctor/);
    expect(await book({ 'booking.note': false })).toMatch(/Your email/);
    expect(await book()).toMatch(/Who booked/);
    expect(await book({ 'booking.forOther': false })).not.toMatch(/Who booked/);
    expect(await book()).not.toMatch(/online payment/);
    expect(await book({ payment: true })).toMatch(/online payment/);
  });
  /* one sentence says that a patient can see, correct or delete their details; no page promises a length of time for it */
  test.each([['', /\*?see, correct or delete/g], ['/hinglish', /delete karwa/g], ['/hi', /हटवा/g]])('"%s": the right to delete is said once at the top, and no page says after how long', async (lang, right) => {
    const site = await siteAt(`${lang}/privacy`), top = policyParts(site, 'privacy')[0]!.blocks.flatMap(linesOf).map(said).join(' ');
    expect(top.match(right)).toHaveLength(1);
    const text = (await Promise.all((['privacy', 'terms'] as const).map(async (p) => all(await siteAt(lang + PATH[p]), p)))).flat().map(said).join(' ');
    expect(text).not.toMatch(/\d+ (months?|years?|mahin\w*|saal|महीन\S*|साल)(?! (se|से) (kam|कम))/);
  });
});

describe('what is paid and what comes back', () => {
  const table = async (set: Record<string, boolean> = {}, lang = '') => {
    const site = await siteAt(`${lang}/cancellations`, { switches: set });
    const b = policyParts(site, 'cancellations')[0]!.blocks.find((x) => x.kind === 'outcomes');
    return b?.kind === 'outcomes' ? b : undefined;
  };
  const answers = async (set?: Record<string, boolean>) => Object.fromEntries((await table(set))!.rows.map((r) => [r.id, r.cells.map((c) => c.is).join(' ')]));

  test('paid at the clinic: nothing to pay for a visit cancelled or missed, and a wrong charge comes back', async () => {
    expect(await answers()).toEqual({ clinic: 'free', mistake: 'extra' });
  });
  test('paid online: a missed visit loses its fee, and that is said as plainly as the rest', async () => {
    const kept = (await table({ payment: true }))!.rows.find((r) => r.id === 'clinicOnline')!.cells[1]!;
    expect([kept.case, kept.text]).toEqual(['You miss your visit', 'Fee not returned']);
  });
  test('each row follows its switches', async () => {
    expect(await answers({ payment: true })).toEqual({ clinicOnline: 'back kept back', clinicLater: 'free', mistake: 'extra' });
    expect(await answers({ payment: true, 'payment.atClinic': false })).not.toHaveProperty('clinicLater');
  });
  test('each doctor’s fee stands beside the visit, from practice.yaml, while fees are shown', async () => {
    const site = await siteAt('/cancellations'), fees = async (set?: Record<string, boolean>) => Object.fromEntries((await table(set))!.rows.map((r) => [r.id, r.fees.map((f) => f.fee)]));
    expect(await fees()).toEqual({ clinic: site.practice.doctors.map((d) => formatRupees(d.fee)), mistake: [] });
    expect((await fees({ fees: false })).clinic).toEqual([]);
    expect((await fees({ 'show.gynaecologist': false })).clinic).toHaveLength(1);
  });
  test.each(['', '/hinglish', '/hi'])('"%s": every answer is a few words, and names its case where there are three', async (lang) => {
    for (const r of (await table({ payment: true }, lang))!.rows) for (const a of r.cells) { expect(a.text.split(' ').length, a.text).toBeLessThanOrEqual(4); if (r.cells.length > 1) expect(a.case).toBeTruthy(); }
  });
  /* money that goes back to a card or a bank has one length of time; while people pay only at the clinic, no page speaks of it */
  test.each([['', '7 working days'], ['/hinglish', '7 working days'], ['/hi', '7 कामकाजी दिनों']])('"%s": 7 working days for money paid online, and only for that', async (lang, words) => {
    const text = async (payment: boolean) => all(await siteAt(`${lang}/cancellations`, { switches: { payment } }), 'cancellations').map(said).join(' ');
    expect(await text(true)).toContain(words);
    expect(await text(true)).not.toMatch(/\b5 (to|se) 7|5 से 7/);
    expect(await text(false)).not.toContain(words);
    expect(await text(false)).not.toMatch(/\bcard\b|कार्ड/i);
  });
  /* a visit is changed through the link or code sent by email, or by calling the doctor: a booking number alone opens nothing */
  test.each(['', '/hinglish', '/hi'])('"%s": the ways to change a visit are the email and the doctors’ own numbers', async (lang) => {
    const site = await siteAt(`${lang}/cancellations`), change = async (...keys: string[]) => policyParts(await siteAt(`${lang}/cancellations`, off(...keys)), 'cancellations').find((p) => p.id === 'change')!.blocks.flatMap(linesOf).map(said).join(' ');
    for (const d of site.practice.doctors) expect(await change()).toContain(d.phone.display.replace(' ', '\u00A0'));
    expect(await change()).toMatch(/email|ईमेल/);
    expect(await change()).not.toMatch(/booking number|बुकिंग नंबर/i);
    expect(await change('msg.email')).not.toMatch(/\bcode\b|कोड/);
    for (const d of site.practice.doctors) expect(await change('call')).not.toContain(d.phone.display.slice(-5));
  });
});

describe('who can see it, and the closed parts', () => {
  test.each(['', '/hinglish', '/hi'])('"%s": people first, companies only in the closed part', async (lang) => {
    const parts = policyParts(await siteAt(`${lang}/privacy`), 'privacy'), see = parts.find((p) => p.id === 'see')!;
    expect(see.blocks[0]!.kind === 'people' && see.blocks[0]!.people.map((p) => p.id)).toEqual(['doctor', 'staff', 'lab', 'family']);
    expect(JSON.stringify(parts.filter((p) => p.id !== 'more').map((p) => p.blocks))).not.toMatch(/Vercel|Neon|Resend|Cloudflare/);
    const folds = parts.find((p) => p.id === 'more')!.blocks.flatMap((b) => (b.kind === 'folds' ? b.folds : []));
    expect(folds.map((f) => f.id)).toEqual(['where', 'device', 'google']);
    for (const f of folds) { expect(f.say.length, f.say).toBeLessThan(90); expect(f.title).toBeTruthy(); }
    for (const firm of ['Vercel', 'Cloudflare', 'Google', 'GitHub', 'Resend', 'Neon']) expect(JSON.stringify(folds[0]!.blocks)).toContain(firm);
  });
  test('what Google’s own review asks for: what is read, why, never sold, never for advertising, Limited Use', async () => {
    const google = policyParts(await siteAt('/privacy'), 'privacy').flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'folds' ? b.folds : []))).find((f) => f.id === 'google')!;
    const text = google.blocks.flatMap(linesOf).map(said).join(' ');
    for (const words of [/connected only to Dr\. Sanjay’s Google account and to that of the company that runs it/, /reads only their email address/, /to keep a list of the bookings, and locked copies of the booking records/, /never sell/, /never use it for advertising/, /Limited Use/]) expect(text).toMatch(words);
  });
});

test('privacy says that a second copy exists, who keeps it, and that locked copies made before a deletion still hold the details for a while', async () => {
  const text = all(await siteAt('/privacy'), 'privacy').map(said).join(' ');
  expect(text).toMatch(/The company that runs our booking system: keeps it working, and keeps a second copy/);
  expect(text).toMatch(/When we delete your details, the locked copies made before still hold them until newer ones take their place\./);
});
test('privacy says each thing once', async () => {
  const text = all(await siteAt('/privacy'), 'privacy').map(said).join(' ');
  for (const once of [/in Singapore/g, /Limited Use/g, /runs our booking system/g, /Data Protection Board/g]) expect(text.match(once), String(once)).toHaveLength(1);
});

test('emergency numbers are calls, links to other sites carry their address, and the words stay whole', async () => {
  const lines = (await Promise.all(POLICY_PAGES.map(async (p) => all(await siteAt(PATH[p]), p)))).flat(), pieces = lines.flatMap((l) => l.pieces);
  const sos = pieces.filter((p) => p.kind === 'sos'), out = pieces.filter((p) => p.kind === 'out');
  expect(sos.length).toBeGreaterThan(0);
  for (const p of sos) expect(p.href).toBe(`tel:${p.text}`);
  for (const p of out) expect(p.href).toMatch(/^https:\/\//);
  expect(pieces.some((p) => p.kind === 'strong')).toBe(true);
});

test.each(['', '/hinglish', '/hi'])('"%s": what one can ask for: see, correct, delete, each a tile with a few words', async (lang) => {
  const ask = policyParts(await siteAt(`${lang}/privacy`), 'privacy').find((p) => p.id === 'ask')!, tiles = ask.blocks[0]!;
  expect(tiles.kind === 'people' && tiles.people.map((p) => p.id)).toEqual(['see', 'correct', 'delete']);
  if (tiles.kind === 'people') for (const p of tiles.people) { expect(p.name).toBeTruthy(); expect(p.note!.split(' ').length, p.note).toBeLessThanOrEqual(10); }
  expect(ask.blocks.map((b) => b.kind)).toContain('actions');
});
test.each(['', '/hinglish', '/hi'])('"%s": the numbers in a sentence call each doctor, and “My booking” is the link to that page', async (lang) => {
  const site = await siteAt(`${lang}/cancellations`), change = policyParts(site, 'cancellations').find((p) => p.id === 'change')!, pieces = change.blocks.flatMap(linesOf).flatMap((l) => l.pieces);
  expect(pieces.filter((p) => p.kind === 'tel').map((p) => p.href)).toEqual(site.practice.doctors.map((d) => `tel:${d.phone.tel}`));
  expect(pieces.filter((p) => p.kind === 'page')).toEqual([{ text: site.t('footer.myBooking'), kind: 'page', href: site.routes.path('myBooking', site.lang) }]);
  expect(pieces.map((p) => p.text).join('')).not.toMatch(/[“”]/);
  expect(change.blocks.map((b) => b.kind)).not.toContain('actions');
});
test.each(['', '/hinglish', '/hi'])('"%s": the terms: the card at the top says what to do in an emergency, and every part has its own picture', async (lang) => {
  const [short, ...parts] = policyParts(await siteAt(`${lang}/terms`), 'terms'), calls = short!.blocks.flatMap(linesOf).flatMap((l) => l.pieces).filter((p) => p.kind === 'sos').map((p) => p.text);
  expect(calls).toEqual(['112', '108']);
  const pics = parts.filter((p) => p.id !== 'person').map((p) => p.pic);
  for (const pic of pics) expect(pic).toBeTruthy();
  expect(new Set(pics).size).toBe(pics.length);
});

describe('a mistake in the words stops the build', () => {
  const broken = async (layout: unknown): Promise<SiteState> => { const site = await siteAt('/privacy'); return { ...site, bundles: { ...site.bundles, privacy: { ...site.bundles.privacy, en: { ...(site.bundles.privacy!.en as object), layout } } } } as SiteState; };
  test('no layout', async () => { const site = await broken(undefined); expect(() => policyParts(site, 'privacy')).toThrow(/no layout/); });
  test('a link on words the sentence does not hold', async () => { const site = await siteAt('/privacy'); expect(() => line(site, 'privacy', 'short', { b: 's2', link: 'words that are not there', href: 'https://example.org' })).toThrow(/does not hold the linked words/); });
  test('a line with neither words nor a link, or a page its sentence does not name', async () => {
    const site = await siteAt('/privacy');
    expect(() => line(site, 'privacy', 'short', {})).toThrow(/neither words nor a place/);
    expect(() => line(site, 'privacy', 'short', { b: 's2', page: 'myBooking' })).toThrow(/does not name the page/);
  });
  test('a row of answers that is not whole, or a kind of block that is not known', async () => {
    const wrong = async (block: unknown) => { const site = await siteAt('/cancellations'); return { ...site, bundles: { ...site.bundles, cancellations: { ...site.bundles.cancellations, en: { ...(site.bundles.cancellations!.en as object), layout: [{ id: 'short', blocks: [block] }] } } } } as SiteState; };
    const row = await wrong({ outcomes: 'pay', rows: [{ id: 'clinic', cells: [{ is: 'free' }, { is: 'back' }] }] }), unknown = await wrong({ unicorns: ['s1'] });
    expect(() => policyParts(row, 'cancellations')).toThrow(/three answers/);
    expect(() => policyParts(unknown, 'cancellations')).toThrow();
  });
  test('a closed part without its one line', async () => {
    const site = await broken([{ id: 'short', blocks: ['s2'] }, { id: 'more', blocks: [{ folds: [{ id: 'where', say: [{ b: 'say', when: '!booking' }], blocks: ['p2'] }] }] }]);
    expect(() => policyParts(site, 'privacy')).toThrow(/one line that answers it/);
  });
  test('a list or a time line whose lines are all hidden is left out, and so is its part', async () => {
    const site = await broken([{ id: 'short', blocks: ['s2'] }, { id: 'keep', blocks: [[{ b: 's1', when: '!booking' }], { times: 'times', moments: [{ id: 'care', lines: [{ b: 'medical', when: '!booking' }] }] }] }]);
    expect(policyParts(site, 'privacy').map((p) => p.id)).toEqual(['short']);
  });
});

test('the address for the post, in the page’s language', async () => {
  expect(postAddress(await siteAt('/privacy')).replaceAll('\u00a0', ' ')).toBe('R. K. Medical Centre, 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016');
  expect(postAddress(await siteAt('/hi/privacy'))).toMatch(/लखनऊ 226016$/);
});
