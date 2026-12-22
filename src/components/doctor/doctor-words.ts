/* doctor-words.ts — the problem cards as one doctor's own page says them (DoctorCare.astro). A problem's words are written
   once, for every page that shows them (content/problems). Here the reader already knows who is meant and what the card is
   called, so the same words are read with two differences:
     "The doctor finds out why …"    names the doctor of the page ("Dr. Meera finds out why …")
     the medical name                stands only where it tells more than the everyday name above it
   Both doctors' Hindi and Hinglish verbs already agree with the doctor of the problem, so only the noun changes. */
import type { SiteState } from '../../lib/site-state.ts';
import type { Lang, Role } from '../../lib/types.ts';

const THE_DOCTOR: Record<Lang, RegExp> = { en: /\b[Tt]he doctor\b/g, hinglish: /\b[Dd]octor\b/g, hi: /डॉक्टर(?![\u0900-\u097F])/g };
/** "PCOS" spelled out, the two thyroid illnesses, what acidity is called on a prescription; the others only repeat the name */
const TELLS_MORE = new Set(['physician.thyroid', 'physician.stomach', 'gynaecologist.pcos']);

export function asSaidBy(site: SiteState, role: Role): SiteState {
  const name = site.practice.doctors.find((d) => d.role === role)!.name.short[site.lang];
  return {
    ...site,
    t: (key, vars) => {
      const words = site.t(key, vars);
      if (!key.startsWith('problems:')) return words;
      const [, problem, part] = /^problems:(\w+\.\w+)\.(\w+)$/.exec(key) ?? [];
      if (part === 'medical') return problem && TELLS_MORE.has(problem) ? words : '';
      return words.replace(THE_DOCTOR[site.lang], name);
    },
  };
}
