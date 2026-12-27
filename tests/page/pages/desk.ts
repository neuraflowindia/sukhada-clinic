/* desk.ts — the questions page's open book as Desk, AskBox, SubjectList, Found, Most, Subjects and Accordion write it, from the real
   questions. Pictures, the doctors' lines and the clocks are left out. */
import askBox from '../../../src/components/questions/AskBox.astro?raw';
import desk from '../../../src/components/questions/Desk.astro?raw';
import foundFile from '../../../src/components/questions/Found.astro?raw';
import hoursFile from '../../../src/components/questions/HourTable.astro?raw';
import listFile from '../../../src/components/questions/SubjectList.astro?raw';
import mostFile from '../../../src/components/questions/Most.astro?raw';
import subjectsFile from '../../../src/components/questions/Subjects.astro?raw';
import accordion from '../../../src/components/ui/Accordion.astro?raw';
import danger from '../../../src/styles/danger.css?raw';
import fields from '../../../src/styles/fields.css?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { askGroups, askProblems, findLists, lossSection, mostAsked, type HourTable } from '../../../src/components/questions/book.ts';
import { numberLinks, withNumbers } from '../../../src/components/questions/numbers.ts';
import { telHref, whatsappWith } from '../../../src/lib/switches.ts';
import { esc, stylesOf } from './helpers.ts';
import type { SiteState } from './site.ts';

export const DESK_CSS = `${tokens} ${fields} ${danger} ${stylesOf(accordion, desk, askBox, foundFile, listFile, subjectsFile, mostFile, hoursFile)} .va-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; }`;

const hourTable = (hours: HourTable, cls = ''): string => `<div class="qh-box ${cls}"><table class="qh"><tbody>${hours.rows.map((d) => `<tr><th scope="row">${esc(d.doctor)}</th>${d.parts.map((x) => `<td><b>${esc(x.time)}</b> <span>${esc(x.days)}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export function deskHtml(site: SiteState): string {
  const { t, switches: s } = site, e = site.practice.emergency, groups = askGroups(site), numbers = numberLinks(site), loss = lossSection(site);
  const open = (key: string, names: string[] = []): string => esc(t(key, Object.fromEntries(names.map((n) => [n, `{${n}}`]))));
  const numbered = (text: string, links = numbers): string => withNumbers(text, links).map((x) => (typeof x === 'string' ? esc(x) : `<a class="va-link va-q-n${x.urgent ? ' is-urgent' : ''}" href="${esc(x.href)}">${x.text}</a>`)).join('');
  const index = [{ id: 'most', name: t('ask:most.title') }, ...groups];
  const wa = s.whatsapp ? esc(whatsappWith(site, '')) : '';
  const poison = numbered(t('ask:danger.poison'), [{ text: e.poisonLine, href: telHref(site, e.poisonLine.replace(/\D/g, '')), urgent: true }]);
  return `<section class="va-section qd" aria-labelledby="qd-title" data-ask><div class="qd-in">
  <div class="qd-counter" data-ask-counter><h1 class="qd-title" id="qd-title">${esc(site.rich('home:questions.title').map((x) => x.text).join(''))}</h1></div>
  <div class="qd-book" data-ask-book><span class="qd-top" data-ask-top aria-hidden="true"></span>
    <div class="qd-left" data-ask-left><div class="qd-page">
      <form class="qa" role="search" data-ask-form><div class="va-f qa-f"><label for="ask-box">${open('ask:box.label')}</label><div class="va-f-box"><input class="va-f-input" id="ask-box" data-ask-box type="search" autocomplete="off" maxlength="240" placeholder="${open('ask:box.example')}"><button type="button" class="qa-clear" data-ask-clear aria-label="${open('ask:box.clear')}" hidden>x</button></div></div></form>
      <nav class="qd-index" aria-label="${open('ask:groups.label')}"><ul class="ql" role="list" data-ask-list><li class="ql-face" aria-hidden="true"></li>${index.map((g, i) => `<li><a href="#g-${g.id}" data-ask-to="${g.id}"${i ? '' : ' aria-current="true"'}><span>${esc(g.name)}</span></a></li>`).join('')}</ul></nav></div></div>
    <div class="qd-right" data-ask-right>
      <div class="qf" data-ask-found data-one="${open('ask:found.one')}" data-many="${open('ask:found.many', ['n'])}" data-close="${open('ask:found.close')}" data-about="${open('ask:askAbout', ['words'])}" data-said-one="${open('ask:said.one', ['question'])}" data-said-many="${open('ask:said.many', ['n', 'question'])}" data-said-close="${open('ask:said.close', ['question'])}" data-said-none="${open('ask:said.none', ['words'])}" ${wa && `data-wa="${wa}"`} data-message="${open('ask:message', ['words'])}" hidden>
        <div class="qf-warn" data-ask-alarm="danger" hidden><p class="pc-danger qf-danger"><span data-ask-chest hidden>${open('ask:danger.chest')}</span><span data-ask-now>${open('ask:danger.line')}</span><a class="pc-call" href="${telHref(site, e.general)}">${open('actions.callEmergency')}</a></p><p class="qf-poison" data-ask-poison hidden>${poison}</p></div>
        <div class="qf-low" data-ask-alarm="low" hidden><p>${open('ask:danger.low')}</p><a class="va-btn" href="${telHref(site, e.talkLine)}">${open('ask:danger.lowCall')}</a><p class="qf-low-now">${numbered(t('ask:danger.lowNow'))}</p></div>
        ${loss ? `<a class="qf-loss" href="${loss.href}" data-ask-loss hidden><span>${esc(loss.name)}</span></a>` : ''}
        <h2 class="qf-h" data-ask-count tabindex="-1"></h2>
        <div class="qf-ways" data-ask-ways hidden>${wa && `<a class="va-btn" href="${wa}" data-ask-wa>${open('actions.whatsapp')}</a>`}${s.call ? `<a class="va-btn" href="${telHref(site)}">${open('actions.call')}</a>` : ''}</div>
        ${wa && `<p class="qf-reads" data-ask-ways-read hidden>${open('ask:reads')}</p>`}
        <div class="va-acc" data-ask-rows></div>
        ${s.whatsapp || s.call ? `<p class="qf-ask" data-ask-more hidden><a href="${wa || telHref(site)}"${wa && ' data-ask-wa'}><span class="va-link" data-ask-about></span></a></p>` : ''}
        <script type="application/json" data-ask-lists>${JSON.stringify(findLists(site)).replace(/</g, '\\u003c')}</script>
        ${askProblems(site).map((p) => `<template data-ask-problem="${p.id}" data-find="${esc(p.find)}"><details class="va-q"><summary><h3 class="va-q-h">${esc(p.name)}</h3></summary><div class="va-q-a">${(p.signsFirst ? [p.danger, p.soon, p.when, p.about] : [p.about, p.when, p.soon, p.danger]).filter((x) => x !== null).map((x) => `<p>${x === p.danger ? numbered(x) : esc(x)}</p>`).join('')}${p.href ? `<a class="va-q-go" href="${p.href}">${open('actions.readMore')}</a>` : ''}</div></details></template>`).join('')}</div>
      <p class="va-sr" role="status" data-ask-said></p>
      <div class="qs" data-ask-subjects><section class="qs-g qm is-now" id="g-most" aria-labelledby="gh-most" data-ask-group="most"><header class="qs-head"><h2 class="qs-h" id="gh-most" tabindex="-1">${open('ask:most.title')}</h2></header><div class="qm-all">${mostAsked(site, groups).map((m, i) => `<article class="qm-one qm-one--${m.fees ? 'fees' : m.hours ? 'hours' : m.id === 'getting-here' ? 'map' : 'words'}" data-most="${m.id}"${i ? '' : ' data-open'}><h3 class="qm-q"><span class="qm-name">${esc(m.q)}</span><button type="button" class="qm-fold" aria-expanded="${!i}" aria-controls="gm-${m.id}" data-ask-more-of="${m.id}">${esc(m.q)}</button></h3><div class="qm-a" id="gm-${m.id}">${m.hours ? hourTable(m.hours) : `<p>${numbered(m.a)}</p>`}</div></article>`).join('')}</div></section><div class="qs-rows">
        ${groups.map((g) => `<section class="qs-g" id="g-${g.id}" aria-labelledby="gh-${g.id}" data-ask-group="${g.id}"><header class="qs-head"><h2 class="qs-h" id="gh-${g.id}" tabindex="-1"><span class="qs-name" data-ask-name>${esc(g.name)}</span><button type="button" class="qs-fold" aria-expanded="false" aria-controls="gb-${g.id}" data-ask-fold>${esc(g.name)}</button></h2></header>
        <div class="qs-body" id="gb-${g.id}" data-ask-body><div class="va-acc">${g.questions.map((q) => `<details class="va-q" id="q-${q.id}" data-find="${esc(q.find)}"><summary><h3 class="va-q-h">${esc(q.q)}</h3></summary><div class="va-q-a" id="${q.id}">${q.hours ? `<p>${esc(q.hours.rest)}</p>${hourTable(q.hours, 'qs-hours')}` : q.a.split(/\n\s*\n/).map((p) => `<p>${numbered(p.trim())}</p>`).join('')}${q.go ? `<a class="va-q-go" href="${esc(q.go.href)}">${esc(q.go.label)}</a>` : ''}</div></details>`).join('')}</div></div></section>`).join('')}</div></div>
    </div></div></div></section>`;
}
