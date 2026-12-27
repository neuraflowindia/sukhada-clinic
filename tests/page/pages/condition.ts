/* condition.ts — the pieces of a condition page as their .astro files write them (NumberChart, BandRow, PeriodCheck, WeekFinder,
   ConditionProblem, ConditionContents), from the same words, limits and switches. Pictures are left out. */
import { BP, BP_BANDS, BP_PLACES, SUGAR_BANDS, SUGAR_KINDS, type BpLimits } from '../../../src/data/number-bands.ts';
import { PERIOD, PERIOD_ANSWERS, PERIOD_ASKS, STOPS, TIMINGS, type PeriodAnswerId, type Timing } from '../../../src/data/women-bands.ts';
import { MONTH_AT_REST, monthOf } from '../../../src/components/condition/period-month.ts';
import type { Chapter } from '../../../src/lib/condition.ts';
import { telHref } from '../../../src/lib/switches.ts';
import { esc } from './helpers.ts';
import type { SiteState } from './site.ts';

const json = (x: unknown): string => esc(JSON.stringify(x));

/** The tool (which test or where, the number, the answer, the instrument) and under it the printed chart (NumberChart, BandRow). */
export function numberChart(site: SiteState, chart: 'sugar' | 'bp', w: string, problem: string, limits?: BpLimits): string {
  const t = (key: string, vars?: Record<string, string>): string => site.t(`${w}.${key}`, vars), own = `problems.${problem}.chart`, uid = `nc-${chart}`;
  const some = (key: string): string | undefined => (site.has(`${w}.${own}.${key}`) ? t(`${own}.${key}`) : undefined);
  const inside = (name: string): string => name.charAt(0).toLocaleLowerCase() + name.slice(1);
  const num = site.practice.emergency.general, call = site.t('actions.callEmergency', { emergency: num });
  const ACT: Record<string, string> = chart === 'sugar' ? { borderline: 'book', diabetes: 'book', veryHigh: 'call' } : limits ? { high: 'call' } : { low: 'call', high: 'book' };
  const rows = (chart === 'sugar' ? SUGAR_BANDS : BP_BANDS.filter((b) => (limits ?? BP)[b])).map((band) => ({
    band, name: t(`${own}.${band}`), soon: some(`${band}Soon`), does: some(`${band}Do`), urgent: some(`${band}Urgent`), steps: band === 'low' ? ['low1', 'low2', 'low3'].map(some).filter((x) => x !== undefined) : [],
  }));
  const kinds = chart === 'sugar' ? [...SUGAR_KINDS] : limits ? [] : [...BP_PLACES], rest = chart === 'sugar' ? { sugar: '96' } : { upper: '118', lower: '76' };
  const say = {
    names: Object.fromEntries(rows.map((r) => [r.band, inside(r.name)])), tests: Object.fromEntries(kinds.map((k) => [k, t(`${own}.${k}`)])), any: some('any') ?? '',
    yours: t('chart.yours', { number: '{number}', band: '{band}' }), check: t('chart.check'), percent: some('percent') ?? '', kinds: kinds.length ? t(`${own}.kinds`) : '', rest, ...(limits && { limits }),
  };
  const field = chart === 'sugar'
    ? `<div class="nc-one"><label for="${uid}-n">${t(`${own}.field`)}</label><span class="nc-field"><input id="${uid}-n" type="text" inputmode="decimal" maxlength="5" data-nc-in="sugar" aria-describedby="${uid}-out"><i data-nc-unit>mg/dL</i></span></div>`
    : `<fieldset class="nc-two"><legend>${t(`${own}.field`)}</legend>${['upper', 'lower'].map((k) => `<div><label for="${uid}-${k}">${t(`${own}.${k}`)}</label><span class="nc-field"><input id="${uid}-${k}" type="text" inputmode="numeric" maxlength="3" data-nc-in="${k}" aria-describedby="${uid}-out"></span></div>`).join('')}</fieldset>`;
  const asks = kinds.length ? `<fieldset class="nc-tests" data-nc-tests><legend>${t(`${own}.kinds`)}</legend><div style="--n:${kinds.length}">${kinds.map((k) => `<label class="nc-test"><input type="radio" name="${uid}-kind" value="${k}" autocomplete="off"><span>${t(`${own}.${k}`)}</span></label>`).join('')}</div></fieldset>` : '';
  const steps = (r: (typeof rows)[number]): string => (r.steps.length ? `<details class="nc-fold"><summary>${some('lowMore')}</summary><ol class="nc-steps" role="list">${r.steps.map((x) => `<li>${x}</li>`).join('')}</ol></details>` : '');
  const does = (r: (typeof rows)[number]): string => (r.steps.length || r.urgent || r.does ? `<td class="nc-do">${steps(r)}${r.urgent ? `<span class="nc-urgent"><span>${r.urgent}</span> <a class="pc-call nc-call" href="${telHref(site, num)}">${call}</a></span>` : ''}${r.does ? `<span class="nc-more">${r.does}</span>` : ''}</td>` : '');
  return `<div class="nc nc--${chart} nc--table" data-nc="${chart}" data-say="${json(say)}" data-rest role="group" aria-labelledby="${uid}-t" tabindex="-1">
    <div class="nc-tool"><h4 class="nc-title" id="${uid}-t">${t(`${own}.title`)}</h4>
      <form class="nc-form" data-nc-form novalidate autocomplete="off">${asks}${field}<div class="nc-said"><div class="nc-out" id="${uid}-out" role="status" data-nc-out></div>
        <p class="nc-rest">${t('chart.example', { number: `${chart === 'sugar' ? `${inside(t(`${own}.fasting`))} ` : ''}${Object.values(rest).join('/')}`, band: inside(t(`${own}.inRange`)) })} <span>${t(`${own}.inRangeSoon`)}</span></p></div></form>
      <div class="nc-thing" aria-hidden="true"><span class="nc-screen">${Object.entries(rest).map(([k, n]) => `<b data-nc-figure="${k}" data-ghost="888">${n}</b>`).join('')}</span></div>
      <template data-nc-act="book"><a class="btn nc-act" href="/book" data-book>${site.t('actions.book')}</a></template><template data-nc-act="call"><a class="btn nc-act" href="${telHref(site)}">${site.t('actions.callClinic')}</a></template></div>
    <div class="nc-chart"><div class="nc-paper" data-nc-paper><span class="nc-face" aria-hidden="true" data-nc-face></span>
      <table role="table"><tbody>${rows.map((r) => `<tr class="nc-row" data-band="${r.band}"${ACT[r.band] ? ` data-act="${ACT[r.band]}"` : ''}><th scope="row" class="nc-name"><b>${r.name}</b>${r.soon ? ` <span class="nc-soon">${r.soon}</span>` : ''}</th>${does(r)}</tr>`).join('')}</tbody></table>
      <span class="nc-bead" aria-hidden="true" data-nc-bead></span></div></div></div>`;
}

export function periodCheck(site: SiteState): string {
  const t = (key: string, vars?: Record<string, string>): string => site.t(`condition:women.problems.periods.check.${key}`, vars), n = String, { gap, pad } = PERIOD, num = site.practice.emergency.general;
  const TEXT: Record<PeriodAnswerId, string> = {
    gapShort: t('gapShort', { n: n(gap.from) }), gapUsual: t('gapUsual', { a: n(gap.from), b: n(gap.to) }), gapLong: t('gapLong', { n: n(gap.to) }), gapNone: t('gapNone', { n: n(PERIOD.none) }),
    daysUsual: t('daysUsual', { n: n(PERIOD.days) }), daysLong: t('daysLong', { n: n(PERIOD.days + 1) }), daysBetween: t('daysBetween'),
    padUsual: t('padUsual', { n: n(pad.usual) }), padFast: t('padFast', { a: n(pad.fast[0]), b: n(pad.fast[1]) }), padHour: t('padHour'),
  };
  const SOON: Record<Timing, string> = { usual: t('usual'), book: t('atBook'), test: t('atTest'), week: t('atWeek'), hospital: t('atHospital') };
  const DO: Record<Timing, string> = { usual: t('doUsual'), book: t('doBook'), test: t('doTest'), week: t('doWeek'), hospital: t('doHospital') };
  const say = { does: Object.fromEntries(TIMINGS.map((x) => [x, DO[x]])), why: Object.fromEntries([...new Set([...PERIOD_ANSWERS.map((a) => a.why), 'whyTest'])].map((k) => [k, t(k, { n: n(k === 'whyDays' ? PERIOD.days : PERIOD.none) })])) };
  return `<div class="pk" data-pk data-say="${json(say)}" role="group" aria-labelledby="pk-t"><div class="pk-side"><div class="dm" aria-hidden="true" data-dm>${monthOf(MONTH_AT_REST).map((s, i) => `<span class="dm-dot"${s ? ` data-s="${s}"` : ''} style="--k:${i % 7}"></span>`).join('')}</div></div>
    <div class="pk-main"><h4 class="pk-title"><span id="pk-t">${t('title')}</span> <span class="pk-tap">${t('tap')}</span></h4><form class="pk-paper" data-pk-form novalidate autocomplete="off">
      ${PERIOD_ASKS.map((ask) => `<fieldset class="pk-ask"><legend class="pk-q">${t(ask)}</legend><div class="pk-answers">${PERIOD_ANSWERS.filter((a) => a.ask === ask).map((a) => `<label class="pk-a" data-timing="${a.timing}"><input type="radio" name="pk-${ask}" value="${a.id}" autocomplete="off"><span>${TEXT[a.id]}</span><small>${SOON[a.timing]}</small></label>`).join('')}</div></fieldset>`).join('')}
      <div class="pk-answer" data-pk-answer hidden><p class="pk-out" aria-hidden="true" data-pk-out></p><a class="pc-call pk-call" href="${telHref(site, num)}" hidden data-pk-call>${site.t('actions.callEmergency', { emergency: num })}</a></div>
      <p class="va-sr" role="status" data-pk-status></p></form></div></div>`;
}

export function weekFinder(site: SiteState): string {
  const t = (key: string, vars?: Record<string, string>): string => site.t(`condition:women.problems.pregnancy.weeks.${key}`, vars);
  const keep = (key: string, ...names: string[]): string => t(key, Object.fromEntries(names.map((k) => [k, `{${k}}`])));
  const small = (name: string): string => name.charAt(0).toLocaleLowerCase('en') + name.slice(1);
  const stops = STOPS.map((s) => ({ ...s, name: t(s.id), what: t(`${s.id}What`), weeks: t('window', { a: String(s.from), b: String(s.to) }), lit: s.id === 's1' }));
  const say = {
    lang: site.lang, stops: stops.map((s) => small(s.name)), dates: keep('dates', 'from', 'to'), weeksDays: keep('weeksDays', 'w', 'd'), weeksDay: keep('weeksDay', 'w'), weeksOnly: keep('weeksOnly', 'w'),
    early: t('early'), earlyNext: keep('earlyNext', 'from', 'to'), you: keep('you', 'time'), now: keep('now', 'stop'), next: keep('next', 'stop'), after: keep('after', 'stop', 'from', 'to'), when: keep('when', 'from', 'to'), due: keep('due', 'due'),
    unseen: t('unseen'), late: t('late'), dayAgain: t('dayAgain'), day: t('day'), month: t('month'), tagNow: t('tagNow'), tagNext: t('tagNext'),
  };
  return `<div class="wf" data-wf data-say="${json(say)}" role="group" aria-labelledby="wf-t"><div class="wf-side"><h4 class="wf-title" id="wf-t">${t('title')}</h4>
    <form class="wf-form" data-wf-form novalidate autocomplete="off"><fieldset class="wf-date"><legend>${t('field')}</legend>${['day', 'month'].map((k) => `<div><label for="wf-${k}">${t(k)}</label><span class="wf-field"><select id="wf-${k}" autocomplete="off" data-wf-in="${k}"><option value="">${t(k)}</option></select></span></div>`).join('')}</fieldset></form>
    <div class="wf-thing" aria-hidden="true"><svg class="ww" style="--n:56" viewBox="-196 -196 392 392"><text class="ww-big" y="14">8</text><text class="ww-small" y="45">${t('weeksWord')}</text></svg></div>
    <div class="wf-answer" data-wf-answer><p class="wf-out" role="status" data-wf-out data-state="example"><b>${t('example', { time: t('weeksOnly', { w: '8' }), stop: small(stops[0]!.name) })}</b></p><a class="wf-call va-link" href="${telHref(site)}" hidden data-wf-call>${site.t('actions.call')}</a></div></div>
    <div class="wf-main"><table role="table"><tbody>${stops.map((s) => `<tr class="wf-row" data-wf-row${s.lit ? ' data-wf-example data-at="example"' : ''}><th scope="row" class="wf-weeks">${s.weeks}</th><td class="wf-dates" data-wf-dates></td><td class="wf-what"><b>${s.name}</b><span class="wf-tag" hidden data-wf-tag></span><span class="wf-text">${s.what}</span></td></tr>`).join('')}</tbody></table></div></div>`;
}

/** The body of the page: the list that follows the reader, then every problem. `more`: what stands inside a problem. */
export function conditionBody(site: SiteState, w: string, chapters: Chapter[], more: (id: string) => string): string {
  const label = site.t(`${w}.contents.label`);
  return `<div class="cn-body" data-cn-body style="position:relative">
    <div class="cnc"><nav class="cnc-nav" aria-label="${label}" data-cnc><button type="button" class="cnc-bar" aria-expanded="false" aria-controls="cnc-list" data-cnc-bar><span class="va-sr" hidden>${label}: </span><b data-cnc-now>${label}</b></button>
      <div class="cnc-list" id="cnc-list" data-cnc-list><span class="cnc-face" aria-hidden="true" data-cnc-face></span>${chapters.map((c) => `<div class="cnc-group"><p id="cnc-${c.id}">${site.t(`${w}.chapters.${c.id}`)}</p><ul role="list">${c.sections.map((x) => `<li><a href="#${x.id}" data-cnc-to="${x.id}">${site.t(x.name)}</a></li>`).join('')}</ul></div>`).join('')}</div></nav></div>
    ${chapters.map((c) => `<section class="cn-chapter" aria-labelledby="cn-${c.id}"><div class="cn-col"><h2 id="cn-${c.id}">${site.t(`${w}.chapters.${c.id}`)}</h2>${c.sections.map((s) => `
      <article class="cnp" id="${s.id}" aria-labelledby="${s.id}-h" tabindex="-1" data-cnp><div class="cnp-top"><div class="cnp-words"><h3 class="cnp-h" id="${s.id}-h">${site.t(s.name)}</h3><p class="cnp-line" id="${s.id}-l">${site.t(`${w}.problems.${s.key}.row`)}</p>
        <div class="cnp-about" data-cnp-part><p>${site.t(`problems:${s.role}.${s.key}.about`)}</p></div></div><button type="button" class="cnp-tap" aria-expanded="false" aria-controls="${s.id}-more" aria-labelledby="${s.id}-h" aria-describedby="${s.id}-l" data-cnp-tap></button></div>
        <div class="cnp-more" id="${s.id}-more" data-cnp-part>${more(s.id)}</div></article>`).join('')}</div></section>`).join('')}</div>`;
}
