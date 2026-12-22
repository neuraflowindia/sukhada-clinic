/* Home's first two sections as home/HeroBody.astro, art/BodyFigure.astro and home/OrganCallout.astro write them, in English,
   with every place worked out from the picture's own files. */
import meta from '../../../src/assets/body/body-meta.json';
import organMap from '../../../src/assets/body/body-organs.json';
import manifest from '../../../src/generated/images.json';
import problems from '../../../src/content/problems/en.yaml?raw';
import bodyAstro from '../../../src/components/art/BodyFigure.astro?raw';
import heroAstro from '../../../src/components/home/HeroBody.astro?raw';
import calloutAstro from '../../../src/components/home/OrganCallout.astro?raw';
import cardAstro from '../../../src/components/parts/ProblemCard.astro?raw';
import buttonAstro from '../../../src/components/ui/Button.astro?raw';
import iconAstro from '../../../src/components/ui/Icon.astro?raw';
import '../../../src/styles/danger.css';
import '../../../src/styles/chips.css';
import { layoutBand } from '../../../src/components/art/body-figure';
import { iconHref, type IconName } from '../../../src/components/ui/icons';
import { arm, CHIPS, family, LABELS, of, OPENS, organs, pointerAt, specs, type Role } from './hero-data';
import { dress, show } from './helpers';

interface Pic { w: number; h: number; widths: number[]; avif: Record<string, string>; webp: Record<string, string> }
const pictures = manifest as unknown as Record<'body' | 'plates', Record<string, Pic>>;
const largest = (p: Pic, kind: 'avif' | 'webp'): string => p[kind][String(p.widths.at(-1))]!;
const pct = (n: number): string => `${+(n * 100).toFixed(3)}%`;
const icon = (name: IconName, more = ''): string => `<svg class="ico ico--sm ${more}" aria-hidden="true"><use href="${iconHref(name)}"></use></svg>`;
/** The scripts that a component writes into the page itself, in their order. */
const inline = (astro: string): string[] => [...astro.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)].map((m) => `<script>${m[1]}</script>`);
export const dressHero = (): void => dress(heroAstro, bodyAstro, calloutAstro, cardAstro, buttonAstro, iconAstro);

/* ---------- the figure ---------- */
const { figure: FIG, heart, pelvis } = meta;
const ORDER = ['heart', 'lung', 'thyroid', 'stomach', 'kidney', 'pancreas', 'womb', 'ovary'];
const HIT_ORDER = ['lung', 'stomach', 'pancreas', 'kidney', 'thyroid', 'womb', 'ovary', 'heart'];
const CUE = ['stomach', 'thyroid', 'womb', 'lung-r', 'pancreas', 'heart', 'ovary-l', 'kidney-r'];
const box = (o: (typeof organs)[number]): string => `left:${pct(o.rect.x)};top:${pct(o.rect.y)};width:${pct(o.rect.w)};height:${pct(o.rect.h)};`;
const group = (name: string): string => organs.filter((x) => family(x.name) === family(name)).map((x) => x.name).join(' ');

export interface BodyOptions { when?: 'stage' | 'plain'; labelled?: boolean; cls?: string; roles?: Role[]; atlas?: string }
export function body({ when = 'plain', labelled = false, cls = '', roles = ['physician', 'gynaecologist'], atlas }: BodyOptions = {}): string {
  const b = pictures.body, A = organMap.atlas, set = (p: Pic): string => `image-set(url('${largest(p, 'avif')}') type('image/avif'), url('${largest(p, 'webp')}') type('image/webp'))`;
  const [bare, art, vein, atlasPic] = ['body-bare', 'body-arteries', 'body-veins', 'body-organs'].map((n) => b[n]!) as [Pic, Pic, Pic, Pic];
  const opens = (name: string): string | undefined => { const id = OPENS[family(name)]; return id && roles.includes(id.split('.')[0] as Role) ? id : undefined; };
  const heartW = organs.find((o) => o.name === 'heart')!.rect.w;
  const vars = [`aspect-ratio:${FIG.w} / ${FIG.h}`, `--bf-hx:${pct(heart.x)}`, `--bf-hy:${pct(heart.y)}`, `--bf-px:${pct(pelvis.x)}`, `--bf-py:${pct(pelvis.y)}`, '--bf-fade:100%', `--bf-glow-w:${pct(Math.min(0.34, heartW * 2.6))}`,
    `--bf-ring-t:calc(${pct(heart.y)} - ${(105 * (FIG.w / FIG.h)).toFixed(3)}%)`, `--bf-atlas-w:url('${largest(atlasPic, 'webp')}')`, `--bf-atlas-s:${set(atlasPic)}`, `--bf-art-w:url('${largest(art, 'webp')}')`, `--bf-art-s:${set(art)}`, `--bf-vein-w:url('${largest(vein, 'webp')}')`, `--bf-vein-s:${set(vein)}`].join(';');
  const piece = (o: (typeof organs)[number], lit = ''): string => {
    const bx = (o.atlas.x / (A.w - o.atlas.w)) * 100, by = (o.atlas.y / (A.h - o.atlas.h)) * 100;
    return `<span class="bf-o ${lit}" data-organ="${o.name}" style="${box(o)}background-size:${(A.w / o.atlas.w) * 100}% ${(A.h / o.atlas.h) * 100}%;background-position:${bx}% ${by}%;transform-origin:${((o.centre.x - o.rect.x) / o.rect.w) * 100}% ${((o.centre.y - o.rect.y) / o.rect.h) * 100}%;--oi:${ORDER.indexOf(family(o.name))}"></span>`;
  };
  const cue = CUE.filter(opens).map((n) => organs.find((o) => o.name === n)!).map((o) => `${o.name},${(o.centre.x * 100).toFixed(2)},${(o.centre.y * 100).toFixed(2)}`);
  const [, cx, cy] = (cue[0] ?? ',50,50').split(',');
  const [first, bareReady] = inline(bodyAstro);
  return `<div class="bf ${cls}" data-bf data-when="${when}" data-atlas="${atlas ?? largest(atlasPic, 'avif')}" style="${vars}" ${labelled ? 'role="img" aria-label="A porcelain figure of the body"' : 'aria-hidden="true"'}>${first}
    <div class="bf-body"><div class="bf-breath"><span class="bf-night" aria-hidden="true"></span>
      <picture class="bf-bare"><img src="${largest(bare, 'webp')}" alt="" width="${FIG.w}" height="${FIG.h}"></picture>${bareReady}<span class="bf-glow" aria-hidden="true"></span>
      <div class="bf-organs">${organs.map((o) => piece(o)).join('')}${organs.map((o) => piece(o, 'bf-o--lit')).join('')}</div>
      <picture class="bf-v bf-v--a"><img src="${largest(art, 'webp')}" alt="" width="${FIG.w}" height="${FIG.h}" crossorigin="anonymous"></picture><picture class="bf-v bf-v--v"><img src="${largest(vein, 'webp')}" alt="" width="${FIG.w}" height="${FIG.h}" crossorigin="anonymous"></picture>
      <div class="bf-flow bf-flow--a" aria-hidden="true"><span class="bf-ring" data-ring="arteries"></span></div><div class="bf-flow bf-flow--v" aria-hidden="true"><span class="bf-ring" data-ring="veins"></span></div></div></div>
    <div class="bf-hits" aria-hidden="true">${cue.length ? `<span class="bf-cue" data-round="${cue.join(' ')}" style="left:${cx}%;top:${cy}%"></span>` : ''}
      ${[...organs].sort((a, z) => HIT_ORDER.indexOf(family(a.name)) - HIT_ORDER.indexOf(family(z.name))).map((o) => `<span class="bf-hit" data-organ="${o.name}" data-organs="${group(o.name)}" ${opens(o.name) ? `data-problem="${opens(o.name)}"` : ''} style="${box(o)}"></span>`).join('')}</div></div>`;
}

/* ---------- the card ---------- */
const PICTURE: Record<string, string> = { thyroid: 'thyroid', lungs: 'lungs', heart: 'heart', stomach: 'stomach', sugar: 'pancreas', kidneys: 'kidneys', periods: 'uterus', pregnancy: 'pregnancy', pcos: 'ovary', tryingForBaby: 'ovary', fever: 'thermometer', tiredness: 'reports-and-medicines', olderParent: 'bp-cuff', menopause: 'ovary', discharge: 'uterus', familyPlanning: 'prescription-pad' };
export const DOCTOR: Record<Role, string> = { physician: 'Dr. Arjun', gynaecologist: 'Dr. Meera' };
/** The words of a problem, from content/problems/en.yaml. */
export function wordsOf(role: Role, key: string): Record<string, string> {
  const own = problems.split(/^(?=\w+:$)/m).find((s) => s.startsWith(`${role}:`))!.split(/^ {2}(?=\w+:$)/m).find((s) => s.startsWith(`${key}:`))!;
  return Object.fromEntries([...own.matchAll(/^ {4}(\w+): "(.*)"/gm)].map((m) => [m[1]!, m[2]!]));
}
function card(role: Role, key: string, name: string): string {
  const w = wordsOf(role, key), pic = pictures.plates[PICTURE[key]!]!, danger = w.danger?.split('{emergency}');
  return `<div class="pc"><div class="pc-top"><span class="pc-tray pc-tray--even" aria-hidden="true"><picture><img src="${pic.webp['256']}" alt="" width="${pic.w}" height="${pic.h}"></picture></span><div class="pc-names"><h3 class="pc-h" id="oc-h" tabindex="-1">${name}</h3><p class="pc-med">${w.medical}</p></div></div>
    <p class="pc-about">${w.about}&nbsp;<a class="va-link pc-more" href="/general-medicine#${key}">Read more</a></p>
    <div class="pc-probs"><p id="oc-p">People often come for</p><ul role="list" aria-labelledby="oc-p">${['p1', 'p2', 'p3', 'p4'].filter((p) => w[p]).map((p) => `<li>${w[p]}</li>`).join('')}</ul></div>
    <p class="pc-when">${icon('clock')}<span>${w.when}</span></p>
    ${danger ? `<p class="pc-danger">${icon('alert')}<span>${danger.join('<b>112</b>')}</span><a class="pc-call" href="tel:112">${icon('phone')}112</a></p>` : ''}</div>`;
}
/** The card and its templates. */
export function callout(roles: Role[] = ['physician', 'gynaecologist'], withArm = true): string {
  const items = roles.flatMap((role) => [...of(LABELS, role).map((l) => ({ ...l, lit: l.organs })), ...of(CHIPS, role).map((c) => ({ ...c, lit: c.show }))]);
  return `<div class="oc" data-oc data-state="shut" ${withArm ? `data-arm="${arm}"` : ''}>
    <span class="oc-lead" aria-hidden="true" data-oc-lead><span class="oc-line"></span><span class="oc-bead"></span><span class="oc-pin"></span></span>
    <dialog class="oc-card pc-tint" id="organ-card" aria-labelledby="oc-h" data-oc-card><span class="oc-paper" aria-hidden="true" data-oc-paper></span><span class="oc-grip" aria-hidden="true" data-oc-grip></span><div class="oc-body" data-oc-body></div>
      <div class="oc-foot" data-oc-foot>${roles.map((role) => `<a class="va-btn va-btn--full oc-book" href="/book?doctor=${role}" data-oc-book="${role}" hidden><span class="vb-label">Book with ${DOCTOR[role]}</span></a>`).join('')}
        <div class="oc-steps"><button type="button" class="oc-step oc-step--prev" data-oc-step="-1">${icon('chevron-right')}<span><span class="va-sr">Previous: </span><span data-oc-step-name></span></span></button><button type="button" class="oc-step oc-step--next" data-oc-step="1"><span><span class="va-sr">Next: </span><span data-oc-step-name></span></span>${icon('chevron-right')}</button></div>
        <span class="va-sr" aria-live="polite" data-oc-say></span></div>
      <button class="oc-x" type="button" aria-label="Close" data-oc-close>${icon('close')}</button></dialog>
    ${items.map((c) => { const at = pointerAt(c.key, c.lit); return `<template data-oc-tpl="${c.role}.${c.key}" data-name="${c.name}" data-organs="${c.lit.join(' ')}" ${at ? `data-at="${at.x},${at.y}"` : ''} data-role="${c.role}">${card(c.role, c.key, c.name)}</template>`; }).join('')}</div>`;
}

/* ---------- the two sections ---------- */
const HEAD = 64 / 860, HT = meta.headTop.y, KH = (1 - HEAD) / (1 - HT), KB = 0.93, pc = meta.phoneCrop, caseW = ((KH * FIG.w) / FIG.h / 0.72) * 100;
const side = { physician: 'a', gynaecologist: 'm' } as const;
export function hero(roles: Role[] = ['physician', 'gynaecologist']): string {
  const lay = layoutBand(roles.map((r) => ({ side: side[r], specs: specs(r), more: of(CHIPS, r).length })), 800);
  let li = 0;
  const chip = (x: { key: string; role: Role; name: string; organs: string[] }): string => `<a class="hb-chip${x.organs.length ? '' : ' hb-chip--plain'}" href="/${x.role}#${x.key}" data-organs="${x.organs.join(' ')}" data-problem="${x.role}.${x.key}"><span class="hb-chip-dot" aria-hidden="true"></span><span class="hb-chip-t">${x.name}</span></a>`;
  return `<div class="hb" data-hb data-doctors="${roles.length}" style="--hb-kh:${KH};--hb-k:${KH / KB};--hb-ht:${HT};--hb-hoff:${HEAD};--hb-kb:${KB}">${inline(heroAstro)[0]}
  <div class="hb-track"><div class="hb-stage">
    <section class="va-section va-band band--porcelain hb-hero" aria-labelledby="hb-h1"><div class="hb-hero-in">
      <div class="hb-aside" data-yield><div class="hb-words"><h1 id="hb-h1" class="hb-h1">Two doctors who listen</h1>
        <ul class="hb-docs" role="list">${roles.map((r) => `<li><a class="hb-doc hb-doc--${r}" href="#dc-${r}-name" data-doc="dc-${r}-name"><span class="hb-med" aria-hidden="true">Dr</span><span class="hb-doc-t"><span class="hb-doc-n">${DOCTOR[r]}</span></span></a></li>`).join('')}</ul></div></div>
      <div class="hb-case"><span class="hb-case-shadow" aria-hidden="true"></span><div class="hb-case-in"><div class="hb-case-fig" style="left:${(100 - caseW) / 2}%;top:${(HEAD - HT * KH) * 100}%;width:${caseW}%">${body({ when: 'plain', roles })}</div><span class="hb-case-glass" aria-hidden="true"></span></div><span class="hb-case-rim" aria-hidden="true"></span></div></div></section>
    <section class="va-section va-band band--deep hb-band" aria-labelledby="hb-h2" data-enter="hb"><span class="hb-shadow" aria-hidden="true"></span>
      <div class="hb-plate"><span class="hb-pl-lamp" aria-hidden="true"></span><span class="hb-pl-lift" aria-hidden="true"></span><div class="hb-fig"><div class="hb-crop" style="--hb-crop-ar:${(pc.w * FIG.w) / (pc.h * FIG.h)};--hb-crop-w:${100 / pc.w}%;--hb-crop-l:${(-pc.x / pc.w) * 100}%;--hb-crop-t:${(-pc.y / pc.h) * 100}%">${body({ when: 'stage', labelled: true, cls: 'hb-bf', roles })}</div></div><span class="hb-pl-glass" aria-hidden="true"></span><span class="hb-pl-rim" aria-hidden="true"></span></div>
      <h2 id="hb-h2" class="hb-h2"><span class="hb-h2-in" data-yield>What brings you to the clinic?</span></h2>
      <div class="hb-frame hb-frame--${roles.length}">${roles.map((r, k) => { const g = lay[k]!; return `<div class="hb-group hb-group--${side[r]} hb-group--${r}" style="--xc:${g.col}px;--hy:${g.hy}px;--my:${g.my}px" role="group" aria-labelledby="hb-g-${r}" data-yield="parts">
        <div class="hb-head" style="--li:${li++}"><a class="hb-door" href="/${r}" id="hb-g-${r}"><span class="hb-disc" aria-hidden="true">Dr</span><span class="hb-door-t">${DOCTOR[r]}</span></a><span class="hb-fact">In practice since 2015</span></div>
        <div class="hb-list"><ul class="hb-ls" role="list">${of(LABELS, r).map((l, i) => { const p = g.placed[i]!; return `<li class="hb-l" style="--y:${p.y}px;--x:${p.x}px;--ax:${p.ax}px;--ay:${p.ay}px;--len:${p.len}px;--ang:${p.ang}deg;--li:${li++}" data-ax="${l.ax}" data-ay="${l.ay}" data-key="${l.key}"><span class="hb-dot" aria-hidden="true"></span><span class="hb-ptr" aria-hidden="true"></span>${chip(l)}</li>`; }).join('')}</ul>
          <ul class="hb-more" role="list" style="--li:${li++}">${of(CHIPS, r).map((c) => `<li class="hb-m">${chip(c)}</li>`).join('')}</ul></div></div>`; }).join('')}</div>
      <span class="hb-lamp" aria-hidden="true"></span></section></div></div>${callout(roles)}</div>`;
}

/** Puts markup in the page and runs the small scripts in it, as the browser does while it reads a page. */
export function read(html: string): HTMLElement {
  const el = show(html);
  for (const s of el.querySelectorAll('script')) { const own = document.createElement('script'); own.textContent = s.textContent; s.replaceWith(own); }
  return el;
}
/** Home, from its header to the doctors below. */
export const homePage = (roles?: Role[]): HTMLElement => read(`<div class="page"><header class="sf-head" data-sf-head style="position:sticky;z-index:20;top:0;height:64px"></header><main>${hero(roles)}
  <section style="padding:80px 24px 2200px"><h3 id="dc-physician-name">Dr. Arjun</h3><h3 id="dc-gynaecologist-name" style="margin-top:600px">Dr. Meera</h3></section></main></div>`);
