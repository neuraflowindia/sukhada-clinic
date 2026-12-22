import { readFile } from 'node:fs/promises';
import { transformWithOxc, type Plugin } from 'vite';

/** Serves the <script> of an .astro component by itself: `/src/…/HeroBody.astro?page-script`. A page test can then start
    a component exactly as its page does, glue included. */
export const pageScript = (): Plugin => ({
  name: 'page-script',
  enforce: 'pre',
  async load(id) {
    const [file, query] = id.split('?');
    if (!file?.endsWith('.astro') || !query?.startsWith('page-script')) return null;
    const code = (await readFile(file, 'utf8')).match(/<script>([\s\S]*?)<\/script>/)?.[1];
    if (!code) throw new Error(`${file} has no page script`);
    return transformWithOxc(code, `${file}.ts`);
  },
});
