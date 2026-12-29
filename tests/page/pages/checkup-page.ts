/* checkup-page.ts — the check-ups page's choices, trays and sheets as CheckupHead, CheckupTray and CheckupSheet write them, with
   the header's and the phone bar's Book beside them, and the vaccines' three buttons as Vaccines writes them. Pictures are left out. */
import head from '../../../src/components/checkups/CheckupHead.astro?raw';
import sheet from '../../../src/components/checkups/CheckupSheet.astro?raw';
import trayFile from '../../../src/components/checkups/CheckupTray.astro?raw';
import vaccinesFile from '../../../src/components/checkups/Vaccines.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { bookWay, checkups, titleKey, vaccines, type Checkup } from '../../../src/lib/checkups.ts';
import { bookControl } from '../../../src/lib/switches.ts';
import { esc, put, stylesOf } from './helpers.ts';
import type { SiteState } from './site.ts';

/** the four check-ups and their prices are off in the control room: these tests switch them on */
export const ON = { packages: true, testPrices: true, 'booking.note': true };

const OFF_SCREEN = '.va-sr { position: absolute; width: 1px; height: 1px; }';

/** one check-up's tray: every thing over its name and its line */
const trayOf = (c: Checkup): string => `<div class="ct" data-ct><span class="ct-base"></span><span class="ct-light"><i></i></span>
  <ul class="cs-rows" role="list">${c.rows.map((r, i) => `<li data-thing="${r.thing}" style="--i:${i}"><span class="ct-stand" aria-hidden="true"><span class="ct-thing"><i class="ckt" style="display:block;width:60px;height:80px"></i></span></span><b>${esc(r.name)}</b><span class="ct-line">${esc(r.line.map((x) => x.text).join(''))}</span></li>`).join('')}</ul></div>`;

export function putCheckups(site: SiteState, { tray = true } = {}): void {
  const list = checkups(site), t = (k: string): string => esc(site.t(`checkups:${k}`)), book = bookControl(site)!;
  put(`<div class="cu"><header style="height:72px"><a class="sf-head-book" href="${book.href}" data-book>${book.label}</a><a href="/hi/check-ups" hreflang="hi">हिंदी</a><a href="/check-ups" hreflang="en-IN" aria-current="page">English</a></header>
  <section class="va-section ck ck--long"><div class="ck-in"><div class="ck-top"><h1 class="ck-title">${esc(site.rich(titleKey(site)).map((x) => x.text).join(''))}</h1></div><form class="ck-form" data-ck-form autocomplete="off"><fieldset><legend>${t('head.choose')}</legend><div class="ck-keys" style="--keys:${list.length}">
    ${list.map((c, i) => `<label class="ck-key"><input class="va-sr" type="radio" name="checkup" value="${c.id}" id="${c.id}" data-pick="${i + 1}"${i ? '' : ' checked'}><span class="ck-name">${esc(c.name)}</span><span class="ck-who">${esc(c.who)}</span>${c.price ? `<span class="ck-price">${c.price}</span>` : ''}</label>`).join('')}</div></fieldset></form>
    <div class="cs" data-cs>${list.map((c, i) => { const way = bookWay(site, c)!; return `<article class="cs-one" data-for="${i + 1}" aria-labelledby="cs-${c.id}"><header class="cs-head"><div class="cs-title"><h2 class="cs-name" id="cs-${c.id}">${esc(c.name)}</h2></div><div class="cs-cost"><p class="cs-price"><b>${c.price}</b><span>${c.split}</span></p>
      <a class="va-btn cs-book" href="${esc(way.href)}"${way.kind === 'book' ? ` data-book="${c.doctor}"${c.forOther ? ' data-book-for="other"' : ''} data-book-checkup="${c.id}"` : ''}>${esc(way.label)}</a></div></header>
      ${tray ? trayOf(c) : ''}</article>`; }).join('')}</div></div></section>
  <div class="sf-bar" data-sf-bar style="position:fixed;bottom:0;left:0;right:0;height:64px"><a class="sf-bar-main" href="${book.href}" data-book>${book.label}</a></div><p style="height:1500px">.</p></div>`, `${tokens} ${stylesOf(head, trayFile, sheet)} ${OFF_SCREEN}`);
}

/** the vaccines' paper: three buttons, a short list for each, the full list folded away */
export function putVaccines(site: SiteState): void {
  const { rows, due } = vaccines(site), T = (k: string): string => esc(site.t(`checkups:vaccines.${k}`));
  put(`<section class="vx" id="vaccines"><div class="vx-in"><div class="vx-paper"><form autocomplete="off"><fieldset class="vx-keys"><legend class="va-sr">${T('ages.choose')}</legend>
    ${due.map((d, i) => `<label class="vx-key"><input class="va-sr" type="radio" name="vaccines-for" value="${d.id}" data-vx-pick="${i + 1}"${i ? '' : ' checked'}><span>${esc(d.name)}</span></label>`).join('')}</fieldset></form>
    ${due.map((d, i) => `<div class="vx-due" data-vx="${i + 1}"><ul role="list">${d.rows.map((v) => `<li><b>${esc(v.name)}</b><span class="vx-line">${esc(v.line)}</span></li>`).join('')}</ul></div>`).join('')}
    <details class="vx-all"><summary>${T('all')}</summary><table><tbody>${rows.map((v) => `<tr><th scope="row">${esc(v.name)}</th><td>${esc(v.who)}</td></tr>`).join('')}</tbody></table></details></div></div></section>`, `${tokens} ${stylesOf(vaccinesFile)} ${OFF_SCREEN}`);
}
