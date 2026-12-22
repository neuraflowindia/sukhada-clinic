/* The parts of the emergency page its script works with, as Calls, Elsewhere, CalmDay and EmergencyBar write them. */
import emergency from '../../../src/components/emergency/emergency.css?raw';
import danger from '../../../src/styles/danger.css?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { FIND_ID, hospitalHref } from '../../../src/components/emergency/signs.ts';
import { telHref } from '../../../src/lib/switches.ts';
import { put } from './helpers.ts';
import type { SiteState } from './site.ts';

export function putEmergency(site: SiteState): void {
  const { general, ambulance } = site.practice.emergency, s = site.switches, t = (k: string): string => site.t(`emergency:${k}`);
  const live = s.openNow !== false && site.clock.live, clinic = !!s.call && live, open = clinic && site.clock.open;
  const states = !s.call ? ['noCall'] : live ? ['open', 'closed'] : ['both'], now = !s.call ? 'noCall' : live ? (open ? 'open' : 'closed') : 'both';
  const when = (state: string): string => (state === 'open' ? ' data-em-open="true"' : state === 'closed' ? ' data-em-open="false"' : '');
  const map = `<a class="va-btn em-to-map" href="${hospitalHref(site)}" target="_blank" rel="noopener">${t('head.hospital')}</a>`;
  put(`<main><div class="em-in em-head"><h1 class="em-title">${t('head.any')}</h1><div class="em-calls" data-em-calls>
      <a class="em-plate em-plate--any" href="${telHref(site, general)}"><span class="em-word">${t('head.any')}</span><span class="em-fig">${general}</span></a>
      <a class="em-plate em-plate--ambulance" href="${telHref(site, ambulance)}"><span class="em-word">${t('head.ambulance')}</span><span class="em-fig">${ambulance}</span></a></div></div>
    <div style="height:2500px" id="${FIND_ID}"></div>
    ${states.map((state) => `<div class="em-answer"${when(state)}${state === now ? '' : ' hidden'}>${state === 'open' || state === 'both' ? `<a class="va-btn em-to-clinic" href="${telHref(site)}">${site.t('actions.callClinic')}</a>` : ''}${state === 'open' ? '' : map}</div>`).join('')}
    <button type="button" class="va-btn em-print" data-em-print>${t('calm.print')}</button></main>
    <footer class="sf-foot" style="min-height:300px"></footer>
    <nav class="em-bar" aria-label="${site.t('nav.emergencyPage')}" data-em-bar><div class="em-bar-in">
      <a class="em-b em-b--any" href="${telHref(site, general)}" aria-label="${site.t('actions.callEmergency')}"><b>${general}</b></a>
      <a class="em-b em-b--ambulance" href="${telHref(site, ambulance)}" aria-label="${site.t('actions.callAmbulance')}"><b>${ambulance}</b></a>
      ${clinic ? `<a class="em-b" href="${telHref(site)}" aria-label="${site.t('actions.callClinic')}" data-em-open="true"${open ? '' : ' hidden'}><span>${t('bar.clinic')}</span></a>` : ''}
      <a class="em-b" href="${hospitalHref(site)}" target="_blank" rel="noopener" aria-label="${t('head.hospital')}"${clinic ? ' data-em-open="false"' : ''}${open ? ' hidden' : ''}><span>${t('bar.hospital')}</span></a>
      <a class="em-b em-b--all" href="#${FIND_ID}"><span>${t('bar.all')}</span></a></div></nav>
    <script type="application/json" data-clock-input>${JSON.stringify(site.clockPayload).replaceAll('<', '\\u003c')}</script>`, `${tokens} ${danger} ${emergency} [hidden] { display: none !important; }`);
}
