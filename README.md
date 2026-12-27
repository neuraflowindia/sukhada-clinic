# Sukhada Clinic — the website's code

This folder is the real website. The project folder is the folder that holds `0005-website/`; every location below is
inside this folder (`0005-website/00000-source-code/`) unless it says otherwise.

## Open it on this computer

1. Double-click `open-the-website.cmd` in this folder (in File Explorer).
2. A window opens and starts the website inside Ubuntu (WSL). The first time it gets everything ready, which takes a few minutes.
3. Your web browser opens `http://localhost:4321/` by itself. To stop the website, close that window.

The launcher works out where it is from its own folder, so it keeps working if the project folder is moved or renamed.

## Commands (Ubuntu, in this folder)

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the exact versions in `package-lock.json` |
| `npm run dev` | Runs the site at `http://localhost:4321/` |
| `npm run check` | Type check (`astro check`) |
| `npm run build` | Production build (stops if a word is missing in Hinglish or Hindi) |
| `npm test` | Every test but the walks, with the share of the code they reach (see "Tests") |
| `npm run journeys` | The walks through the finished website |

## What it is built with (versions pinned exactly)

Node 22.23.4 · Astro 7.4.13 in server mode · `@astrojs/vercel` 11.0.22 (every page cached 60 seconds; booking
addresses never cached) · `@astrojs/preact` 6.1.6 with Preact 11.2.0, for the booking panel only (decision D-033) · `yaml` 2.9.1 ·
TypeScript 6.0.3 with `@astrojs/check` 0.9.12. No Tailwind. Nothing is deployed from here yet.

## Where things are

| Folder or file | Holds |
| --- | --- |
| `src/layouts/Base.astro` | The HTML shell of every page: head, link previews and structured data, fonts, styles, the before-first-paint settings, the scripts |
| `src/styles/` | `fonts.css`, `tokens.css` (every value of the look, from the direction board), `base.css`, `finish.css` (cards, glass, buttons), `backgrounds.css` (grain, grid, hatching, bands, engravings, the examination room), `motion.css` (entrances, heading reveal, plates), `i18n.css` (three languages) |
| `src/scripts/` | The engines, wired by `init.ts` through `data-*` attributes (see the top of `init.ts`) |
| `src/lib/`, `src/data/`, `src/content/`, `src/pages/`, `src/templates/` | Site state, switches, routes, the practice's data and the words in three languages, the one route and the page templates |
| `vercel.json` | What the hosting sends to the booking system: its `/api` addresses, and `/company/google-repair`, where an account owner gives or renews a Google permission from a private one-time link. The website has no sign-in, admin or dashboard page; every such address is an unknown page (404) |
| `public/fonts/` | The site's own fonts (subsets, SIL Open Font License 1.1); `fonts-hi.css` is linked only by Hindi pages |
| `public/textures/` | The paper grain tiles (about 4 KB each) |

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Both kinds below; fails under 90% of the lines, branches or functions of `src/` |
| `npx vitest run tests/logic/clock.test.ts` | One file, while working on it |
| `npx vitest run --project logic` | Only the rules, without a browser |
| `npm run journeys` | The walks (`tests/journeys`), on the finished build |

| Folder | What it proves | A new test goes here when |
| --- | --- | --- |
| `tests/logic/` | The rules: the clock in India's time, switches, addresses, words, prices, medical limits, search data, what stops a build. Plain Node, on the real files of `src/data` and `src/content` | it can be asked without a page |
| `tests/logic/pages/` | The drawn pages, from Astro's own server: whatever is switched off, no link, button or line of it is left, and every link leads somewhere | it is about what a page holds for one state of the switches |
| `tests/page/` | The scripts, in a real Chromium: clicks, keys, focus, reduced motion, a hidden tab | a visitor does something and something happens |
| `tests/journeys/` | Whole visits on the finished website | it crosses several pages |

- `tests/logic/helpers.ts` gives a page's state with switches turned and a day chosen: `siteWith(off('booking'), 'hi')`.
- A new switch gets its line in `GONE` (`tests/logic/pages/switched-off.test.ts`): what nobody may find once it is off.
- Every `scripts/check-*.mjs` runs inside `npm test` by itself (`check-scripts.test.ts`); its name is enough.
- No test waits for real time: the clock is faked, in India's time. No file may hold the full place of a folder on a computer
  (`no-full-paths.test.ts`).

## Measuring speed on this computer (test only)

The Vercel adapter's build cannot be served on this computer, so there is a measuring mode. With `MEASURE=1` set,
`astro.config.mjs` uses `@astrojs/node` 11.1.11 (standalone, a pinned development dependency) instead of the Vercel
adapter; nothing else in the build changes. It is never used for a deployment (test-only).

1. `MEASURE=1 npx astro build` (run `npm run images` first if the pictures are not made yet).
2. `HOST=127.0.0.1 PORT=4405 node dist/server/entry.mjs` serves the production build at `http://127.0.0.1:4405/`.
3. The Node adapter does not compress responses (Vercel does), so byte counts and Lighthouse runs go through a small
   compressing proxy in front of it; see `0006-qa/2026-11-19-home-speed/speed-and-weight.md` for how the Home page was
   measured and the results.

Run `npm run build` (without `MEASURE`) afterwards before anything is deployed, so `dist/` holds the Vercel build again.

## Fonts (SIL Open Font License 1.1)

Source Serif 4 (roman and italic), Atkinson Hyperlegible Next, Source Sans 3 (its ten digits only, as "VA Figures"),
Noto Serif Devanagari and Noto Sans Devanagari, from the Google Fonts repository, cut down with fontTools to the
characters and weights the site uses. English and Hinglish pages download about 143 KB of fonts; Hindi pages about 248 KB (measured, whole page).

## Weight and speed (binding)

Only `transform` and `opacity` animate. One shared animation clock sleeps when nothing moves; every effect starts and
stops with what is on the screen, and everything stops while the tab is hidden. Pointer effects exist only for a
mouse or trackpad, and rest still and lit on lighter devices (4 processor cores or fewer, or 4 GB of memory or less)
and when the device asks for less motion. No WebGL. There is never a control to pause or reduce motion.
