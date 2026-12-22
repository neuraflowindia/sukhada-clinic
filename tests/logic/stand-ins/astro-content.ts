/* Stands in for Astro's `astro:content` (vitest.config.ts): getEntry and getCollection read what the loaders of the real
   src/content.config.ts load from the real YAML files, with every check of that file, as a finished build does.
   `load()` runs one collection by hand, for the tests of those checks. */
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { Loader, LoaderContext } from 'astro/loaders';
import { parse } from 'yaml';

interface Entry { id: string; data: Record<string, unknown> }
interface Collection { loader: Loader }

export const defineCollection = (collection: Collection): Collection => collection;

/** What the loader said while it ran, and what it loaded. */
export interface Loaded { entries: Map<string, Entry>; warnings: string[]; errors: string[] }

/** Runs a collection's loader over the files below `root` (the website's folder, or a changed copy of it). */
export async function load(collection: Collection, root = process.cwd(), more: { watcher?: LoaderContext['watcher'] } = {}): Promise<Loaded> {
  const entries = new Map<string, Entry>();
  const said = { warnings: [] as string[], errors: [] as string[] };
  const base = pathToFileURL(`${root}/`);
  await collection.loader.load({
    collection: 'files',
    config: { root: base, srcDir: new URL('src/', base) },
    store: { get: (id: string) => entries.get(id), set: (e: Entry) => entries.set(e.id, e), keys: () => entries.keys(), values: () => entries.values(), delete: (id: string) => entries.delete(id) },
    logger: { info() {}, debug() {}, warn: (m: string) => said.warnings.push(m), error: (m: string) => said.errors.push(m) },
    parseData: async ({ data }: { data: unknown }) => data,
    generateDigest: (text: string) => createHash('sha1').update(text).digest('hex'),
    entryTypes: new Map([['.yaml', { getEntryInfo: ({ contents }: { contents: string }) => ({ data: parse(contents) ?? {}, body: '' }) }]]),
    ...more,
  } as unknown as LoaderContext);
  return { entries, ...said };
}

const loaded = new Map<string, Promise<Loaded>>();
async function entriesOf(name: string): Promise<Map<string, Entry>> {
  const { collections } = (await import('../../../src/content.config.ts')) as unknown as { collections: Record<string, Collection> };
  if (!loaded.has(name)) loaded.set(name, load(collections[name]!));
  return (await loaded.get(name)!).entries;
}

export const getEntry = async (collection: string, id: string): Promise<Entry | undefined> => (await entriesOf(collection)).get(id);
export const getCollection = async (collection: string): Promise<Entry[]> => [...(await entriesOf(collection)).values()];
