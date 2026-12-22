/* check-weeks.mjs — proves the two tools of the page "Women's health" that are not a number chart: the period check
   (src/data/women-bands.ts, periodAnswer) and the week finder (src/lib/week-dates.ts), with every limit's own edges.
   Run from the website folder:  node scripts/check-weeks.mjs   (exits with code 1 if anything is wrong) */
import { PERIOD, PERIOD_ANSWERS, PERIOD_ASKS, PREGNANCY, STOPS, periodAnswer } from '../src/data/women-bands.ts';
import { dayNumber, dayText, daysOf, keyOf, monthsBack, placeOf, rangeText, stopDays, todayOf } from '../src/lib/week-dates.ts';

let bad = 0, n = 0;
const is = (what, got, want) => { n++; const [a, b] = [JSON.stringify(got), JSON.stringify(want)]; if (a !== b) { bad++; console.log(`  FAIL ${what}: ${a}, expected ${b}`); } };

/* ---------- the period check: every single answer ---------- */
const ONE = {
  gapShort: ['book', ['whyShort']], gapUsual: ['usual', ['whyUsual']], gapLong: ['book', ['whyLong']], gapNone: ['test', ['whyNone']],
  daysUsual: ['usual', ['whyUsual']], daysLong: ['book', ['whyDays']], daysBetween: ['week', ['whyBetween']],
  padUsual: ['usual', ['whyUsual']], padFast: ['week', ['whyFast']], padHour: ['hospital', ['whyHour']],
};
is('every answer has its own check', Object.keys(ONE).sort(), PERIOD_ANSWERS.map((a) => a.id).sort());
for (const [id, [timing, why]] of Object.entries(ONE)) is(`period: ${id}`, periodAnswer([id]), { timing, why });
/* mixed: the most urgent decides, and only its own reasons are said, in the questions' order; months without a period keep their pregnancy test */
const MIXED = [
  [[], null],
  [['gapUsual', 'daysUsual', 'padUsual'], ['usual', ['whyUsual']]],
  [['gapNone', 'padFast'], ['week', ['whyFast', 'whyTest']]],
  [['gapShort', 'daysLong'], ['book', ['whyShort', 'whyDays']]],
  [['daysLong', 'gapLong', 'padUsual'], ['book', ['whyLong', 'whyDays']]],
  [['daysBetween', 'padFast'], ['week', ['whyBetween', 'whyFast']]],
  [['gapShort', 'daysBetween', 'padFast'], ['week', ['whyBetween', 'whyFast']]],
  [['gapUsual', 'daysBetween'], ['week', ['whyBetween']]],
  [['gapUsual', 'daysUsual', 'padHour'], ['hospital', ['whyHour']]],
  [['gapShort', 'daysBetween', 'padHour'], ['hospital', ['whyHour']]],
  [['gapUsual', 'daysLong'], ['book', ['whyDays']]],
  [['gapNone', 'daysLong'], ['test', ['whyNone']]],
  [['gapNone', 'daysUsual', 'padUsual'], ['test', ['whyNone']]],
  [['gapNone', 'daysBetween', 'padFast'], ['week', ['whyBetween', 'whyFast', 'whyTest']]],
  [['gapNone', 'padHour'], ['hospital', ['whyHour']]],
  [['nonsense'], null],
];
for (const [chosen, want] of MIXED) is(`period: ${chosen.join(' + ') || 'nothing'}`, periodAnswer(chosen), want && { timing: want[0], why: want[1] });
/* no combination says more than three reasons, and any "hospital now" is never talked down */
const by = PERIOD_ASKS.map((ask) => [null, ...PERIOD_ANSWERS.filter((a) => a.ask === ask).map((a) => a.id)]);
let all = 0;
for (const a of by[0]) for (const b of by[1]) for (const c of by[2]) {
  const chosen = [a, b, c].filter(Boolean), r = periodAnswer(chosen);
  if (!chosen.length) continue;
  all++;
  if (r.why.length > 3 || (c === 'padHour') !== (r.timing === 'hospital')) is(`period: ${chosen.join(' + ')}`, r, 'at most three reasons; hospital only and always with padHour');
}
is('period: every combination was tried', all, 5 * 4 * 4 - 1);
is('period: "usual" stands only at the usual answers', PERIOD_ANSWERS.filter((a) => a.timing === 'usual').map((a) => a.id), ['gapUsual', 'daysUsual', 'padUsual']);
is('period: the hours of a pad leave no hole', [PERIOD.pad.fast[0], PERIOD.pad.fast[1]], [1, PERIOD.pad.usual]);
is('period: the usual gap lies inside the young one', PERIOD.young.from < PERIOD.gap.from && PERIOD.young.to > PERIOD.gap.to, true);

/* ---------- the weeks ---------- */
const WHERE = [
  [0, 'early', 0, 0, null, 0, false], [27, 'early', 3, 6, null, 0, false],
  [28, 'weeks', 4, 0, null, 0, false], [41, 'weeks', 5, 6, null, 0, false],
  [42, 'weeks', 6, 0, 0, 1, false], [62, 'weeks', 8, 6, 0, 1, false], [63, 'weeks', 9, 0, null, 1, true],
  [76, 'weeks', 10, 6, null, 1, true], [77, 'weeks', 11, 0, 1, 2, true], [97, 'weeks', 13, 6, 1, 2, true], [98, 'weeks', 14, 0, null, 2, true],
  [126, 'weeks', 18, 0, 2, 3, true], [146, 'weeks', 20, 6, 2, 3, true], [147, 'weeks', 21, 0, null, 3, true],
  [168, 'weeks', 24, 0, 3, 4, true], [202, 'weeks', 28, 6, 3, 4, true], [203, 'weeks', 29, 0, null, 4, true],
  [210, 'weeks', 30, 0, 4, 5, true], [244, 'weeks', 34, 6, 4, 5, true], [251, 'weeks', 35, 6, null, 5, true],
  [252, 'weeks', 36, 0, 5, null, true], [280, 'weeks', 40, 0, 5, null, true], [286, 'weeks', 40, 6, 5, null, true],
  [287, 'late', 41, 0, null, null, false], [301, 'late', 43, 0, null, null, false],
];
for (const [d, state, weeks, days, now, next, unseen] of WHERE) is(`day ${d}`, placeOf(d), { state, weeks, days, now, next, unseen });
is('the stops as the plan prints them', STOPS.map((_, i) => stopDays(0, i)), [[42, 62], [77, 97], [126, 146], [168, 202], [210, 244], [252, 286]]);

/* the plan's own example: 22 December 2026, a period that began on 17 October */
const today = dayNumber(2026, 12, 22), start = dayNumber(2026, 10, 17), en = (a, b, t = today) => { const r = rangeText(a, b, t, 'en'); return `${r.from} to ${r.to}`; };
is('example: weeks', [placeOf(today - start).weeks, placeOf(today - start).days], [9, 3]);
is('example: due', dayText(start + PREGNANCY.due, today, 'en'), '24 July 2027');
is('example: next stop', en(...stopDays(start, 1)), '2 to 22 January 2027');
is('Hindi due date', dayText(start + PREGNANCY.due, today, 'hi'), '24 जुलाई 2027');

/* dates said as short as they can be */
is('one month, this year', en(dayNumber(2026, 1, 12), dayNumber(2026, 1, 25)), '12 to 25 January');
is('two months, this year', en(dayNumber(2026, 1, 28), dayNumber(2026, 2, 10)), '28 January to 10 February');
is('across the new year', en(dayNumber(2026, 12, 28), dayNumber(2027, 1, 10)), '28 December to 10 January 2027');
is('two months, next year', en(dayNumber(2027, 1, 28), dayNumber(2027, 2, 10)), '28 January to 10 February 2027');
is('from last year into this one', en(dayNumber(2025, 12, 28), dayNumber(2026, 1, 10)), '28 December 2025 to 10 January');

/* the calendar: month ends, leap days, the turn of the year */
is('31 January + 28 days', keyOf(dayNumber(2026, 1, 31) + 28), '2026-02-28');
is('28 February + 1, no leap year', keyOf(dayNumber(2027, 2, 28) + 1), '2027-03-01');
is('28 February + 1, leap year', keyOf(dayNumber(2028, 2, 28) + 1), '2028-02-29');
is('due date over a leap day', keyOf(dayNumber(2027, 9, 1) + 280), '2028-06-07');
is('due date with no leap day', keyOf(dayNumber(2026, 9, 1) + 280), '2027-06-08');
is('a day over the European clock change', dayNumber(2026, 3, 30) - dayNumber(2026, 3, 28), 2);

/* the two lists */
const months = monthsBack(today), inRange = months.flatMap((m) => daysOf(m, today).map((d) => today - dayNumber(m.y, m.m, d)));
is('months, newest first', [months[0], months.at(-1), months.length], [{ y: 2026, m: 12 }, { y: 2026, m: 2 }, 11]);
is('the lists hold every day from today to 301 days ago, once', inRange.sort((a, b) => a - b), Array.from({ length: 302 }, (_, i) => i));
is('this month ends today', daysOf({ y: 2026, m: 12 }, today).at(-1), 22);
is('the oldest month begins where 43 weeks end', daysOf({ y: 2026, m: 2 }, today), [24, 25, 26, 27, 28]);
is('February of a leap year', daysOf({ y: 2028, m: 2 }, dayNumber(2028, 3, 5)).length, 29);
is('September has 30 days', daysOf({ y: 2026, m: 9 }, today).length, 30);
is('early in January the months go back into last year', monthsBack(dayNumber(2027, 1, 3)).slice(0, 3), [{ y: 2027, m: 1 }, { y: 2026, m: 12 }, { y: 2026, m: 11 }]);
for (const day of [dayNumber(2026, 1, 1), dayNumber(2026, 3, 31), dayNumber(2028, 2, 29), dayNumber(2026, 10, 28)]) {
  const list = monthsBack(day).flatMap((m) => daysOf(m, day));
  is(`the lists on ${keyOf(day)}`, [list.length, monthsBack(day).length === 10 || monthsBack(day).length === 11], [302, true]);
}
/* "today" is India's day, wherever the phone thinks it is */
is('23:59 in India', keyOf(todayOf(new Date('2026-12-22T18:29:00Z'))), '2026-12-22');
is('midnight in India', keyOf(todayOf(new Date('2026-12-22T18:30:00Z'))), '2026-12-23');
is('a morning in New York is the evening in India', keyOf(todayOf(new Date('2026-12-22T09:00:00-05:00'))), '2026-12-22');
is('an evening in New York is already tomorrow', keyOf(todayOf(new Date('2026-12-22T20:00:00-05:00'))), '2026-12-23');

console.log(bad ? `${bad} of ${n} checks failed` : `period check and week finder: ${n} checks passed`);
process.exit(bad ? 1 : 0);
