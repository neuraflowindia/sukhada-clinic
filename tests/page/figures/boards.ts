/* The boards of the library's articles, as their .astro files write them, with the articles' own English words. */
import en from '../../../src/content/pages/figures/en.yaml?raw';
import { THINGS, FRONT } from '../../../src/components/library/figure-data-period-kit';
import { TAGS, ANSWERS } from '../../../src/components/library/figure-data-iron-plate';
import manifest from '../../../src/generated/images.json';

/** One line of the figures' own words: say('chaiWith'). */
export const say = (key: string): string => new RegExp(`^\\s+${key}: "([^"]+)"`, 'm').exec(en)![1]!;
const pictures = (manifest as unknown as { articles: Record<string, { w: number; h: number; webp: Record<string, string> }> }).articles;
export const still = (name: string, attrs = ''): string => {
  const p = pictures[name]!;
  return `<span class="still still--top" ${attrs}><picture class="still-pic"><img src="${Object.values(p.webp)[0]}" width="${p.w}" height="${p.h}" alt=""></picture></span>`;
};
export const seal = (word: string, turn = -3): string => `<span class="seal seal--indigo" style="--turn:${turn}deg" data-seal><span class="seal-word">${word}</span></span>`;
export const board = (cls: string, attrs: string, inside: string): string => `<figure class="fb ${cls}" aria-label="The figure" data-fb data-enter="board" ${attrs}><span class="fb-ground" aria-hidden="true"></span>${inside}</figure>`;

export const ironPlate = (): string => board('ip fb--table', 'data-iron-plate', `<div class="ip-board">
  <div class="ip-left"><div class="ip-scene" aria-hidden="true"><div class="ip-plate"><i class="ip-warm ip-warm--1"></i><i class="ip-warm ip-warm--2"></i>${still('iron-plate')}
    ${TAGS.map((g) => `<span class="ip-tag" style="left:${g.x}%;top:${g.y}%;--turn:${g.turn}deg">${g.id}</span>`).join('')}<i class="ip-drop"></i><span class="ip-nimbu">${still('iron-lemon')}</span></div>
    <span class="ip-hour"><b>${say('hour')}</b></span><span class="ip-cup">${still('iron-chai')}</span></div></div>
  <div class="ip-right"><div class="ip-side">
    <fieldset class="ip-chai"><legend>${say('chai')}</legend><div class="ip-seg">
      <label><input type="radio" name="chai" value="with" checked><span>${say('chaiWith')}</span></label><label><input type="radio" name="chai" value="later"><span>${say('chaiLater')}</span></label></div></fieldset>
    <label class="va-switch-row ip-squeeze"><span class="va-switch-text"><b>${say('nimbu')}</b></span><input class="va-switch" type="checkbox" role="switch" name="nimbu"></label>
    <div class="ip-answer">${ANSWERS.map((a) => `<p class="ip-say ip-say--${a}" data-answer="${a}">${say(a)}</p>`).join('')}<p class="va-sr" role="status" data-ip-status></p></div></div></div></div>`);

const on = (i: number): string => `:has(.pk-thing:nth-child(${i + 1}) :checked)`;
const full = `.pk${THINGS.map((_, i) => on(i)).join('')}`;
export const periodKit = (): string => board('pk fb--cloth', 'data-period-kit', `
  <style>${THINGS.map((_, i) => `.pk${on(i)} .pk-in--${i + 1}{opacity:1}`).join('')}${full} .pk-n{visibility:hidden}${full} .pk-all{visibility:visible}</style>
  <div class="pk-board">
    <div class="pk-pouch"><div class="pk-bag" aria-hidden="true">${still('kit-pouch')}
      ${THINGS.map(({ pic, in: at }, i) => `<span class="pk-in pk-in--${i + 1}" style="left:${at.x}%;top:${at.y}%;width:${at.w}%;z-index:${at.z};--turn:${at.turn}deg">${still(pic)}</span>`).join('')}
      <span class="pk-front" style="clip-path:${FRONT}">${still('kit-pouch')}</span></div><div class="pk-words"><h3>A small pouch</h3></div></div>
    <div class="pk-strip"><span class="pk-mini" aria-hidden="true">${still('kit-pouch')}</span>
      <p class="pk-count" role="status"><span class="pk-n" data-pk-count="${say('packed')}">${say('packed').replace('{n}', '0')}</span><span class="pk-all" data-pk-all>${say('allPacked')}</span></p></div>
    <p class="pk-tick" id="tick">${say('tick')}</p>
    <ul class="pk-things" role="list" aria-labelledby="tick">${THINGS.map(({ id, pic }, i) => `<li class="pk-thing" data-pk="${i + 1}"><label><span class="pk-pic">${still(pic, `data-drop="enter" style="--d:${i * 40}"`)}</span>
      <b class="pk-name" id="${id}">${id}</b><span class="pk-line">One line</span><span class="pk-check"><input type="checkbox" aria-labelledby="${id}"></span></label></li>`).join('')}</ul></div>`);

const DAYS = Array.from({ length: 10 }, (_, i) => i + 1);
/** Ten days of dengue: one chart, its bead, the slider, the answer and the ten lines. */
export const dengueDays = (heights: number[]): string => board('fd', 'data-fd', `
  <div class="fd-plot" aria-hidden="true"><span class="fd-window"></span><span class="fd-col"></span><span class="fd-name fd-platelets" style="--row:0">Platelets</span>
    <div class="fd-chart fd-platelets" style="--row:0;--h:138px;--hs:132px"><span class="fd-bead" data-fd-bead="${heights.join(' ')}" style="--y:${heights[0]}"><i></i></span></div>
    <ol class="fd-days" role="list">${DAYS.map((n) => `<li class="${n === 1 ? 'is-on' : ''}" data-fd-n>${n}</li>`).join('')}</ol></div>
  <div class="fd-ask"><label for="fd-day">Which day of the fever is it?</label><div class="fd-slide"><input id="fd-day" type="range" min="1" max="10" step="1" value="1" aria-valuetext="Day 1: what to do on day 1" data-fd-range></div></div>
  <p class="fd-answer" aria-hidden="true">${DAYS.map((n) => `<span class="${n === 1 ? 'is-on' : ''}" data-fd-answer><b>Day ${n}</b> what to do on day ${n}</span>`).join('')}</p>
  <div class="fd-trays"><section class="fd-tray"><ol role="list">${DAYS.map((n) => `<li class="fd-dayline ${n === 1 ? 'is-on' : ''}" data-fd-line data-say="Day ${n}: what to do on day ${n}"><b>Day ${n}</b><span>what to do on day ${n}</span></li>`).join('')}</ol></section></div>`);

export const fastingDay = (): string => board('ff', 'data-ff', `
  <div class="va-seg ff-choice" role="group" aria-label="Which fast?"><button type="button" value="navratri" aria-pressed="true">Navratri</button><button type="button" value="ramzan" aria-pressed="false">Ramzan</button></div>
  <div class="ff-days">${['navratri', 'ramzan'].map((id, i) => `<section class="ff-day ${i ? '' : 'is-on'}" aria-label="${id}" data-ff-day="${id}"><ol role="list"><li class="ff-row" data-tone="morning" style="grid-row:2"><h3 class="ff-time">Morning</h3><p class="ff-eat"><span>${id}: what to eat</span></p></li></ol></section>`).join('')}</div>`);

/** The vaccine card with two rows: a plain yes everywhere, and one row with a plain "No" in pregnancy. */
export const vaccineCard = (): string => {
  const heads = ['By age', 'With diabetes', 'Weak heart or lungs', 'In pregnancy'];
  const row = (name: string, words: string[]): string => `<tr role="row"><th role="rowheader" scope="row">${name}</th>${words.map((w, i) => `<td role="cell" class="fv-cell ${i ? '' : 'is-on'}" data-fv-cell="${i}"><span class="fv-lab" aria-hidden="true">${heads[i]}</span>${w === 'No' ? `<span class="fv-no">${w}</span>` : seal(w)}</td>`).join('')}<td role="cell" class="fv-often">Once</td></tr>`;
  return board('fv', 'data-fv', `<div class="fv-card"><table role="table" class="fv-table"><colgroup><col class="fv-c0">${heads.map(() => '<col class="fv-c1">').join('')}<col class="fv-c2"></colgroup><thead role="rowgroup">
    <tr role="row" class="fv-heads"><td role="cell"></td>${heads.map((h, i) => `<th role="columnheader" scope="col"><button type="button" aria-pressed="${!i}" data-fv-col="${i}">${h}</button><span class="fv-plain">${h}</span></th>`).join('')}<th role="columnheader" scope="col" class="fv-often">How often</th></tr></thead>
    <tbody role="rowgroup">${row('Flu', ['Every adult', 'Yes', 'Yes', 'Yes'])}${row('Shingles', ['From 50', 'Under 50, ask me', 'Under 50, ask me', 'No'])}</tbody></table><span class="fv-light" aria-hidden="true"></span></div>`);
};

export const sayingsTray = (): string => board('fs fb--blush', '', `<div class="fs-board"><section class="tray tray--sage fs-tray fs-tray--right" data-enter="tray" data-fs-tray aria-labelledby="v">
  <h3 id="v" class="seal seal--sage seal--lg" style="--turn:-3deg" data-seal><span class="seal-word">True</span></h3>
  <ul class="fs-list" role="list">${['Never stay on an empty stomach.', 'Drink nariyal pani.'].map((w, i) => `<li class="fs-one" style="--fs-x:-34px;--fs-y:10px;--fs-r:-2deg;--fs-i:${i}"><p class="fs-says"><span>“${w}”</span></p><p class="fs-why">Why it is so.</p></li>`).join('')}</ul></section></div>`);
