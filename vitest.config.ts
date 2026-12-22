import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { playwright } from '@vitest/browser-playwright';
import { pageScript } from './tests/page/page-script.ts';

// Two kinds of tests, one coverage figure:
//   tests/logic  rules without a page (clock, switches, words, addresses, the booking helpers): plain Node
//   tests/page   everything that touches a page (scripts of the components, the booking panel): a real Chromium
// The finished website itself is walked by `npm run journeys` (tests/journeys, playwright.config.ts).
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      reporter: ['text-summary', 'json-summary', 'text'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 90 },
    },
    projects: [
      {
        extends: true,
        // Astro's own names exist only while Astro runs. The content reader is replaced by a plain one that runs the real
        // src/content.config.ts on the real files; the other name is Astro's own module by its real address.
        resolve: {
          alias: {
            'astro:content': fileURLToPath(new URL('tests/logic/stand-ins/astro-content.ts', import.meta.url)),
            'astro:middleware': 'astro/virtual-modules/middleware.js',
          },
        },
        // these read every word of the site; on a busy computer that takes longer than five seconds
        test: { name: 'logic', include: ['tests/logic/**/*.test.ts'], environment: 'node', testTimeout: 60_000, hookTimeout: 60_000 },
      },
      {
        extends: true,
        plugins: [preact(), pageScript()],
        // the site's real words and data in the browser; a package found late would reload a running test
        resolve: { alias: { 'astro:content': fileURLToPath(new URL('tests/page/content-files.ts', import.meta.url)) } },
        optimizeDeps: { include: ['yaml', 'astro/zod', 'preact/hooks'] },
        test: {
          name: 'page',
          include: ['tests/page/**/*.test.{ts,tsx}'],
          browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }], screenshotFailures: false },
        },
      },
    ],
  },
});
