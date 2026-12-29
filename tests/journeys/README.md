# The journeys

The finished website, walked like a visitor: a laptop (1920 × 1080) and a phone (393 × 660, with a finger).

    npm run journeys                                   everything; about fifteen minutes on four cores
    npm run journeys -- patient                        one file, by a part of its name
    npm run journeys -- --project=phone -g "article"   one size, one promise by its words

| File | What it promises |
|---|---|
| `every-address.spec.ts` | every page in three languages opens whole: links, pictures, words, widths; wrong and old addresses |
| `accessibility.spec.ts` | every page kind against WCAG 2.2 A and AA, day and night, English and Hindi |
| `patient.spec.ts` | what a patient comes to do: a doctor, a problem, an article, a sugar reading, a question, printing, no JavaScript, less motion |
| `condition.spec.ts` | internal medicine and women's health: one Book a group with nothing lost, the weeks dial, the doctor's week, the instruments on the tray leading to their tools, a BP at home and at a clinic |
| `layout.spec.ts` | what one browser or a narrow phone lays out differently: the hours inside their bars, the cards of the danger signs, the things on the desk and the tray, the clinic's name round its stamp, the menu's title |
| `booking.spec.ts`, `my-booking.spec.ts` | real bookings on a private copy of the booking system |

**What it needs.** The packages of `npm ci` and Playwright's Chromium. The website is built and started on port 4530; one that already
answers there is used as it stands, so stop it after a change to the site. `JOURNEYS_PORT` moves everything to other ports,
`JOURNEYS_WORKERS` sets how many run side by side (4).

**The bookings** also need Docker and Python 3.12 or later. Each worker starts `booking-system/system.py`: an empty PostgreSQL in a
container with no network, the sealed `appointment-system`, the practice's own `appointment-settings`, and keys made up at start.
It sends nothing to anybody, and is removed at the end. The first run puts the packages of `requirements.txt` into
`node_modules/.cache/`; `BOOKING_PYTHON` names a Python that already has them. Without Docker these journeys are listed as skipped,
with one line that says so, never as passed.

## The other browsers

The same journeys in Safari's engine (WebKit) and in Firefox, at the same two sizes. The browsers run in Playwright's own container, so
nothing is installed; its version must be the one of `@playwright/test` in `package.json` (now 1.63.0).

    docker run -d --name browsers --network host --ipc=host --init -v "$PWD/node_modules:/pw/node_modules:ro" \
      mcr.microsoft.com/playwright:v1.63.0-noble node /pw/node_modules/playwright/cli.js run-server --port 4540 --host 127.0.0.1
    npx playwright test -c playwright.browsers.config.ts --trace off                            everything; about half an hour on four cores
    npx playwright test -c playwright.browsers.config.ts --trace off --project=safari-phone     one browser and size
    docker rm -f browsers

Projects: `safari-laptop`, `safari-phone`, `firefox-laptop`, `firefox-phone`. `BROWSERS_AT` names another place the browsers answer at.

- Safari's engine keeps no secure cookie over plain http, so its bookings run over https, with a certificate made for the run.
- Firefox can't imitate a phone's page scaling: `firefox-phone` is a narrow window with a finger.
- This is Safari's engine on Linux, not Safari. It draws no glass blur, and it shows nothing of a real iPhone's speed, its bars that
  come and go, its keyboard, its edges or its own way of printing. Those need a real phone: `0006-qa/2026-12-27-other-browsers/README.md`.

## Good to know

A list of addresses, words or facts is never typed here: `site.ts` reads them from the files the site is made of.
To look into a failure, run that one test with `--trace on`.
