/* doctor-words.ts — the problem cards as one doctor's own page says them (DoctorCare.astro). A problem's words are written
   once, for every page that shows them (content/problems). Here the reader already knows who is meant and what the card is
   called, so the same words are read with these differences:
     "The doctor finds out why …"    names the doctor of the page ("Dr. Parul finds out why …")
     the medical name                stands only where it tells more than the everyday name above it
     the danger line                 names the signs; the button beside it carries the number to call, so the words do not say it
                                     a second time ("go to hospital now" stays where that comes first)
     "Read more about …"             in Hindi and Hinglish the problem's name bends before "ke baare mein"
   Both doctors' Hindi and Hinglish verbs already agree with the doctor of the problem, so only the noun changes. */
import type { SiteState } from '../../lib/site-state.ts';
import type { Lang, Role } from '../../lib/types.ts';

const THE_DOCTOR: Record<Lang, RegExp> = { en: /\b[Tt]he doctor\b/g, hinglish: /\b[Dd]octor\b/g, hi: /डॉक्टर(?![\u0900-\u097F])/g };
/** "PCOS" spelled out, the two thyroid illnesses, what acidity is called on a prescription; the others only repeat the name */
const TELLS_MORE = new Set(['physician.thyroid', 'physician.stomach', 'gynaecologist.pcos']);

/** one everyday word for it on these pages */
const PLAIN = /\bbelly\b/g;
/** the end of a danger line that the button beside it already says, and what is left in its place */
const CALL: Record<Lang, [RegExp, string]> = {
  en: [/(?:: call (?:\{emergency\}|\d+) now|, or call (?:\{emergency\}|\d+))\.$/, '.'],
  hinglish: [/(?:: turant|, ya) (?:\{emergency\}|\d+) par call karein\.$/, '.'],
  hi: [/(?:: तुरंत|, या) (?:\{emergency\}|\d+) पर कॉल करें।$/, '।'],
};
/** a name that ends in "का …" before "के बारे में" */
const BENDS: Record<Lang, [RegExp, string][]> = {
  en: [], hinglish: [[/\bka(?=\scheck)/, 'ke'], [/\bka teeka\b/, 'ke teeke']], hi: [[/का(?=\sचेक)/, 'के'], [/का(\s)टीका/, 'के$1टीके']],
};

export function asSaidBy(site: SiteState, role: Role): SiteState {
  const name = site.practice.doctors.find((d) => d.role === role)!.name.short[site.lang];
  return {
    ...site,
    t: (key, vars) => {
      if (key === 'actions.readMoreAbout' && vars?.problem) return site.t(key, { ...vars, problem: BENDS[site.lang].reduce((n, [ka, ke]) => n.replace(ka, ke), String(vars.problem)) });
      const words = site.t(key, vars);
      if (!key.startsWith('problems:')) return words;
      const [, problem, part] = /^problems:(\w+\.\w+)\.(\w+)$/.exec(key) ?? [];
      if (part === 'medical') return problem && TELLS_MORE.has(problem) ? words : '';
      if (part === 'danger') return words.replace(...CALL[site.lang]).replace(PLAIN, 'tummy');
      return words.replace(THE_DOCTOR[site.lang], name).replace(PLAIN, 'tummy');
    },
  };
}
