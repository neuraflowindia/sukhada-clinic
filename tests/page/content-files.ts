/* content-files.ts — Astro's content reader for tests: the same two calls (`astro:content`), answered from the real files. */
import { parse } from 'yaml';

const DATA = import.meta.glob<string>('../../src/data/*.yaml', { query: '?raw', import: 'default', eager: true });
const WORDS = import.meta.glob<string>('../../src/content/**/*.yaml', { query: '?raw', import: 'default', eager: true });

/* each file is parsed once; every caller gets a copy of its own */
const parsed = new Map<string, unknown>();
function read(text: string): unknown {
  if (!parsed.has(text)) parsed.set(text, parse(text));
  return structuredClone(parsed.get(text));
}

export async function getEntry(_collection: string, id: string): Promise<{ id: string; data: unknown } | undefined> {
  const text = DATA[`../../src/data/${id}.yaml`];
  return text === undefined ? undefined : { id, data: read(text) };
}
export async function getCollection(_collection: string): Promise<Array<{ id: string; data: unknown }>> {
  return Object.entries(WORDS).map(([file, text]) => ({ id: file.replace('../../src/content/', '').replace('.yaml', ''), data: read(text) }));
}
