/* find.ts — what a person types, and the answers that fit it (chunk 12 plan §5). Pure, without packages: the page's own script
   (questions.ts) and the check (scripts/check-find.mjs) use the same functions. Nothing here stores, sends or logs a word.

   1. Every word is brought to one spelling, whatever its script: Hindi letters are read out in Latin ("फ़ीस" → "fis"), and the
      many ways to write one sound become one ("fees", "shaadi/shadi", "khoon/khun", "samay/samai"). A second, coarser form
      keeps the consonants only, because typed Hinglish differs mostly in its vowels ("bukhaar/bokhar").
   2. A typed word fits a listed one when it is the same, its beginning, a longer form of it, or one slip away (`fit`).
   3. Where it was found counts: a question's own everyday words (question-groups.yaml, before the "/") first, then the
      question, the words that only touch it, the subject's name, the answer. Rare words count more than common ones.
   4. Signs of danger, words of despair and the loss of a pregnancy are whole words from their own lists, looked for in
      everything that was typed, small words included. Under a red line a sign of danger alone brings no row ("khoon aa raha
      hai" is no question about a blood test): a row there holds two of the words, or one that is no
      sign; a problem never by its signs alone (chest pain is not sent to "Acidity"). The emergency answers stand before
      every other one there, `urgent[0]` always among them ("chest pain": first what to do, then who treats the heart).
   5. "parking for a helicopter": what holds at most half of the typed words, and leaves one of them unanswered, is not
      called an answer but `close` to the question. */

export interface FindRow { id: string; kind: 'question' | 'problem'; words: string; title: string; group?: string; text?: string }
/** Entries of whole words, in any order; `a|b` in an entry means one of them, `!a|b` none of them. */
export interface FindLists { chest: string[]; danger: string[]; poison: string[]; low: string[]; loss: string[]; /** the doctors' names: alone they are looked for, beside another word they say nothing */ names: string[]; /** the emergency answers, first under a red line; the first of them always stands there */ urgent: string[] }
export interface Hit { id: string; kind: FindRow['kind'] }
export interface Found {
  /** nothing to look for yet: an empty box, one letter, or a small word alone */
  empty: boolean;
  hits: Hit[];
  /** the words that fit nothing weigh more than those that do: ask us first, then what came near */
  weak: boolean;
  /** what was found holds only some of the typed words: "close to your question", not "1 answer" */
  close: boolean;
  alarm: 'low' | 'poison' | 'chest' | 'danger' | null;
  loss: boolean;
  /** where a text holds the typed words: [from, to] of each */
  marks: (text: string) => Array<[number, number]>;
}

/* ---------- one spelling ---------- */

const DEVA = 'कखगघङचछजझञटठडढणतथदधनपफबभमयरलळवशषसह';
const LATIN = 'kkggn§§jjnttddnttddnpfbbmyrllvsssh';
const VOWELS: Record<string, string> = { अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'e', ओ: 'o', औ: 'o', ऑ: 'o', ऍ: 'e', 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'e', 'ो': 'o', 'ौ': 'o', 'ॉ': 'o', 'ॅ': 'e' };
const isDeva = (s: string): boolean => /[\u0900-\u097F]/.test(s);

/** Hindi letters read out in Latin; the short "a" between two consonants is written, the silent one at a word's end is not. */
function readOut(word: string): string {
  let out = '';
  const letters = [...word.normalize('NFD').replace(/\u093C/g, '')];
  letters.forEach((c, i) => {
    const at = DEVA.indexOf(c);
    if (at >= 0) {
      const next = letters[i + 1];
      out += LATIN[at];
      if (next && next !== '्' && !/[\u093E-\u094C]/.test(next)) out += 'a';
    } else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (VOWELS[c]) out += VOWELS[c];
    else if (c >= '०' && c <= '९') out += String.fromCharCode(c.charCodeAt(0) - 0x0966 + 48);
  });
  return out;
}

/** One spelling for the many ways of writing the same sound in Latin letters. */
const SOUNDS: Array<[RegExp, string]> = [
  [/x/g, 'ks'], [/ph/g, 'f'], [/ck/g, 'k'], [/sch/g, 'sk'], [/c?ch/g, '§'], [/c(?=[eiy])/g, 's'], [/c/g, 'k'], [/§h?/g, 'c'],
  [/([kgtdbsj])h/g, '$1'], [/wh|w/g, 'v'], [/z/g, 'j'], [/q/g, 'k'],
  [/d[ao]kt[ae]r/, 'doktor'], [/aa/g, 'a'], [/ee/g, 'i'], [/oo|ou/g, 'u'], [/au/g, 'o'], [/a[iy]|ey|ae/g, 'e'], [/y$/, 'i'], [/iye/g, 'ie'], [/ie$/, 'i'], [/n[ei]$/, 'na'], [/(.{4})s$/, '$1'], [/(.)\1+/g, '$1'],
];
interface Word { raw: string; key: string; bones: string }
function word(raw: string): Word {
  let key = isDeva(raw) ? readOut(raw) : raw;
  for (const [from, to] of SOUNDS) key = key.replace(from, to);
  return { raw, key, bones: key.replace(/^[aeiou]/, 'a').replace(/(?!^)[aeiou]/g, '').replace(/(.)\1+/g, '$1') };
}

/** The words of a text, each with its place in it. "X-ray" and "follow-up" are one word. */
function words(text: string): Array<Word & { from: number; to: number }> {
  const out: Array<Word & { from: number; to: number }> = [];
  for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200B-\u200D\u2060'’-]*/gu)) {
    const raw = m[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036F\u200B-\u200D\u2060'’-]/g, '');
    if (raw) out.push({ ...word(raw), from: m.index, to: m.index + m[0].replace(/['’-]+$/, '').length });
  }
  return out;
}

/* ---------- how well two words fit ---------- */

/** At most `max` letters wrong, missing, extra or swapped. */
function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, before[j - 2]! + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length]! <= max;
}

/** 1 the same word … 0 another word. `last`: the word is still being typed, so two letters may already be a beginning. */
function fit(typed: Word, listed: Word, last: boolean): number {
  if (typed.raw === listed.raw) return 1;
  const a = typed.key, b = listed.key;
  if (a === b) return 0.97;
  if (listed.raw === `${typed.raw}s` || typed.raw === `${listed.raw}s`) return 0.96;   // one or several: "fee", "fees"
  /* a beginning. Two sounds are too few to go by sound alone ("fee" is no beginning of "first"): then the letters themselves decide */
  if ((a.length >= 3 && b.startsWith(a)) || ((last || isDeva(typed.raw)) && a.length >= 2 && listed.raw.startsWith(typed.raw))) return 0.85;
  if (/\d/.test(a + b)) return 0;
  if (b.length >= 4 && a.startsWith(b)) return a.length - b.length <= 2 ? 0.85 : 0.7;
  if (a[0] !== b[0]) return 0;
  if (a.length >= 5 && b.length >= 5 && near(a, b, 1)) return 0.6;
  if (typed.bones.length >= 3 && typed.bones === listed.bones && near(a, b, 2)) return 0.6;
  return a.length >= 8 && b.length >= 8 && near(a, b, 2) ? 0.5 : 0;
}

/* ---------- small words ---------- */

/** They fall away while another word remains. The first line may also stand alone, because it asks something by itself. */
const ALONE = 'kab kahan kidhar kitna when where much pata phir कितना';
const SMALL = `the an is are am be was in on at of to for from and or if it its this that i im my me we our us you your he she his her them do does did done can could should shall will would have has had get got getting need needs want give take make please pls sir madam hello hi there with how what which who why any some many about here not no yes know tell clinic dr come coming go going see seeing already
  kya hain ho hoon hu tha thi hoga hogi honge hota hoti hote ka ke ki ko mein main par pe ya bhi toh na nahi nahin haan ji kar karna kare karein karu karun karo karke krna kre krte karte karta karti karwana karwa karana rahi raha rahe reha rha rhi rhe gaya gayi gaye jana jao jaye jate jati jata aa aaye aaya aayi aate aata aati aao aau aayega aayenge jayega jayenge de dena dete deti le lena lete leti sakta sakti sakte skta skti skte chahiye chahta chahti chahte mera meri mere mujhe mujko hamara hamari hamare hum humein hamein aap apka aapki aapke apna tum koi kuch kaise kaisa kaisi kaun kaunsa kaunsi kaunse kyun kyon jo woh ye yeh yah vah un unka unki unke uske uska uski iska iski iske lag lagta lagti lagega lagegi lagenge milta milti milega milegi milenge milengi milte mil bata batao batayein bataiye bataye bolo plz didi wala wali wale ek liye liya lekar tak ab jab tab dekhte dekhna dekhti dekho hona hua hui hue ilaj treatment bimari problem takleef dikkat
  न करें करके करते करता करती करवाना करवा जाएँ आएँ दें लें सकता सकती सकते चाहता चाहती चाहते हम हमें आपका आपकी आपके अपना कौनसा कौनसी उनका उनकी उनके उसका उसकी उसके इसका इसकी इसके लगता लगती मिलता मिलती मिलते बताएँ देखते देखना तकलीफ़ कृपया प्लीज़ जाऊँ लूँ दूँ गईं गयीं आईं आयीं हुईं थीं आकर जाकर लगाएं aakar jaakar aake jaake`;

const keysOf = (list: string): Set<string> => new Set(words(list).map((w) => w.key));

/* ---------- the finder ---------- */

const MOST = 6, PROBLEMS = 2, NEAR_MOST = 3;
/** the share of the best score a row needs to be shown */
const ENOUGH = 0.4;
/** what a word is worth that only touches a question */
const TOUCH = 0.7;
/** a question that fits about as well as a problem stands before it */
const FIRST = 1.15;

export function makeFind(rows: FindRow[], lists: FindLists): (text: string) => Found {
  const alone = keysOf(ALONE), names = keysOf(lists.names.join(' ')), small = new Set([...keysOf(SMALL), ...alone, ...names]);
  const vocabulary = new Set<string>();

  /* each row's words with what finding them there is worth; a word standing in several places keeps the best */
  const index = rows.map((row) => {
    const worth = new Map<string, { w: Word; n: number; loud: boolean }>();
    const pairs = new Set<string>();
    const add = (list: Word[], n: number, loud = true): void => {
      list.forEach((w, i) => {
        const had = worth.get(w.raw);
        if (!had || had.n < n) worth.set(w.raw, { w, n, loud: loud || !!had?.loud });
        if (loud) { vocabulary.add(w.key); if (i) pairs.add(`${list[i - 1]!.key} ${w.key}`); }
      });
    };
    const [own = '', near = ''] = row.words.split('/');
    add(words(own), 1);
    add(words(near), TOUCH);
    add(words(row.title), 0.85);
    if (row.group) add(words(row.group), 0.5);
    if (row.text) add(words(row.text), 0.3, false);
    return { row, pairs, words: [...worth.values()] };
  });

  type Entry = Array<{ not: boolean; any: Word[] }>;
  const entries = (list: string[]): Entry[] => list.map((entry) => entry.split(' ').map((one) => ({ not: one[0] === '!', any: one.replace('!', '').split('|').map((x) => word(x.normalize('NFD'))) })));
  const low = entries(lists.low), poison = entries(lists.poison), chest = entries(lists.chest), danger = entries(lists.danger), loss = entries(lists.loss);
  const signs = new Set([...chest, ...danger, ...poison].flat().filter((one) => !one.not).flatMap((one) => one.any.map((w) => w.key)));
  /** a whole word of a list: the same (one sound alone, "aa", letter by letter), a longer form of it, or (long words) one slip away */
  const whole = (typed: Word, x: Word): boolean =>
    typed.raw === x.raw || (x.key.length > 1 && typed.key === x.key) || (x.key.length >= 5 && typed.key.startsWith(x.key)) || (x.key.length >= 6 && typed.key[0] === x.key[0] && near(typed.key, x.key, 1));
  const says = (typed: Word[], list: Entry[]): boolean => list.some((entry) => entry.every((one) => one.not !== one.any.some((x) => typed.some((t) => whole(t, x)))));

  return (text) => {
    let typed: Word[] = words(text);
    const everything = typed;
    /* "check up", "x ray", "whats app": two words that the lists write as one */
    typed = typed.reduce<Word[]>((out, w) => {
      const last = out[out.length - 1], joined = last && word(last.raw + w.raw);
      if (joined && joined.key.length >= 4 && vocabulary.has(joined.key) && !vocabulary.has(last.key) && !small.has(last.key)) out[out.length - 1] = joined;
      else out.push(w);
      return out;
    }, []);
    const ending = !/\s$/.test(text) ? typed[typed.length - 1] : undefined;   // the word still being typed
    let look = typed.filter((w) => !small.has(w.key) && w.raw.length > 1);
    if (look.length > 1 && ending && look.includes(ending) && ending.key.length < 4 && [...small].some((s) => s.startsWith(ending.key))) look = look.filter((w) => w !== ending);
    if (!look.length) look = typed.filter((w) => alone.has(w.key));
    if (!look.length) look = typed.filter((w) => names.has(w.key));

    const alarm = says(everything, low) ? 'low' : says(everything, poison) ? 'poison' : says(everything, chest) ? 'chest' : says(everything, danger) ? 'danger' : null;
    const lost = says(everything, loss);
    if (lost || !look.length) return { empty: !alarm && !lost, hits: [], weak: false, close: false, alarm, loss: lost, marks: () => [] };

    /* ---------- score ---------- */
    const each = look.map((t) => {
      /* a listed word that is truly the typed one silences those that only look like it */
      const all = index.map((x) => x.words.map((l) => { const f = fit(t, l.w, t === ending); return l.loud || f >= 0.7 ? f : 0; }));
      const top = Math.max(...all.flat());
      const enough = top >= 0.95 && t.key.length < 4 && (t !== ending || t.raw.length > 2) ? 0.95 : top >= 0.7 ? 0.7 : 0;
      const fits = index.map((x, i) => {
        let best = 0, loud = false, own = false;
        x.words.forEach((l, j) => {
          const f = all[i]![j]! >= enough ? all[i]![j]! * l.n : 0;
          if (f > best) { best = f; loud = l.loud; own = l.n > TOUCH; }
        });
        return { n: best, loud, own };
      });
      const holders = fits.filter((f) => f.loud && f.n > 0).length;
      return { t, enough, fits, sign: signs.has(t.key), number: /^\d+$/.test(t.key), weight: Math.log(1 + rows.length / Math.max(1, holders)) };
    });
    const following = typed.slice(1).map((w, i) => ({ pair: `${typed[i]!.key} ${w.key}`, small: small.has(w.key) || small.has(typed[i]!.key) }));
    const scored = index.map((x, i) => {
      let score = 0, held = 0, loud = false, sure = false;
      each.forEach((t) => { const f = t.fits[i]!; score += f.n * t.weight; if (f.loud && f.n > 0) { held += f.own && !t.sign ? 2 : x.row.kind === 'question' ? 1 : 0; loud = true; } sure ||= f.own; });
      const pairs = loud ? following.filter((f) => x.pairs.has(f.pair)) : [], beside = pairs.length;   // two words that stand side by side there too
      score += beside * 0.8;
      return { i, row: x.row, score: x.row.kind === 'question' ? score * FIRST : score, loud, sure: sure || beside > 0, held: held > 1 || pairs.some((f) => !f.small) };
    });
    const red = !!alarm && alarm !== 'low';
    const pool = red ? scored.filter((x) => x.held) : scored.some((x) => x.loud) ? scored.filter((x) => x.loud) : scored.filter((x) => x.score > 0);
    pool.sort((a, b) => b.score - a.score);
    const best = pool[0]?.score ?? 0;
    const known = each.reduce((n, t) => n + (t.fits.some((f) => f.n > 0) ? t.weight : 0), 0);
    const unknown = each.reduce((n, t) => n + (t.fits.some((f) => f.n > 0) || t.number ? 0 : t.weight), 0);   // an age or a sum that fits nothing says nothing
    const weak = unknown > known || !pool.some((x) => x.sure);
    let problems = 0;
    const top = pool.filter((x) => x.score >= best * ENOUGH && (x.row.kind === 'question' || ++problems <= PROBLEMS)).slice(0, weak || red ? NEAR_MOST : MOST);
    const hits = top.map((x): Hit => ({ id: x.row.id, kind: x.row.kind }));
    if (red) {
      const always = lists.urgent[0]!, place = (h: Hit): number => (h.kind === 'problem' ? 2 : lists.urgent.includes(h.id) ? 0 : 1);
      if (!hits.some((h) => h.id === always) && rows.some((r) => r.id === always)) hits.push({ id: always, kind: 'question' });
      hits.sort((a, b) => place(a) - place(b));   // "chest pain and gas": the emergency, then the heart, then the stomach
    }
    const holds = (t: (typeof each)[number], x: { i: number }): boolean => t.fits[x.i]!.n > 0;
    const close = !red && look.length > 1 && !each.every((t) => t.number || top.some((x) => holds(t, x))) && top.every((x) => each.filter((t) => holds(t, x)).length <= look.length / 2);

    const marks = (t: string): Array<[number, number]> => words(t).filter((w) => !small.has(w.key) && each.some((x) => fit(x.t, w, x.t === ending) >= Math.max(0.6, x.enough))).map((w) => [w.from, w.to]);
    return { empty: false, hits, weak, close, alarm, loss: lost, marks };
  };
}
