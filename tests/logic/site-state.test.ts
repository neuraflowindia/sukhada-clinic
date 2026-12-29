/* One page view's state: what the review cookie may change (and that nobody else's cookie may), and how an address is answered. */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { overridesFromForm, parseOverrides, serializeOverrides } from '../../src/lib/dev-overrides.ts';
import { openPage } from '../../src/lib/open-page.ts';
import { off, read, siteAt, siteWith, visit } from './helpers.ts';

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('the state', () => {
  test('knows the page, its language and its English address', async () => {
    const s = await siteAt('/hi/visit');
    expect([s.lang, s.currentPath, s.englishPath, s.route.kind]).toEqual(['hi', '/hi/visit', '/visit', 'page']);
    expect(s.routes.path('home', s.lang)).toBe('/hi');
  });
  test('Hindi pages carry the doctors’ initials in Hindi letters, the others in Latin ones', async () => {
    const initials = async (path: string) => (await siteAt(path)).practice.doctors.map((d) => d.initials).join('');
    expect(await initials('/hi')).toMatch(/^[\u0900-\u097f .]+$/);
    expect(await initials('/hinglish')).toMatch(/^[A-Z .]+$/);
  });
  test('the words carry each doctor’s own number and email; {phones} gives both with their names, or the one that is left', async () => {
    const both = await siteWith({}), [his, her] = both.practice.doctors;
    for (const d of [his!, her!]) expect([`phone.${d.role}`, `whatsapp.${d.role}`, `email.${d.role}`].map((k) => both.words.values[k])).toEqual([d.phone.display, d.whatsapp.display, d.email]);
    expect(read(String(both.words.values.phones))).toBe(`${his!.phone.display} (Dr. Sanjay) or ${her!.phone.display} (Dr. Parul)`);
    expect((await siteWith(off('show.physician'))).words.values.phones).toBe(her!.phone.display);
    /* the clinic has none of its own: a sentence that asks for it stops the build */
    for (const k of ['phone', 'whatsapp', 'email', 'afterHours']) expect(both.words.values).not.toHaveProperty([k]);
  });
  test('holidays and leave of the review reach the clock; the other doctor’s own leave is cleared with them', async () => {
    const s = await siteWith({}, 'en', { now: '2026-12-24T10:00', holidays: [{ date: '2026-12-25', kind: 'closed' }], leave: [{ doctor: 'physician', from: '2026-12-24', to: '2026-12-26' }] });
    expect(s.settings.holidays).toEqual([{ date: '2026-12-25', kind: 'closed' }]);
    expect(s.settings.leave).toEqual([{ doctor: 'physician', from: '2026-12-24', to: '2026-12-26' }]);
    expect(s.clockPayload).toMatchObject({ fixedAt: '2026-12-24T10:00', input: { holidays: s.settings.holidays } });
    expect(s.now.toISOString()).toBe('2026-12-24T04:30:00.000Z');
  });
  test('a hidden doctor is not in what the clock sends to the page', async () => {
    const s = await siteWith(off('show.gynaecologist'));
    expect(JSON.stringify(s.clockPayload)).not.toMatch(/gynaecologist|Parul/);
  });
  test('the control room is warned about what it would refuse', async () => {
    expect((await siteWith(off('call', 'whatsapp', 'email', 'booking'))).dev.guardWarnings).toHaveLength(2);
    expect((await siteWith(off('payment.atClinic'))).dev.guardWarnings).toEqual([expect.stringContaining('both ways to pay are off')]);
    expect((await siteWith({})).dev.guardWarnings).toEqual([]);
  });
  test('on the finished site nobody’s cookie changes anything', async () => {
    vi.stubEnv('DEV', false);
    vi.useFakeTimers({ now: new Date('2026-12-22T06:00:00Z'), toFake: ['Date'] });
    const plain = await siteAt('/'), s = await siteAt('/', { switches: { booking: false, 'show.physician': false }, now: '2030-01-01T00:00', holidays: [{ date: '2026-12-22', kind: 'closed' }] });
    expect(s.switches).toEqual(plain.switches);
    expect(s.settings).toEqual(plain.settings);
    expect(s.now.toISOString()).toBe('2026-12-22T06:00:00.000Z');
    expect(s.clockPayload.fixedAt).toBeUndefined();
    expect(s.dev).toMatchObject({ enabled: false, overrides: null, fallbacks: [], guardWarnings: [] });
    expect(s.clock).toEqual(plain.clock);
  });
});

describe('the review cookie', () => {
  test('comes back as it was sent', () => {
    const o = { switches: { fees: false }, now: '2026-12-24T10:00', holidays: [{ date: '2026-12-25', kind: 'closed' as const }], leave: [{ doctor: 'physician' as const, from: '2026-12-24', to: '2026-12-26' }] };
    expect(parseOverrides(serializeOverrides(o))).toEqual(o);
  });
  test.each([[undefined], [''], ['%'], ['{'], ['null'], ['7']])('%o is no cookie', (v) => expect(parseOverrides(v)).toBeNull());
  test('what is malformed is dropped, the rest is kept', () => {
    const bad = { switches: { fees: 'no', call: false }, now: 'tomorrow', holidays: [null, { date: '25 Dec', kind: 'closed' }, { date: '2026-12-25', kind: 'half' }, { date: '2026-12-25', kind: 'morningOnly' }], leave: [{ doctor: 'nurse', from: '2026-12-24', to: '2026-12-26' }, { doctor: 'physician', from: 'x', to: 'y' }, 5], somethingElse: 40 };
    expect(parseOverrides(JSON.stringify(bad))).toEqual({ switches: { call: false }, holidays: [{ date: '2026-12-25', kind: 'morningOnly' }], leave: [] });
  });
  describe('from the review panel’s form', () => {
    const form = (rows: [string, string][]) => { const f = new FormData(); for (const [k, v] of rows) f.append(k, v); return f; };
    test('keeps only the switches that were turned', () => {
      expect(overridesFromForm(form([['sw:a', 'on'], ['sw:c', 'on']]), { a: true, b: true, c: false })).toEqual({ switches: { b: false, c: true } });
      expect(overridesFromForm(form([['sw:a', 'on']]), { a: true })).toEqual({});
    });
    test('a preset moment wins over the typed one', () => {
      expect(overridesFromForm(form([['now', '2026-12-24T10:00'], ['nowPreset', '2026-12-25T08:59']]), {}).now).toBe('2026-12-25T08:59');
      expect(overridesFromForm(form([['now', 'soon']]), {}).now).toBeUndefined();
    });
    test('holidays and leave; an emptied list clears them; a last day before the first is that first day', () => {
      expect(overridesFromForm(form([['holidayDate', '2026-12-25'], ['holidayKind', 'morningOnly'], ['holidayDate', ''], ['holidayKind', 'closed'], ['holidayDate', '2027-01-26'], ['holidayKind', 'closed']]), {}).holidays)
        .toEqual([{ date: '2026-12-25', kind: 'morningOnly' }, { date: '2027-01-26', kind: 'closed' }]);
      expect(overridesFromForm(form([['holidayDate', '']]), {}).holidays).toEqual([]);
      expect(overridesFromForm(form([['leaveDoctor', 'physician'], ['leaveFrom', '2026-12-24'], ['leaveTo', '2026-12-20'], ['leaveDoctor', 'gynaecologist'], ['leaveFrom', '2026-12-24'], ['leaveTo', ''], ['leaveDoctor', 'physician'], ['leaveFrom', '']]), {}).leave)
        .toEqual([{ doctor: 'physician', from: '2026-12-24', to: '2026-12-24' }, { doctor: 'gynaecologist', from: '2026-12-24', to: '2026-12-24' }]);
    });
  });
});

describe('how an address is answered', () => {
  afterEach(() => { vi.doUnmock('../../src/lib/source/index.ts'); vi.resetModules(); });
  async function open(path: string, switches: Record<string, boolean> = {}) {
    const response = { status: undefined as number | undefined, headers: new Headers() };
    const redirect = (to: string, status = 302) => new Response(null, { status, headers: { Location: to } });
    return { ...(await openPage({ ...visit(path, { switches }), response, redirect })), status: response.status, headers: response.headers };
  }
  test('a page: no status of its own, no reason', async () => expect(await open('/doctors/physician')).toMatchObject({ status: undefined, reason: null, response: null }));
  test('a redirect is handed back at once', async () => {
    const r = await open('/fees');
    expect([r.response!.status, r.response!.headers.get('Location'), r.reason]).toEqual([301, '/visit#fees', null]);
  });
  test.each([
    ['/nowhere', {}, { kind: 'unknown' }],
    ['/book', off('booking'), { kind: 'bookingOff' }],
    ['/health-library', off('library'), { kind: 'sectionOff', switchKey: 'library' }],
    ['/internal-medicine', off('show.physician'), { kind: 'doctorOff', otherDoor: 'women' }],
    ['/hi/health-library/first-period-guide', off('show.gynaecologist'), { kind: 'doctorOff', otherDoor: 'general' }],
  ])('%s has no page: 404 and why', async (path, switches, reason) => expect(await open(path, switches)).toMatchObject({ status: 404, reason, response: null }));
  test('every page is fresh while the site is being written, and may be kept when it is finished', async () => {
    expect((await open('/')).headers.get('Cache-Control')).toBe('no-store');
    vi.stubEnv('DEV', false);
    expect((await open('/')).headers.get('Cache-Control')).toBeNull();
  });
  test('a doctor, a door or an article whose words are not written has no page yet', async () => {
    vi.resetModules();
    const real = await import('../../src/lib/source/index.ts');
    const { ...bundles } = await real.readWordBundles();
    for (const ns of ['doctor', 'condition', 'articles/iron-and-tiredness']) delete bundles[ns];
    vi.doMock('../../src/lib/source/index.ts', () => ({ ...real, readWordBundles: async () => bundles }));
    const again = await import('../../src/lib/open-page.ts');
    for (const path of ['/doctors/gynaecologist', '/womens-health', '/health-library/iron-and-tiredness']) {
      const response = { status: 200, headers: new Headers() };
      const r = await again.openPage({ ...visit(path), response, redirect: () => new Response() });
      expect([path, r.reason, response.status]).toEqual([path, { kind: 'unknown' }, 404]);
    }
  });
  test('a word that Hindi has not yet is listed for the review, and the page goes on in English', async () => {
    vi.resetModules();
    const real = await import('../../src/lib/source/index.ts');
    const { footer: _, ...hi } = (await real.readWordBundles()).words!.hi as Record<string, unknown>;
    const practice = await real.readPractice();
    vi.doMock('../../src/lib/source/index.ts', () => ({
      ...real,
      readWordBundles: async () => { const b = await real.readWordBundles(); return { ...b, words: { ...b.words, hi } }; },
      readPractice: async () => ({ ...practice, doctors: practice.doctors.map((d) => ({ ...d, initialsHi: undefined })) }),
    }));
    const site = await (await import('../../src/lib/site-state.ts')).getSiteState(visit('/hi'));
    expect(site.dev.fallbacks).toEqual([{ namespace: 'words', lang: 'hi', missing: expect.arrayContaining(['footer.privacy']) }]);
    expect(site.t('footer.privacy')).toBe('Privacy');
    // no Hindi initials written: the Latin ones stand
    expect(site.practice.doctors.map((d) => d.initials)).toEqual(practice.doctors.map((d) => d.initials));
  });
});
