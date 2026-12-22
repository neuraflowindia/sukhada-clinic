/* The find box of the questions page, on the site's real questions: everything in scripts/check-find-list.yaml (what people
   really type, in three scripts) typed on all three pages, and the rules a person would notice when they break. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { askGroups, askProblems, findLists, findRows } from '../../../src/components/questions/book.ts';
import { makeFind, type Found } from '../../../src/components/questions/find.ts';
import { siteAt } from './site-words.ts';

interface Row { typed: string[]; first?: string; with?: string[]; not?: string[]; line?: string; close?: boolean; ask?: boolean; quiet?: boolean | 'alone'; nothing?: boolean }
const LIST = parse(readFileSync(new URL('../../../scripts/check-find-list.yaml', import.meta.url), 'utf8')) as Row[];
const PAGES = ['/questions', '/hinglish/questions', '/hi/questions'];
const find: Record<string, (typed: string) => Found> = {};
const ids = (f: Found): string[] => f.hits.map((h) => (h.kind === 'problem' ? `problem:${h.id}` : h.id));

beforeAll(async () => {
  for (const page of PAGES) { const site = await siteAt(page); find[page] = makeFind(findRows(askGroups(site), askProblems(site)), findLists(site)); }
});

describe.each(PAGES)('what people type on %s', (page) => {
  test.each(LIST.map((r) => [r.line ? `line ${r.line}` : r.quiet ? 'after a loss' : r.nothing ? 'nothing yet' : r.first ?? (r.ask ? 'ask us' : 'rows'), r.typed[0]!, r] as const))('%s: "%s" and its like', (_, __, row) => {
    for (const typed of row.typed) {
      const f = find[page]!(typed), got = ids(f);
      expect(f.empty, `"${typed}" is looked for`).toBe(!!row.nothing);
      expect(f.alarm ?? undefined, `"${typed}": the warning above`).toBe(row.line);
      if (row.nothing) continue;
      if (row.first) expect(row.first.split(' | '), `"${typed}": first`).toContain(got[0]);
      if (row.with) expect(got, `"${typed}"`).toEqual(expect.arrayContaining(row.with));
      for (const no of row.not ?? []) expect(got, `"${typed}"`).not.toContain(no);
      expect(f.loss, `"${typed}": the quiet row`).toBe(!!row.quiet);
      if (row.quiet === 'alone') expect(got).toEqual([]);
      expect(f.close && !f.weak, `"${typed}": close to the question`).toBe(!!row.close);
      if (!row.line) expect(!f.alarm && !f.loss && (f.weak || !got.length), `"${typed}": ask us first`).toBe(!!row.ask);
    }
  });
});

describe('danger', () => {
  test.each([
    ['chest pain', 'chest'], ['seene mein dard', 'chest'], ['सीने में दर्द', 'chest'],
    ['zeher kha liya', 'poison'], ['ज़हर खा लिया', 'poison'],
  ])('"%s" shows the emergency answer first in every language', (typed, alarm) => {
    for (const page of PAGES) {
      const f = find[page]!(typed);
      expect(f.alarm).toBe(alarm);
      expect(ids(f)[0]).toBe('emergency');
    }
  });

  test('typed beside something harmless it still comes first', () => {
    const f = find['/questions']!('fees for chest pain');
    expect(f.alarm).toBe('chest');
    expect(ids(f)[0]).toBe('emergency');
  });

  test('an everyday search has no warning', () => {
    for (const typed of ['fees', 'parking', 'period late', 'blood test']) expect(find['/questions']!(typed).alarm, typed).toBeNull();
  });
});

describe('how it answers', () => {
  test('letter by letter, "fees" is there from the second letter on', () => {
    for (const typed of ['fe', 'fee', 'fees', 'fees ']) expect(ids(find['/questions']!(typed)), typed).toContain('cost');
  });

  test('capitals, accents, marks and too many spaces make no difference', () => {
    const plain = ids(find['/questions']!('x-ray report'));
    for (const typed of ['X RAY   report?', '  xray, REPORT!', 'x‑ray report'.normalize('NFD')]) expect(ids(find['/questions']!(typed)), typed).toEqual(plain);
  });

  test('marks what was typed inside a question, whatever the script', () => {
    const cut = (page: string, typed: string, text: string): string[] => find[page]!(typed).marks(text).map(([a, b]) => text.slice(a, b));
    expect(cut('/questions', 'fees', 'What are the fees for a video call?')).toEqual(['fees']);
    expect(cut('/hi/questions', 'fees', 'डॉक्टर की फ़ीस कितनी है?')).toEqual(['फ़ीस']);
    expect(cut('/questions', 'the', 'What are the fees?')).toEqual([]);
  });

  test('a wrong letter still finds; a wholly other word does not', () => {
    expect(ids(find['/questions']!('insurence'))[0]).toBe('insurance');
    const none = find['/questions']!('helicopter');
    expect(none.empty).toBe(false);
    expect(none.weak || !none.hits.length).toBe(true);
  });

  test('never more than six answers, at most two of them problems', () => {
    for (const row of LIST) for (const typed of row.typed.slice(0, 3)) {
      const hits = find['/questions']!(typed).hits;
      expect(hits.length, typed).toBeLessThanOrEqual(6);
      expect(hits.filter((h) => h.kind === 'problem').length, typed).toBeLessThanOrEqual(2);
      expect(new Set(hits.map((h) => h.id + h.kind)).size, typed).toBe(hits.length);
    }
  });
});
