/* The copy that is online before the real details are in, the answers' headers, and the booking's own data. */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { DIALABLE, isContactHref, isHosted, markInert } from '../../src/lib/hosted.ts';
import { onRequest } from '../../src/middleware.ts';
import { GET } from '../../src/pages/booking-data/[lang].json.ts';
import { TB_LINE } from '../../src/data/number-bands.ts';
import { readPractice } from '../../src/lib/source/index.ts';
import { off, siteAt, visit } from './helpers.ts';

afterEach(() => vi.unstubAllEnvs());

describe('which links reach the clinic', () => {
  test.each(['tel:+915224001234', 'TEL:0522 400 1234', ' tel:+91 98390 12345', 'sms:+919839012345', 'mailto:hello@clinic.in', 'https://wa.me/919839012345?text=Hello', 'http://wa.me/919839012345', 'https://api.whatsapp.com/send?phone=919839012345', 'https://www.whatsapp.com/channel/x', 'https://wa.me/919839012345?a=1&amp;text=x'])('%s: does nothing on the online copy', (h) => expect(isContactHref(h)).toBe(true));
  test.each(['tel:112', 'tel:1800 116 117', 'tel:1800-11-6117', 'https://wa.me/?text=The%20way', '/visit#contact', '#book', 'https://www.google.com/maps', 'https://example.in/?next=tel:+91', ''])('%o: stays', (h) => expect(isContactHref(h)).toBe(false));
  test('a number that only begins like a public one is not public', () => expect(['tel:1121', 'tel:+91112', 'tel:108108'].map(isContactHref)).toEqual([true, true, true]));
  test('the public numbers are the practice file’s own and the TB line, every one', async () => {
    const { emergency } = await readPractice();
    expect([...DIALABLE].sort()).toEqual([...Object.values(emergency), TB_LINE].map((n) => n.replace(/\D/g, '')).sort());
  });
});

describe('marking a page', () => {
  test('each contact link once, wherever its address stands in the tag; nothing else is touched', () => {
    const html = `<a class="x" href="tel:+91522" data-y>Call</a><a href='mailto:a@b.in'>Write</a><a\n  href="https://wa.me/91?text=a&amp;b"\n>WA</a><a href="tel:112">112</a><a href="/book">Book</a><a>no</a><abbr title="tel:1">t</abbr>`;
    const r = markInert(html);
    expect(r.count).toBe(3);
    expect(r.html).toContain('<a class="x" href="tel:+91522" data-y data-inert>Call</a>');
    expect(r.html).toContain("<a href='mailto:a@b.in' data-inert>");
    expect(r.html.match(/data-inert/g)).toHaveLength(3);
    expect(r.html.replace(/ data-inert/g, '')).toBe(html);
    expect(markInert(r.html)).toEqual({ html: r.html, count: 0 });
  });
});

describe('the answer to a request', () => {
  const answer = async (body: string, type: string | null, status = 200) => {
    const r = new Response(body, { status, headers: { 'content-length': String(body.length), 'cache-control': 'public' } });
    if (type) r.headers.set('content-type', type); else r.headers.delete('content-type');
    return (await onRequest({} as never, async () => r)) as Response;
  };
  const page = '<a href="tel:+91522">Call</a>';

  test('on the online copy: not to be listed, links marked, the length and status right', async () => {
    vi.stubEnv('SITE_HOSTED', '1');
    const r = await answer(page, 'text/html; charset=utf-8', 404);
    expect([r.status, r.headers.get('X-Robots-Tag'), r.headers.get('X-Inert-Links'), r.headers.get('content-length'), r.headers.get('cache-control')]).toEqual([404, 'noindex, nofollow', '1', null, 'public']);
    expect(await r.text()).toBe('<a href="tel:+91522" data-inert>Call</a>');
  });
  test.each(['application/json', null])('data (%s) goes out as it is, and is not listed either', async (type) => {
    vi.stubEnv('SITE_HOSTED', '1');
    const r = await answer(page, type);
    expect([await r.text(), r.headers.get('X-Robots-Tag'), r.headers.get('X-Inert-Links')]).toEqual([page, 'noindex, nofollow', null]);
  });
  test.each([undefined, '', '0', 'true'])('SITE_HOSTED=%o: the finished site is left alone', async (v) => {
    vi.stubEnv('SITE_HOSTED', v);
    expect(isHosted()).toBe(false);
    const r = await answer(page, 'text/html');
    expect([await r.text(), r.headers.get('X-Robots-Tag')]).toEqual([page, null]);
  });
});

describe('/booking-data/<language>.json', () => {
  const get = (lang: string, switches: Record<string, boolean> = {}) => GET({ params: { lang }, ...visit(`/booking-data/${lang}.json`, { switches }) } as never) as Promise<Response>;

  test.each([['en', '/my-booking', 'Dr. Parul'], ['hinglish', '/hinglish/my-booking', 'Dr. Parul'], ['hi', '/hi/my-booking', 'डॉ. पारुल']])('%s: its own words, addresses and names', async (lang, my, name) => {
    const r = await get(lang);
    expect([r.status, r.headers.get('Content-Type')]).toEqual([200, 'application/json; charset=utf-8']);
    const d = await r.json();
    expect([d.lang, d.paths.myBooking]).toEqual([lang, my]);
    expect(d.doctors.map((x: { short: string }) => x.short.replace(/\u00a0/g, ' '))).toContain(name);
  });
  test('kept for a minute on the finished site, never while it is being written', async () => {
    expect((await get('en')).headers.get('Cache-Control')).toBe('no-store');
    vi.stubEnv('DEV', false);
    expect((await get('en')).headers.get('Cache-Control')).toBe('public, max-age=60');
  });
  test('another language, or booking switched off: nothing', async () => {
    for (const r of [await get('fr'), await get('EN'), await get('hi', off('booking'))]) expect([r.status, await r.text()]).toEqual([404, '']);
  });
  test('tells nobody what is not for everybody', async () => {
    const text = await (await get('en')).text();
    const { clinic, doctors } = await readPractice();
    /* what the control room is told, a doctor's email and papers: the booking needs none of it */
    for (const secret of [...doctors.flatMap((d) => [d.email, d.registration]), clinic.google.url, 'guardWarnings', 'defaults', '"leave"']) expect(text).not.toContain(secret);
  });
  test('a hidden doctor and a way that is off are not in it', async () => {
    const { doctors } = await readPractice();
    const [his, her] = doctors.map((x) => [x.phone.tel, x.phone.display.replace(/ /g, '\u00a0'), x.whatsapp.number]);
    /* her own number stays while his leaves with him */
    const hers = await (await get('en', off('show.physician'))).text();
    for (const n of her!) expect(hers).toContain(n);
    for (const n of his!) expect(hers).not.toContain(n);
    const text = await (await get('en', off('show.physician', 'call', 'whatsapp', 'booking.note'))).text(), d = JSON.parse(text);
    expect(d.doctors.map((x: { role: string }) => x.role)).toEqual(['gynaecologist']);
    expect(text).not.toMatch(/Sanjay/);
    for (const n of [...his!, ...her!]) expect(text).not.toContain(n);
    expect([d.doctors[0].phone, d.doctors[0].whatsapp, d.whatsapp, d.checkups]).toEqual([null, null, null, {}]);
  });
});

