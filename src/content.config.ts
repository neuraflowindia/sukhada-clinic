/* Content collections: the site's data (src/data/*.yaml) and its words (src/content/**.yaml).
   Only src/lib/source/ reads these collections; components get everything from getSiteState (src/lib/site-state.ts).

   Three checks run when the collections load:
   - every data file must match its schema (src/lib/source/schemas.ts);
   - no heading has a sub-line under it (D-046, `subLinesUnderHeadings` in words-check.ts): a `lead`/`sub`/
     `statementTwo`-style key beside a heading key fails every strict run (and the local proof build); `astro dev`
     logs an error and `astro check` warns;
   - every word key of the English files must exist in Hinglish and Hindi. Under `astro dev` a missing key
     falls back to English (listed in the review panel, /_review) and only a warning is logged; `astro check`
     also only warns. Every other run (`astro build`, `astro sync`) FAILS on a missing key, so an English
     sentence can never reach a Hinglish or Hindi page online.
     For a local proof build before the translations exist (chunk 06), WORDS_ENGLISH_FALLBACK=local-proof
     lets the build through with a warning; it is refused on Vercel. */

import { defineCollection } from 'astro:content';
import { glob, type Loader, type LoaderContext } from 'astro/loaders';
import { z } from 'astro/zod';
import { DATA_SCHEMAS } from './lib/source/schemas.ts';
import { compareLanguage, flatten, REQUIRED_EVERYWHERE, splitWordsId, subLinesUnderHeadings, type Flat } from './lib/words-check.ts';
import { LANGS, type Lang } from './lib/types.ts';

type Proc = { argv: string[]; env: Record<string, string | undefined> };
const proc = (globalThis as { process?: Proc }).process;

/** dev (watcher present) and `astro check` only warn; everything else is strict. */
function mode(ctx: LoaderContext): 'dev' | 'check' | 'strict' | 'proof' {
  if (ctx.watcher) return 'dev';
  if (proc?.argv.includes('check')) return 'check';
  if (proc?.env.WORDS_ENGLISH_FALLBACK === 'local-proof' && !proc.env.VERCEL) return 'proof';
  return 'strict';
}

const yamlId = ({ entry }: { entry: string }) => entry.replace(/\.ya?ml$/, '');

/** Wraps the glob loader and runs a check over every loaded entry afterwards. */
function checked(inner: Loader, name: string, check: (entries: Map<string, unknown>, ctx: LoaderContext) => void): Loader {
  return {
    name,
    load: async (ctx) => {
      await inner.load(ctx);
      const entries = new Map<string, unknown>();
      for (const e of ctx.store.values()) entries.set(e.id, e.data);
      check(entries, ctx);
    },
  };
}

function checkData(entries: Map<string, unknown>, ctx: LoaderContext): void {
  for (const [id, data] of entries) {
    const schema = DATA_SCHEMAS[id as keyof typeof DATA_SCHEMAS];
    if (!schema) continue;
    const result = schema.safeParse(data);
    if (!result.success) {
      const message = `src/data/${id}.yaml does not match its shape:\n${z.prettifyError(result.error)}`;
      if (mode(ctx) === 'dev') ctx.logger.error(message);
      else throw new Error(message);
    }
  }
  for (const id of ['practice', 'switches', 'care']) {
    if (!entries.has(id)) throw new Error(`src/data/${id}.yaml is missing.`);
  }
}

function checkWords(entries: Map<string, unknown>, ctx: LoaderContext): void {
  const byNamespace = new Map<string, Partial<Record<Lang, Flat>>>();
  for (const [id, data] of entries) {
    const key = splitWordsId(id);
    if (!key) throw new Error(`src/content/${id}.yaml: the file name must be en, hinglish or hi.`);
    const ns = byNamespace.get(key.namespace) ?? {};
    ns[key.lang] = flatten(data);
    byNamespace.set(key.namespace, ns);
  }
  const problems: string[] = [];
  const requiredProblems: string[] = [];
  const subLineProblems: string[] = [];
  for (const [namespace, files] of byNamespace) {
    if (!files.en) {
      problems.push(`${namespace}: the English file is missing`);
      continue;
    }
    const subLines = subLinesUnderHeadings(namespace, files.en);
    if (subLines.length) subLineProblems.push(`${namespace}: ${subLines.join(', ')}`);
    for (const lang of LANGS.filter((l) => l !== 'en')) {
      const report = compareLanguage(namespace, lang, files.en, files[lang] ?? {});
      if (report.missing.length) problems.push(`${namespace} (${lang}): ${report.missing.length} missing: ${report.missing.join(', ')}`);
      if (report.extra.length) ctx.logger.warn(`${namespace} (${lang}): keys not in English: ${report.extra.join(', ')}`);
      const required = REQUIRED_EVERYWHERE[namespace] ?? [];
      const absent = required.filter((k) => !files[lang]?.[k]);
      if (absent.length) requiredProblems.push(`${namespace} (${lang}): headings or buttons missing: ${absent.join(', ')}`);
    }
    for (const k of REQUIRED_EVERYWHERE[namespace] ?? []) {
      if (!files.en[k]) requiredProblems.push(`${namespace} (en): required key missing: ${k}`);
    }
  }
  const m = mode(ctx);
  if (subLineProblems.length) {
    const message = `A heading stands alone (D-046): these keys are sub-lines under a heading; remove them and the words they show:\n  ${subLineProblems.join('\n  ')}`;
    if (m === 'strict' || m === 'proof') throw new Error(message);
    if (m === 'dev') ctx.logger.error(message);
    else ctx.logger.warn(message);
  }
  if (requiredProblems.length) {
    const message = `Headings and buttons must exist in all three languages:\n  ${requiredProblems.join('\n  ')}`;
    if (m === 'dev') ctx.logger.error(message);
    else throw new Error(message);
  }
  if (problems.length) {
    const message = `Words missing in a language (English is used in their place only under astro dev):\n  ${problems.join('\n  ')}`;
    if (m === 'strict') throw new Error(`${message}\nThe production build stops here: write the missing words first.`);
    if (m === 'proof') ctx.logger.warn(`${message}\nWORDS_ENGLISH_FALLBACK=local-proof: building anyway, for this computer only.`);
    else if (m === 'check') ctx.logger.warn(message);
    else ctx.logger.info(`${problems.length} word files fall back to English under astro dev (see /_review).`);
  }
}

const anyRecord = z.record(z.string(), z.unknown());

const siteData = defineCollection({
  loader: checked(glob({ pattern: '*.yaml', base: './src/data', generateId: yamlId }), 'site-data', checkData),
  schema: anyRecord,
});

const words = defineCollection({
  loader: checked(glob({ pattern: '**/*.yaml', base: './src/content', generateId: yamlId }), 'site-words', checkWords),
  schema: anyRecord,
});

export const collections = { siteData, words };
