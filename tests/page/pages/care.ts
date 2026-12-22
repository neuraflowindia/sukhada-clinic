/* The part "problems" of a doctor's page, as DoctorCare.astro writes it with the cards and the sheet, with its script at work. */
import careFile from '../../../src/components/doctor/DoctorCare.astro?raw';
import cardFile from '../../../src/components/parts/ProblemCard.astro?raw';
import calloutFile from '../../../src/components/home/OrganCallout.astro?raw';
import danger from '../../../src/styles/danger.css?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { asSaidBy } from '../../../src/components/doctor/doctor-words.ts';
import { setupCare } from '../../../src/components/doctor/doctor-care.ts';
import { problemsOf } from '../../../src/lib/problems.ts';
import type { Role } from '../../../src/lib/types.ts';
import { put, size, stylesOf, track } from './helpers.ts';
import { siteAt, type SiteState } from './site.ts';

const css = `${tokens} ${danger} ${stylesOf(cardFile, careFile, calloutFile)} .va-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; }`;
/** a picture: one that comes at once, one that never does */
export const HERE = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E', LOST = 'data:image/png;base64,AAAA';

function careHtml(site: SiteState, role: Role, picture = HERE): string {
  const said = asSaidBy(site, role), list = problemsOf(site, role).map((p) => ({ ...p, pid: `${role}.${p.key}`, uid: `care-${p.key}`, name: site.t(p.name) }));
  const card = (p: (typeof list)[number], uid: string, attrs = ''): string => `<div class="pc ${attrs ? 'pc--standing dcare-panel' : ''}" ${attrs}>${attrs ? `<span class="pc-obj" aria-hidden="true"><picture><img alt="" width="40" height="40" loading="lazy" src="${picture}"></picture></span>` : ''}
    <div class="pc-top"><div class="pc-names"><h3 class="pc-h" id="${uid}-h" tabindex="-1">${p.name}</h3></div></div><p class="pc-about">${said.t(`problems:${p.pid}.about`)}</p></div>`;
  return `<section class="va-section dcare" id="care" data-dcare><div class="dcare-wrap"><h2 class="dcare-title" id="dcare-title">Care</h2><div class="dcare-set" style="--count:${list.length}">
    <div class="dcare-index pc-tint" data-role="${role}"><span class="dcare-tab" aria-hidden="true"></span><ul class="dcare-list" role="list" aria-label="${site.t(`doctor:${role}.care.list`)}" data-dcare-list>${list.map((p, i) => `<li style="--i:${i}"><a class="dcare-row" id="${p.uid}-tab" href="#${p.uid}" data-problem="${p.pid}"${i ? '' : ' data-open'}><span class="dcare-name">${p.name}</span></a></li>`).join('')}</ul></div>
    <div class="dcare-card pc-tint" data-role="${role}"><div class="dcare-panels">${list.map((p, i) => card(p, p.uid, `id="${p.uid}" data-panel="${p.pid}"${i ? '' : ' data-open data-ready'}`)).join('')}</div></div></div></div>
    <div class="oc" data-oc data-state="shut"><span class="oc-lead" aria-hidden="true" data-oc-lead><span class="oc-line"></span><span class="oc-bead"></span></span><dialog class="oc-card pc-tint" id="organ-card" aria-labelledby="oc-h" data-oc-card><span class="oc-paper" data-oc-paper></span><div class="oc-body" data-oc-body></div><div class="oc-foot" data-oc-foot></div><button class="oc-x" type="button" aria-label="${site.t('actions.close')}" data-oc-close>x</button></dialog>
      ${list.map((p) => `<template data-oc-tpl="${p.pid}" data-name="${p.name}" data-organs="" data-role="${role}">${card(p, 'oc')}</template>`).join('')}</div></section>`;
}
export async function start(screen: readonly [number, number], { path = '/', role = 'physician' as Role, picture = HERE } = {}): Promise<HTMLElement> {
  await size(screen);
  track();
  const root = put(careHtml(await siteAt(path), role, picture), css);
  setupCare(root);
  return root;
}
