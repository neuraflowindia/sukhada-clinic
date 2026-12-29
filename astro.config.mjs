// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import preact from '@astrojs/preact';
import node from '@astrojs/node';

// Test-only measuring mode: `MEASURE=1 npx astro build` swaps the Vercel adapter for the Node
// adapter (standalone) so the production build can be served on this computer for speed and weight measurements
// (`node dist/server/entry.mjs`). Never used for a deployment; everything else in the build is identical.
const measuring = process.env.MEASURE === '1';

// The whole site is drawn by the server (the routes in src/pages, all opened by src/lib/open-page.ts).
// On Vercel every page is cached for 60 seconds (ISR), so a switch changed by the practice shows within
// about a minute without a rebuild. The booking pages, "My booking" (lib/page-headers.ts keeps the same list) and the
// site's own endpoints are never cached. `npm run dev` runs it on this computer.
export default defineConfig({
  output: 'server',
  adapter: measuring
    ? node({ mode: 'standalone' })
    : vercel({
        isr: {
          expiration: 60,
          exclude: [/^\/(?:hinglish\/|hi\/)?(?:book|my-booking)(?:\/|$)/, /^\/api\//, /^\/500\/?$/],
        },
      }),
  // Preact (with its React-compatible layer) only for the booking panel, imported on the visitor's first sign of
  // intent (pointer down or focus on a Book control; src/components/parts/booking/loader.ts). Decision D-033.
  integrations: [preact({ compat: true })],
  // The owner opens the site with `npm run dev`; Astro's developer toolbar stays off so the page looks finished.
  devToolbar: { enabled: false },
  build: {
    inlineStylesheets: 'auto',
  },
  // Older iPhones (iOS 15.4 to 16.3) do not know `(width <= 720px)`; written the old way, they get the
  // phone's layout too. Scripts keep the usual target.
  vite: { build: { cssTarget: ['chrome103', 'edge103', 'firefox104', 'safari15.4'] } },
  server: {
    port: 4321,
  },
});
