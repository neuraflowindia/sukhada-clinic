/* check-hours-and-fees.mjs — the hours and the fees stand twice: the pages print src/data/practice.yaml, a booking follows
   the booking system's settings (appointment-settings/). This fails when the two differ, and names each line.
   Run from the website folder:  node scripts/check-hours-and-fees.mjs   (exits with code 1 if anything differs)
   Another folder in the same shape (a trial copy) can be given:  node scripts/check-hours-and-fees.mjs <folder>
   What it compares: the doctors; each doctor's hours on each weekday; the fee at the clinic, and by video where the practice has one.
   The practice's `to` is the last STARTING time. The booking system's `end` is when the doctor stops working: it offers a time only
   when the whole visit still fits before it (start + length <= end + start_grace_minutes), in steps from `start`, plus the
   `extra_starts` written down. So the first and the last start are worked out here as it works them out, and those are compared.
   What it cannot see: a change made in the control room stands only in the booking system's database until it is written
   into appointment-settings/ too; days off are kept there alone. */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = process.argv[2] ? resolve(process.argv[2]) : join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const doctors = parse(read('src/data/practice.yaml')).doctors;
const settings = JSON.parse(read('appointment-settings/business-settings.json'));
const profiles = JSON.parse(read('appointment-settings/provider-profiles.json'));

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const wrong = [];
let compared = 0;
const same = (what, site, booking) => {
  compared += 1;
  if (site !== booking) wrong.push(`${what}: the website says ${site}, the booking settings say ${booking}`);
};

const list = (names) => [...names].sort().join(', ');
const active = settings.providers.filter((p) => p.status === 'active').map((p) => p.id);
same('doctors', list(Object.keys(doctors)), list(active));
same('doctors with hours', list(Object.keys(doctors)), list(Object.keys(profiles)));

/** the hours of one weekday (0 = Sunday), as one line: from the first start to the last */
const line = (sessions) => sessions.sort().join(' and ') || 'no hours';
const minutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** the first and the last time a visit of this length can start in one stretch of the booking system's hours */
const starts = (h, length) => {
  const last = minutes(h.end) + h.start_grace_minutes - length;
  const all = h.extra_starts.map(minutes).filter((m) => m <= last);
  for (let m = minutes(h.start); m <= last; m += settings.slot_step_minutes) all.push(m);
  return all.length ? `${clock(Math.min(...all))}-${clock(Math.max(...all))}` : 'no start fits';
};
for (const [role, d] of Object.entries(doctors)) {
  const visit = (kind) => settings.services.find((s) => s.id === `${role}-${kind}` && s.enabled);
  const clinic = visit('clinic'), video = visit('video');
  for (const [day, name] of DAYS.entries()) {
    const site = d.sessions.filter((s) => s.days.includes(day)).map((s) => `${s.from}-${s.to}`);
    /* the booking system counts the week from Monday */
    const booking = (profiles[role]?.hours ?? []).filter((h) => (h.weekday + 1) % 7 === day).map((h) => starts(h, clinic?.duration_minutes ?? 0));
    same(`${role}, ${name}, first to last start`, line(site), line(booking));
  }
  const rupees = (service) => (service ? `₹${service.pricing.amount_paise / 100}` : 'no such visit');
  same(`${role}, fee at the clinic`, `₹${d.fee}`, rupees(clinic));
  same(`${role}, fee for a video visit`, d.videoFee === undefined ? 'no such visit' : `₹${d.videoFee}`, rupees(video));
}

for (const w of wrong) console.log(`  FAIL ${w}`);
console.log(wrong.length ? `Hours and fees: ${wrong.length} of ${compared} lines differ. Change both copies together.` : `Hours and fees: all ${compared} lines agree.`);
process.exit(wrong.length ? 1 : 0);
