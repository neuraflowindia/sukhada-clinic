/* The source layer: the only code that reads the site's data and word files.
   Today it reads the YAML files in src/data/ and src/content/ through the content collections
   (src/content.config.ts). Chunk 06 replaces only this layer (the website's settings online) and chunk 07
   adds the booking engine's public read; nothing above it changes. */

import { getCollection, getEntry } from 'astro:content';
import type { Care, Lang, Practice } from '../types.ts';
import { splitWordsId } from '../words-check.ts';
import { articlesSchema, type Article } from './articles.ts';
import { checkupsSchema, type CheckupsFile } from './checkups.ts';
import { questionGroupsSchema, type QuestionGroups } from './question-groups.ts';
import { toCare, toPractice, toSwitchCatalogue, type SwitchCatalogue } from './convert.ts';

export type { SwitchCatalogue } from './convert.ts';

async function dataFile(id: string): Promise<unknown> {
  const entry = await getEntry('siteData', id);
  if (!entry) throw new Error(`src/data/${id}.yaml is missing`);
  return entry.data;
}

export async function readPractice(): Promise<Practice> {
  return toPractice(await dataFile('practice'));
}

export async function readSwitchCatalogue(): Promise<SwitchCatalogue> {
  return toSwitchCatalogue(await dataFile('switches'));
}

export async function readCare(): Promise<Care> {
  return toCare(await dataFile('care'));
}

/** plates.yaml (owned by the plates stream), as written; an empty object until it exists. */
export async function readPlates(): Promise<Record<string, unknown>> {
  const entry = await getEntry('siteData', 'plates');
  return (entry?.data as Record<string, unknown> | undefined) ?? {};
}

/** articles.yaml: the health library's articles in their order; none until the file exists. */
export async function readArticles(): Promise<Article[]> {
  const entry = await getEntry('siteData', 'articles');
  return entry ? articlesSchema.parse(entry.data).articles : [];
}

/** checkups.yaml: the check-ups page's prices and contents; null until the file exists. */
export async function readCheckups(): Promise<CheckupsFile | null> {
  const entry = await getEntry('siteData', 'checkups');
  return entry ? checkupsSchema.parse(entry.data) : null;
}

/** question-groups.yaml: the groups of /questions and the words its find box looks in. */
export async function readQuestionGroups(): Promise<QuestionGroups> {
  return questionGroupsSchema.parse(await dataFile('question-groups'));
}

/** Every word file, nested as written: bundles[namespace][lang]. Namespaces: words, finder, questions, home, … */
export type WordBundles = Record<string, Partial<Record<Lang, unknown>>>;

export async function readWordBundles(): Promise<WordBundles> {
  const entries = await getCollection('words');
  const bundles: WordBundles = {};
  for (const e of entries) {
    const key = splitWordsId(e.id);
    if (!key) continue;
    (bundles[key.namespace] ??= {})[key.lang] = e.data;
  }
  return bundles;
}
