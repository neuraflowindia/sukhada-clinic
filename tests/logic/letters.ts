/* letters.ts — which letters a font file of the site holds: the fonts cut for one page (the hand on the plan sheet and on the
   check-up's report, the driver's card) hold only what stands there. */
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

/** The letters a font file holds (its "cmap" table, format 4 or 12), read from the web's packed form of a font. */
export function lettersOf(file: string): (letter: string) => boolean {
  const b = readFileSync(new URL(`../../public/fonts/${file}`, import.meta.url));
  const tables = b.readUInt16BE(12);
  let p = 48, before = 0, cmap = -1, length = 0;
  const num = (): number => { let v = 0; for (;;) { const x = b[p++]!; v = v * 128 + (x & 127); if (!(x & 128)) return v; } };
  for (let i = 0; i < tables; i += 1) {
    const flags = b[p++]!, tag = flags & 63, how = flags >> 6;
    if (tag === 63) p += 4;
    let size = num();
    if ((tag === 10 || tag === 11) ? how !== 3 : how !== 0) size = num(); // the outlines and their list are stored another way
    if (tag === 0) { cmap = before; length = size; } // "cmap" is number 0 on the packed form's own list
    before += size;
  }
  if (cmap < 0) throw new Error(`${file}: no cmap table`);
  const t = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(cmap, cmap + length), held = new Set<number>();
  for (let i = 0; i < t.readUInt16BE(2); i += 1) {
    const s = t.readUInt32BE(8 + i * 8), format = t.readUInt16BE(s);
    if (format === 4) {
      const n = t.readUInt16BE(s + 6) / 2;
      for (let k = 0; k < n; k += 1) for (let c = t.readUInt16BE(s + 16 + 2 * n + 2 * k); c <= t.readUInt16BE(s + 14 + 2 * k) && c < 0xffff; c += 1) held.add(c);
    } else if (format === 12) {
      for (let k = 0; k < t.readUInt32BE(s + 12); k += 1) for (let c = t.readUInt32BE(s + 16 + 12 * k); c <= t.readUInt32BE(s + 20 + 12 * k); c += 1) held.add(c);
    }
  }
  return (letter) => held.has(letter.codePointAt(0)!);
}
