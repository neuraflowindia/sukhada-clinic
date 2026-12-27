/* frame.ts — what stands around every page, as SiteFrame, SiteHeader, DoorMenu, LanguageSwitch, MenuSheet, NoticeStrip and
   DisplaySettings write it: only what parts.ts works with, from the site's own words. Pictures and marks are left out. */
import headerFile from '../../../src/components/parts/SiteHeader.astro?raw';
import langFile from '../../../src/components/parts/LanguageSwitch.astro?raw';
import sheetFile from '../../../src/components/parts/MenuSheet.astro?raw';
import noticeFile from '../../../src/components/parts/NoticeStrip.astro?raw';
import sizeFile from '../../../src/components/parts/DisplaySettings.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { carePagesFor } from '../../../src/lib/content.ts';
import { LANG_META } from '../../../src/lib/i18n.ts';
import { doctorName, shownRoles } from '../../../src/lib/switches.ts';
import { DOOR_OF_ROLE, type Lang } from '../../../src/lib/types.ts';
import { stylesOf } from './helpers.ts';
import type { SiteState } from './site.ts';

export const FRAME_CSS = `${tokens} ${stylesOf(headerFile, langFile, sheetFile, noticeFile, sizeFile)} .va-skip { position: absolute; } .va-btn { position: relative; }`;
const lazy = (html: string): string => `<template data-sf-lazy>${html}</template><noscript>${html}</noscript>`;

/** `old`: a browser without invoker buttons and closedby (it does not know those attributes). */
export function frameHtml(site: SiteState, main: string, { old = false } = {}): string {
  const { t, lang } = site, path = (key: string): string => site.routes.path(key, lang);
  const doors = shownRoles(site).map((r) => ({ id: DOOR_OF_ROLE[r], who: doctorName(site, r), door: site.care.doors.find((d) => d.id === DOOR_OF_ROLE[r])! }));
  const alternates = site.routes.alternates(site.englishPath);
  const langs = (Object.keys(alternates) as Lang[]).map((l) => ({ l, href: alternates[l]!, html: LANG_META[l].htmlLang, label: LANG_META[l].label, now: l === site.lang ? ' aria-current="page"' : '' }));
  const command = (what: string): string => (old ? '' : ` commandfor="sf-menu" command="${what}"`);
  const size = (attr: string, name: string, label: string): string => `<button class="sf-sw-i" type="button" data-text-size-set="${attr}" aria-pressed="false" aria-label="${name}">${label}</button>`;
  const links = (id: string): string => carePagesFor(site, id as never).map((p) => `<li><a href="${path(`care:${p.id}`)}">${p.menu[lang]}</a></li>`).join('');
  const notice = site.clock.notices.join(' ');
  return `<div class="frame"><a class="va-skip" href="#main">${t('nav.skip')}</a><span class="sf-sentinel" style="position:absolute;top:0;height:1px;width:1px" aria-hidden="true" data-sf-sentinel></span>
  <header class="sf-head" id="sf-head" data-sf-head><div class="sf-head-bar"><span class="sf-head-plate sf-head-plate--paper"></span><span class="sf-head-plate sf-head-plate--glass"></span><div class="sf-head-in">
    <a class="va-brand sf-brand" href="${path('home')}">${site.practice.clinic.name[lang]}</a>
    <nav class="sf-nav" aria-label="${t('nav.main')}" data-sf-nav><span class="sf-lens" aria-hidden="true" data-sf-lens></span><ul class="sf-nav-list" role="list">
      ${doors.map(({ id, who, door }) => `<li><button class="sf-nav-i" type="button" popovertarget="sf-door-${id}"><span>${door.menu[lang]}</span></button>
        <div class="sf-pop sf-door" id="sf-door-${id}" popover aria-label="${door.title[lang]}">${lazy(`<div class="sf-door-grid"><ul class="sf-door-links">${links(id)}</ul><a class="sf-door-all" href="${path(`door:${id}`)}">${t('nav.everythingDoctor', { doctor: who })}</a></div>`)}</div></li>`).join('')}
      <li><a class="sf-nav-i" href="${path('doctors')}">${t('nav.ourDoctors')}</a></li><li><a class="sf-nav-i" href="#timings">${t('nav.timings')}</a></li><li><a class="sf-nav-i" href="${path('visit')}">${t('nav.visitUs')}</a></li></ul></nav>
    <div class="sf-head-end"><div class="sf-switches">
      <nav class="sf-sw sf-lang" aria-label="${t('nav.language')}"><ul role="list">${langs.map((x) => `<li><a class="sf-sw-i" href="${x.href}" hreflang="${x.html}" aria-label="${x.label}"${x.now}>${x.l}</a></li>`).join('')}</ul></nav>
      <button class="sf-lang-one" type="button" popovertarget="sf-langs" aria-label="${t('nav.language')}: ${LANG_META[lang].label}"><span>${lang}</span></button>
      <div class="sf-pop sf-langs" id="sf-langs" popover role="navigation" aria-label="${t('nav.language')}"><ul role="list">${langs.map((x) => `<li><a href="${x.href}" hreflang="${x.html}" lang="${x.html}"${x.now}><span>${x.label}</span></a></li>`).join('')}</ul></div>
      <button class="sf-one sf-one--size" type="button" role="switch" aria-checked="false" aria-label="${t('display.textLarge')}" data-text-size-toggle><span>A+</span></button></div>
      <button class="va-btn sf-menu-btn" type="button"${command('show-modal')} aria-haspopup="dialog" data-sf-menu-open><span class="vb-label">${t('nav.menu')}</span></button></div>
  </div></div></header>
  ${notice ? `<div class="sf-notice" id="sf-notice" data-notice="n1" role="note"><div class="sf-notice-in"><p class="sf-notice-t">${notice}</p><button class="sf-notice-x" type="button" aria-label="${t('notice.close')}" data-notice-close>x</button></div></div>` : ''}
  <main id="main" class="sf-main" tabindex="-1">${main}</main><footer style="height:900px">.</footer>
  <dialog class="sf-sheet" id="sf-menu" aria-labelledby="sf-menu-h"${old ? '' : ' closedby="any"'} data-sf-sheet><div class="sf-sheet-panel"><div class="sf-sheet-head"><h2 class="sf-sheet-h" id="sf-menu-h" tabindex="-1" autofocus>${t('nav.menu')}</h2><button class="sf-sheet-x" type="button"${command('close')} aria-label="${t('nav.closeMenu')}" data-sf-sheet-close>x</button></div>
    <div class="sf-sheet-body" data-sf-sheet-body>${lazy(`<div class="sf-disp-size">${size('normal', t('display.textNormal'), 'A')}${size('large', t('display.textLarge'), 'A+')}</div><a class="sf-sheet-sos-link" href="${path('emergency')}">${t('nav.emergencyPage')}</a>
      <nav aria-label="${t('nav.main')}">${doors.map((d) => `<details class="sf-sheet-door" name="sf-door"><summary>${d.door.menu[lang]}</summary><ul class="sf-sheet-sub">${links(d.id)}</ul></details>`).join('')}<ul class="sf-sheet-links"><li><a href="#timings">${t('nav.timings')}</a></li><li><a href="${path('questions')}">${t('nav.questions')}</a></li></ul></nav>`)}</div></div></dialog></div>`;
}

/** a page: an opening without a name, two sections, a dark band without a name, a thin line, a last section */
export const MAIN = `<section class="opening" style="height:700px">Opening</section><section id="doctors" style="height:900px"><h2>Doctors</h2></section><section id="timings" style="height:900px"><h2>Timings</h2></section>
  <hr style="height:2px;margin:0"><section class="band--deep" style="height:800px">Band</section><section id="fees" style="height:900px"><h2>Fees</h2></section>`;
