/* condition.ts — the pieces of a condition page as their .astro files write them (NumberChart, BandRow, PeriodCheck, WeekFinder,
   ConditionProblem, ConditionContents), from the same words, limits and switches. Pictures are left out. */
import { BP, BP_BANDS, BP_HOME, BP_PLACES, BP_SHOWN, SUGAR, SUGAR_BANDS, SUGAR_KINDS, SUGAR_SHOWN, type BpBand, type BpLimits, type Range, type SugarBand } from '../../../src/data/number-bands.ts';
import { PERIOD, PERIOD_ANSWERS, PERIOD_ASKS, STOPS, TIMINGS, type PeriodAnswerId, type Timing } from '../../../src/data/women-bands.ts';
import { MONTH_AT_REST, monthOf } from '../../../src/components/condition/period-month.ts';
import type { Chapter } from '../../../src/lib/condition.ts';
import { callHref, doctorName, telHref } from '../../../src/lib/switches.ts';
import { esc } from './helpers.ts';
import type { SiteState } from './site.ts';

const json = (x: unknown): string => esc(JSON.stringify(x));

/** The tool (which test or where, the scale of ranges, the answer, the instrument) and under it the printed chart (NumberChart, BandRow). */
export function numberChart(site: SiteState, chart: 'sugar' | 'bp', w: string, problem: string, limits?: BpLimits): string {
  const t = (key: string, vars?: Record<string, string>): string => site.t(`${w}.${key}`, vars), own = `problems.${problem}.chart`, uid = `nc-${chart}`, role = w.endsWith(':women') ? 'gynaecologist' : 'physician';
  const some = (key: string): string | undefined => (site.has(`${w}.${own}.${key}`) ? t(`${own}.${key}`) : undefined);
  const num = site.practice.emergency.general, call = site.t('actions.callEmergency', { emergency: num });
  const ACT: Record<string, string> = chart === 'sugar' ? { borderline: 'book', diabetes: 'book', veryHigh: 'call' } : limits ? { high: 'call' } : { low: 'call', high: 'book' };
  const range = ([from, below]: Range, step: number, unit = ''): string => {
    const say = (n: number): string => (step < 1 ? n.toFixed(1) : `${n}`);
    return from === null ? t('chart.under', { n: `${say(below!)}${unit}` }) : below === null ? t('chart.from', { n: `${say(from)}${unit}` }) : t('chart.range', { a: say(from), b: `${say(Math.round((below - step) * 10) / 10)}${unit}` });
  };
  const pair = (limit: BpLimits, band: BpBand): string => { const r = limit[band]!; return `<span>${t('chart.upper', { range: range(r.upper, 1) })}</span>${r.lower ? ` <span>${t(r.join === 'and' ? 'chart.andLower' : 'chart.orLower', { range: range(r.lower, 1) })}</span>` : ''}`; };
  const kinds: string[] = chart === 'sugar' ? [...SUGAR_KINDS] : limits ? [] : [...BP_PLACES];
  const cells = (band: string): Array<[col: string, text: string]> => (chart === 'sugar'
    ? SUGAR_KINDS.map((k) => { const r = SUGAR[band as SugarBand][k]; return [k, r ? range(r, k === 'hba1c' ? 0.1 : 1, k === 'hba1c' ? '%' : '') : '']; })
    : limits ? [['reading', pair(limits, band as BpBand)]] : BP_PLACES.map((k) => [k, pair(k === 'home' ? BP_HOME : BP, band as BpBand)]));
  const rows = (chart === 'sugar' ? SUGAR_BANDS : BP_BANDS.filter((b) => (limits ?? BP)[b])).map((band) => ({
    band, cells: cells(band), name: t(`${own}.${band}`), soon: some(`${band}Soon`), does: some(`${band}Do`), urgent: some(`${band}Urgent`), steps: band === 'low' ? ['low1', 'low2', 'low3'].map(some).filter((x) => x !== undefined) : [],
  }));
  const pairs = Object.fromEntries(Object.entries(BP_SHOWN).map(([band, two]) => [band, two.map(String)]));
  const shows = chart === 'sugar'
    ? Object.fromEntries(SUGAR_KINDS.map((k) => [k, Object.fromEntries(Object.entries(SUGAR_SHOWN[k]).map(([band, n]) => [band, [k === 'hba1c' ? n.toFixed(1) : `${n}`]]))]))
    : Object.fromEntries((kinds.length ? kinds : ['reading']).map((k) => [k, pairs]));
  const first = rows.find((r) => r.band === 'inRange')!;
  const asks = kinds.length ? `<fieldset class="nc-tests" data-nc-tests><legend>${t(`${own}.kinds`)}</legend><div style="--n:${kinds.length}">${kinds.map((k, i) => `<label class="nc-test"><input type="radio" name="${uid}-kind" value="${k}"${i === 0 ? ' checked' : ''} autocomplete="off"><span>${t(`${own}.${k}`)}</span></label>`).join('')}</div></fieldset>` : '';
  const pick = `<fieldset class="nc-pick" data-nc-pick data-of="${kinds[0] ?? ''}"><legend>${t(`${own}.field`)}${chart === 'sugar' ? ' <small data-nc-unit>mg/dL</small>' : `<small class="nc-two">${t('chart.two')}</small>`}</legend><div>${rows.map((r) => `<label class="nc-seg"><input type="radio" name="${uid}-row" value="${r.band}"${r === first ? ' checked' : ''} autocomplete="off">${r.cells.map(([col, text]) => (text ? `<span data-col="${col}">${text}</span>` : '')).join('')}</label>`).join('')}</div></fieldset>`;
  const steps = (r: (typeof rows)[number]): string => (r.steps.length ? `<ol class="nc-steps" role="list">${r.steps.map((x) => `<li>${x}</li>`).join('')}</ol>` : '');
  /* the steps for a low reading, printed beside the notes */
  const low = (r: (typeof rows)[number]): string => `<div class="cnp-measure nc-low"><h4>${t(`${own}.lowNow`, { n: String(SUGAR.low.fasting![1]) })}</h4>${steps(r)}${urgent(r.urgent!)}</div>`;
  const urgent = (says: string): string => `<span class="nc-urgent"><span>${says}</span> <a class="pc-call nc-call" href="${telHref(num)}">${call}</a></span>`;
  const does = (r: (typeof rows)[number]): string => (r.steps.length || r.urgent || r.does ? `<td class="nc-do">${steps(r)}${r.urgent ? urgent(r.urgent) : ''}${r.does ? `<span class="nc-more">${r.does}</span>` : ''}</td>` : '');
  return `<div class="nc nc--${chart} nc--table" data-nc="${chart}" data-shows="${json(shows)}" role="group" aria-labelledby="${uid}-t" tabindex="-1">
    <div class="nc-tool"><h4 class="nc-title" id="${uid}-t">${t(`${own}.title`)}</h4>
      <form class="nc-form" data-nc-form novalidate autocomplete="off">${asks}${pick}<div class="nc-said" role="status" data-nc-out><p class="nc-line"><b>${first.name}${first.soon ? ` <span>${first.soon}</span>` : ''}</b></p></div></form>
      <div class="nc-thing" aria-hidden="true"><span class="nc-screen">${Object.values(shows)[0]!.inRange!.map((n) => `<b data-nc-figure>${n}</b>`).join('')}</span></div>
      <template data-nc-act="book"><a class="btn nc-act" href="/book" data-book>${site.t('actions.book')}</a></template><template data-nc-act="call"><a class="btn nc-act" href="${callHref(site, role)}">${site.t('actions.callTo', { doctor: doctorName(site, role) })}</a></template></div>
    <div class="nc-chart"><details class="nc-all"><summary>${t('chart.all')}</summary><div class="nc-paper" data-nc-paper><span class="nc-face" aria-hidden="true" data-nc-face></span>
      <table role="table"><tbody>${rows.map((r) => `<tr class="nc-row" data-band="${r.band}"${ACT[r.band] ? ` data-act="${ACT[r.band]}"` : ''}><th scope="row" class="nc-name"><b>${r.name}</b>${r.soon ? ` <span class="nc-soon">${r.soon}</span>` : ''}</th>${r.cells.map(([col, text]) => `<td class="nc-num nc-num--${col}" data-col="${col}">${text}</td>`).join('')}${does(r)}</tr>`).join('')}</tbody></table>
      <span class="nc-bead" aria-hidden="true" data-nc-bead></span></div></details></div>
    <div class="nc-notes">${chart === 'sugar' ? low(rows[0]!) : ''}<div class="nc-lines"><p>${t('chart.treated')}</p></div></div></div>`;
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
      <div class="pk-answer" data-pk-answer hidden><p class="pk-out" aria-hidden="true" data-pk-out></p><a class="pc-call pk-call" href="${telHref(num)}" hidden data-pk-call>${site.t('actions.callEmergency', { emergency: num })}</a></div>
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
    <div class="wf-answer" data-wf-answer><p class="wf-out" role="status" data-wf-out data-state="example"><b>${t('example', { time: t('weeksOnly', { w: '8' }), stop: small(stops[0]!.name) })}</b></p><a class="wf-call va-link" href="${callHref(site, 'gynaecologist')}" hidden data-wf-call>${site.t('actions.call')}</a></div></div>
    <div class="wf-main"><table role="table"><tbody>${stops.map((s) => `<tr class="wf-row" data-wf-row${s.lit ? ' data-wf-example data-at="example"' : ''}><th scope="row" class="wf-weeks">${s.weeks}</th><td class="wf-dates" data-wf-dates></td><td class="wf-what"><b>${s.name}</b><span class="wf-tag" hidden data-wf-tag></span><span class="wf-text">${s.what}</span></td></tr>`).join('')}</tbody></table></div></div>`;
}

/** The quiet section under the chapters (LossSection). */
export function lossSection(site: SiteState): string {
  const t = (key: string): string => site.t(`condition:women.loss.${key}`), id = 'pregnancy-loss';
  return `<section class="ls" id="${id}" aria-labelledby="${id}-h" tabindex="-1" data-ls data-cnp><div class="ls-in"><div class="ls-top"><h2 class="t-h1 ls-title" id="${id}-h">${site.rich('condition:women.loss.title').map((x) => x.text).join('')}</h2>
    <button type="button" class="ls-tap" aria-expanded="false" aria-controls="${id}-more" aria-labelledby="${id}-h" data-cnp-tap></button></div>
    <div class="ls-more" id="${id}-more" data-cnp-part><p class="ls-sorry">${t('sorry')}</p><p>${t('body1')}</p></div></div></section>`;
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
