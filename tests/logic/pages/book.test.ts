/* The questions' book: what stands in it follows the switches, every answer's next step leads somewhere that exists, and the
   numbers in an answer are the right links. */
import { describe, expect, test } from 'vitest';
import { askGroups, askProblems, findLists, lossSection, spareWay } from '../../../src/components/questions/book.ts';
import { CHAT } from '../../../src/components/questions/chat.ts';
import { numberLinks, withNumbers } from '../../../src/components/questions/numbers.ts';
import { siteAt } from './site-words.ts';

const LANGS = ['/questions', '/hinglish/questions', '/hi/questions'];
const off = (...keys: string[]) => ({ switches: Object.fromEntries(keys.map((k) => [k, false])) });
const all = (site: Awaited<ReturnType<typeof siteAt>>) => askGroups(site).flatMap((g) => g.questions);
const one = (site: Awaited<ReturnType<typeof siteAt>>, id: string) => all(site).find((q) => q.id === id);

test.each(LANGS)('%s: every subject has a name and answers, no word is left unfilled, no question stands twice', async (path) => {
  const site = await siteAt(path), groups = askGroups(site), ids = all(site).map((q) => q.id);
  expect(groups.length).toBeGreaterThan(6);
  expect(new Set(ids).size).toBe(ids.length);
  for (const g of groups) { expect(g.name).toBeTruthy(); expect(g.questions.length).toBeGreaterThan(0); }
  for (const q of all(site)) { expect(q.q + q.a + q.find + (q.go?.label ?? ''), q.id).not.toMatch(/[{}]|undefined/); expect(q.a.length).toBeGreaterThan(10); }
});

test('the next steps lead to pages of the same language', async () => {
  for (const [path, start] of [['/hi/questions', '/hi/'], ['/hinglish/questions', '/hinglish/']] as const) {
    for (const q of all(await siteAt(path))) if (q.go?.href.startsWith('/')) expect(q.go.href.startsWith(start), `${q.id}: ${q.go.href}`).toBe(true);
  }
});

describe('the fees', () => {
  test('a table of both doctors, and the rest of the answer without saying the fees again', async () => {
    const q = one(await siteAt('/questions'), 'cost')!;
    expect(q.fees!.rows.map((r) => [r.clinic, r.video])).toEqual([['₹700', '₹500'], [expect.stringMatching(/^₹\d/), expect.stringMatching(/^₹\d/)]]);
    expect(q.a).toContain('₹700');
    expect(q.fees!.rest).not.toContain('₹700');
  });
  test('without video visits there is no second price; one doctor’s alone is a dash', async () => {
    const none = one(await siteAt('/questions', off('video')), 'cost')!;
    expect(none.fees!.video).toBe(false);
    expect(none.a).not.toMatch(/video/i);
    expect(one(await siteAt('/questions', off('video.gynaecologist')), 'cost')!.fees!.rows.map((r) => r.video)).toEqual(['₹500', '–']);
  });
  test('switched off, no amount is said', async () => {
    const q = one(await siteAt('/questions', off('fees')), 'cost');
    expect(q?.fees).toBeUndefined();
    expect(q?.a ?? '').not.toContain('₹');
  });
});

describe('what the control room switches off is not promised', () => {
  test('booking off: call instead; calls off too: WhatsApp; nothing left: the way to the door', async () => {
    const step = async (...keys: string[]) => one(await siteAt('/questions', off(...keys)), 'how-to-book')?.go;
    expect(await step()).toMatchObject({ icon: 'calendar', book: true });
    expect(await step('booking')).toMatchObject({ icon: 'phone', book: false, href: expect.stringMatching(/^tel:/) });
    expect(await step('booking', 'call')).toMatchObject({ icon: 'whatsapp', external: true, href: expect.stringMatching(/^https:\/\/wa\.me\/919415041736/) });
    expect((await step('booking', 'call', 'whatsapp')) ?? null).toBeNull();
    const spare = async (...keys: string[]) => spareWay(await siteAt('/questions', off(...keys))).kind;
    expect(await spare()).toBe('book');
    expect(await spare('booking')).toBe('call');
    expect(await spare('booking', 'call', 'whatsapp')).toBe('directions');
  });

  test('a doctor switched off: her subjects, her problems and the steps to her page are gone', async () => {
    const site = await siteAt('/questions', off('show.gynaecologist')), both = await siteAt('/questions');
    expect(askProblems(both).some((p) => p.id === 'periods')).toBe(true);
    expect(askProblems(site).some((p) => p.id === 'periods')).toBe(false);
    expect(all(site).some((q) => q.go?.href.includes('womens-health'))).toBe(false);
    expect(JSON.stringify(askGroups(site).map((g) => g.questions.map((q) => q.a)))).not.toContain('Meera');
  });

  test('a problem’s page switched off: the step to it goes, the answer stays', async () => {
    const both = all(await siteAt('/questions')), to = both.find((q) => /internal-medicine#diabetes/.test(q.go?.href ?? ''))!;
    expect(to).toBeDefined();
    const now = one(await siteAt('/questions', off('care.diabetes')), to.id);
    expect(now?.go ?? null).toBeNull();
  });

  test('my booking, check-ups and tests: only while they exist', async () => {
    const hrefs = async (...keys: string[]) => all(await siteAt('/questions', off(...keys))).map((q) => q.go?.href ?? '');
    expect((await hrefs()).some((h) => h.includes('my-booking'))).toBe(true);
    expect((await hrefs('msg.email')).some((h) => h.includes('my-booking'))).toBe(false);
    expect((await hrefs()).some((h) => h.includes('check-ups'))).toBe(true);
    expect((await hrefs('packages', 'vaccines', 'homeCollection')).some((h) => h.includes('check-ups'))).toBe(false);
  });

  test('without video visits the first subject is called booking alone', async () => {
    const name = async (...keys: string[]) => askGroups(await siteAt('/questions', off(...keys))).find((g) => g.id === 'booking')!.name;
    expect(await name()).toMatch(/video/i);
    expect(await name('video')).not.toMatch(/video/i);
  });
});

test('after a loss: the quiet section, only while its page stands', async () => {
  expect(lossSection(await siteAt('/hi/questions'))!.href).toMatch(/^\/hi\/womens-health#pregnancy-loss$/);
  expect(lossSection(await siteAt('/questions', off('care.pregnancy-loss')))).toBeNull();
  expect(lossSection(await siteAt('/questions', off('show.gynaecologist')))).toBeNull();
});

test('a problem that can turn within hours says first what cannot wait', async () => {
  const problems = askProblems(await siteAt('/questions'));
  for (const id of ['fever-and-infections', 'heart-and-blood-pressure', 'cough-and-breathing', 'acidity-and-stomach']) {
    const p = problems.find((x) => x.id === id)!;
    expect(p.signsFirst, id).toBe(true);
    expect(p.danger, id).toBeTruthy();
  }
});

test('an unknown next step stops the build instead of showing nothing', async () => {
  const site = await siteAt('/questions');
  const [g] = site.questionGroups.groups;
  expect(() => askGroups({ ...site, questionGroups: { ...site.questionGroups, groups: [{ ...g!, questions: [{ ...g!.questions[0]!, go: 'nowhere' }] }] } })).toThrow(/unknown step "nowhere"/);
});

test('the find lists name the doctors in the page’s own letters', async () => {
  expect(findLists(await siteAt('/hi/questions')).names).toEqual(['अर्जुन', 'मीरा']);
});

describe('numbers in an answer', () => {
  test('112 and the ambulance are red calls, the clinic’s own are plain links, and the words stay as they are', async () => {
    const site = await siteAt('/questions'), text = 'Call 112 or 108. For us: 0522 470 1928, WhatsApp 94150 41736, care@sukhadaclinic.in.';
    const cut = withNumbers(text, numberLinks(site));
    expect(cut.map((p) => (typeof p === 'string' ? p : p.text)).join('')).toBe(text);
    expect(cut.filter((p) => typeof p !== 'string')).toEqual([
      { text: '112', href: 'tel:112', urgent: true }, { text: '108', href: 'tel:108', urgent: true }, { text: '0522 470 1928', href: 'tel:+915224701928' },
      { text: '94150 41736', href: expect.stringMatching(/^https:\/\/wa\.me\/919415041736/), out: true }, { text: 'care@sukhadaclinic.in', href: 'mailto:care@sukhadaclinic.in' }]);
  });

  test('a number inside another number is no link', async () => {
    const links = numberLinks(await siteAt('/questions'));
    expect(withNumbers('₹1120, 2108 people, 1125', links)).toEqual(['₹1120, 2108 people, 1125']);
  });

  test('a switched-off way is no link; the emergency numbers stay', async () => {
    const links = numberLinks(await siteAt('/questions', off('call', 'whatsapp')));
    expect(links.map((l) => l.text)).toEqual(['112', '108', '102', 'care@sukhadaclinic.in']);
    expect(withNumbers('Call 112', [])).toEqual(['Call 112']);
  });
});

test('the small chat lies on the telephone’s leaning screen', () => {
  const points = (path: string): Array<[number, number]> => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  /* the screen's corners in the picture: a point is inside when it is on the same side of all four edges */
  const corners = [[495, 128], [882, 38], [1382, 581], [951, 698]] as const;
  const inside = ([x, y]: [number, number]): boolean => corners.every(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 4]!; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -1; });
  for (const b of CHAT.bubbles) for (const path of [b.path, ...(b.dots ?? [])]) expect(points(path).every(inside)).toBe(true);
  expect(points(CHAT.field).every(inside) && points(CHAT.send).every(inside)).toBe(true);
  expect(CHAT.bubbles.map((b) => b.mine)).toEqual([true, false, true, false]);
});
