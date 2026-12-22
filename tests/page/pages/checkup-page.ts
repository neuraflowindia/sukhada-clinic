/* checkup-page.ts — the check-ups page's choices, tray and sheet as CheckupHead, CheckupTray and CheckupSheet write them, with
   the header's and the phone bar's Book beside them. Pictures are left out. */
import head from '../../../src/components/checkups/CheckupHead.astro?raw';
import sheet from '../../../src/components/checkups/CheckupSheet.astro?raw';
import trayFile from '../../../src/components/checkups/CheckupTray.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { bookWay, checkups, titleKey } from '../../../src/lib/checkups.ts';
import { bookControl } from '../../../src/lib/switches.ts';
import { esc, put, stylesOf } from './helpers.ts';
import type { SiteState } from './site.ts';

export function putCheckups(site: SiteState, { tray = true } = {}): void {
  const list = checkups(site), t = (k: string): string => esc(site.t(`checkups:${k}`)), book = bookControl(site)!;
  const names = [...new Set(list.flatMap((c) => c.tray.map((p) => p.thing)))];
  put(`<div class="cu"><header style="height:72px"><a class="sf-head-book" href="${book.href}" data-book>${book.label}</a><a href="/hi/check-ups" hreflang="hi">हिंदी</a><a href="/check-ups" hreflang="en-IN" aria-current="page">English</a></header>
  <section class="va-section ck ck--long"><div class="ck-in"><h1 class="ck-title">${esc(site.rich(titleKey(site)).map((x) => x.text).join(''))}</h1><div class="ck-choose"><form class="ck-form" data-ck-form autocomplete="off"><fieldset><legend>${t('head.choose')}</legend><div class="ck-keys">
    ${list.map((c, i) => `<label class="ck-key"><input class="va-sr" type="radio" name="checkup" value="${c.id}" id="${c.id}" data-pick="${i + 1}"${i ? '' : ' checked'}><span class="ck-name">${esc(c.choice)}</span><span class="ck-when">${esc(c.when)}</span>${c.price ? `<span class="ck-price">${c.price}</span>` : ''}</label>`).join('')}</div></fieldset></form></div>
    ${tray ? `<div class="ck-tray"><div class="ct" data-ct aria-hidden="true" style="--ratio:0.6">${names.map((n) => `<span class="ct-place" data-thing="${n}" style="--w:20;${list.map((c, i) => { const p = c.tray.find((x) => x.thing === n); return `--x${i + 1}:${p?.x ?? 50};--y${i + 1}:${p?.y ?? 50};--s${i + 1}:1;--on${i + 1}:${p ? 1 : 0}`; }).join(';')}"><i class="ct-thing" style="display:block;height:40px"></i></span>`).join('')}</div></div>` : ''}
    <div class="cs" data-cs>${list.map((c, i) => { const way = bookWay(site, c)!; return `<article class="cs-one" data-for="${i + 1}" aria-labelledby="cs-${c.id}"><header class="cs-head"><div class="cs-who"><h2 class="cs-name" id="cs-${c.id}">${esc(c.name)}</h2></div><div class="cs-cost"><p class="cs-price"><b>${c.price}</b><span>${c.split}</span></p>
      <a class="va-btn cs-book" href="${esc(way.href)}"${way.kind === 'book' ? ` data-book="${c.doctor}"${c.forOther ? ' data-book-for="other"' : ''} data-book-checkup="${c.id}"` : ''}>${esc(way.label)}</a></div></header>
      <ul class="cs-rows" role="list">${c.rows.map((r) => `<li data-things="${r.things.join(' ')}"><b>${esc(r.name)}</b><span>${esc(r.line.map((x) => x.text).join(''))}</span></li>`).join('')}</ul></article>`; }).join('')}</div></div></section>
  <div class="sf-bar" data-sf-bar style="position:fixed;bottom:0;left:0;right:0;height:64px"><a class="sf-bar-main" href="${book.href}" data-book>${book.label}</a></div><p style="height:1500px">.</p></div>`, `${tokens} ${stylesOf(head, trayFile, sheet)} .va-sr { position: absolute; width: 1px; height: 1px; }`);
}
