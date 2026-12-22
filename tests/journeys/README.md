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
| `booking.spec.ts`, `my-booking.spec.ts` | real bookings on a private copy of the booking system |

**What it needs.** The packages of `npm ci` and Playwright's Chromium. The website is built and started on port 4530; one that already
answers there is used as it stands, so stop it after a change to the site. `JOURNEYS_PORT` moves everything to other ports,
`JOURNEYS_WORKERS` sets how many run side by side (4).

**The bookings** also need Docker and Python 3.12 or later. Each worker starts `booking-system/system.py`: an empty PostgreSQL in a
container with no network, the sealed `appointment-system`, the practice's own `appointment-settings`, and keys made up at start.
It sends nothing to anybody, and is removed at the end. The first run puts the packages of `requirements.txt` into
`node_modules/.cache/`; `BOOKING_PYTHON` names a Python that already has them. Without Docker these journeys are listed as skipped,
with one line that says so, never as passed.

A list of addresses, words or facts is never typed here: `site.ts` reads them from the files the site is made of.
To look into a failure, run that one test with `--trace on`.
