/* make-entrance-layers.mjs — a one-off tool (not part of dev or build): cuts the porcelain things of the Visit us page out of their
   pictures (chunk 11 plan §5; the method of make-desk-layers.mjs).
   Run from the website folder:
     node scripts/make-entrance-layers.mjs [folder with the pictures]
   Default folder: the project folder's 0003-generated-assets/00000-ai-images/. Reads entrance-model-v1 and its …-empty (for the
   auto; the rest of that picture, a clinic that does not exist, is no longer used: the way in shows photographs of the real one),
   and bring-table-v1 with its …-empty; the pregnancy file comes from bring-table-v2. The fourth thing to bring, the loose reports,
   is drawn by scripts/make-report-papers.py.
   The two pictures of one scene are the same room and differ by 2 to 5 of 255 levels where nothing stands. So a thing is where they
   differ clearly. A thing is written as two parts laid together: its own pixels inside its outline, and its shadow as pure dark, as
   strong as the room gets darker there, so that it falls rightly on any ground (the auto stands on the map and on the driver's card,
   the four things also on the phone's plain ground).
   Writes src/assets/entrance/entrance-auto.png, and src/assets/bring/: bring-<thing>.png and bring-meta.json (each picture's size,
   and how much of its shadow lies below its foot). Prints how far the pieces, laid back, are from the picture. */
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pics = path.resolve(process.argv[2] ?? path.join(site, '../../0003-generated-assets/00000-ai-images'));
const outE = path.join(site, 'src/assets/entrance'), outB = path.join(site, 'src/assets/bring');
await Promise.all([mkdir(outE, { recursive: true }), mkdir(outB, { recursive: true })]);

const load = async (name) => { const { data, info } = await sharp(path.join(pics, `${name}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, W: info.width, H: info.height }; };
const gray = (data, w, h) => sharp(data, { raw: { width: w, height: h, channels: 1 } });
const blur = (data, w, h, sigma) => gray(data, w, h).blur(sigma).extractChannel(0).raw().toBuffer();
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
/** a drawn outline (an SVG path in source pixels; later parts are its windows) as a mask over a box, its edge smooth */
const drawn = async (d, x0, y0, w, h) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${d}" transform="translate(${-x0} ${-y0})" fill="#fff" fill-rule="evenodd"/></svg>`)).extractChannel(3).raw().toBuffer();
const SHADOW = [58, 38, 28];

/** Cuts one thing out of `a` (with it) and `b` (the same room without it).
    outline: the thing's own edge, drawn (a cream thing on a cream ground cannot be found by its colour)
    left, right: over how many pixels the shadow dies away towards that side of the box */
async function cut(a, b, file, { box: [x0, y0, x1, y1], outline, left = 10, right = 10 }) {
  const w = x1 - x0, h = y1 - y0, n = w * h, { W } = a;
  const dark = Buffer.alloc(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + y0) * W + x + x0) * 3, o = y * w + x;
    let down = 0;
    for (let c = 0; c < 3; c++) { down += (b.data[i + c] - a.data[i + c]) / Math.max(30, b.data[i + c] - SHADOW[c]); }
    dark[o] = Math.round(255 * clamp01(down / 3 - 0.02));
  }
  const solid = await drawn(outline, x0, y0, w, h);
  /* the shadow: smooth, gone at the box's rim, and never the noise between the two pictures */
  const smooth = await blur(dark, w, h, 1.6), wide = await blur(dark, w, h, 7);
  const rgba = Buffer.alloc(n * 4);
  let sum = 0, bx0 = w, by0 = h, bx1 = 0, by1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = ((y + y0) * W + x + x0) * 3, k = solid[i] / 255;
    const rim = ease(Math.min(x / left, (w - 1 - x) / right, y / 10, (h - 1 - y) / 10));
    const sh = rim * ease((wide[i] / 255 - 0.018) / 0.05) * (smooth[i] / 255);
    const al = k + (1 - k) * sh;
    for (let c = 0; c < 3; c++) {
      rgba[i * 4 + c] = al > 0 ? Math.round((k * a.data[s + c] + (1 - k) * sh * SHADOW[c]) / al) : 0;
      sum += Math.abs(rgba[i * 4 + c] * al + b.data[s + c] * (1 - al) - a.data[s + c]);
    }
    rgba[i * 4 + 3] = Math.round(255 * al);
    if (al > 0.012) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  }
  const crop = { left: bx0, top: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).extract(crop).png().toFile(file);
  console.log(path.basename(file), crop.width, '×', crop.height, `laid back: ${(sum / (n * 3)).toFixed(2)} of 255 from the picture`);
  return { x: x0 + bx0, y: y0 + by0, w: crop.width, h: crop.height };
}

/* ---------- 1. the auto ---------- */
{
  const [a, b] = await Promise.all(['entrance-model-v1', 'entrance-model-v1-empty'].map(load));
  const auto = 'M132.6 790.6 L137 733 C141 722 145 714 151 709 C157 704 163 701.4 170 700.2 L210 697.2 L270 699 L330 705.4 C334 706.6 336.4 708 337.6 710.4 L339.4 715 L365.8 768.4 L366.8 771.8 L370.6 780.8 L370.6 784 L370.4 787.6 L372 789.6 L377.4 789.4 C379.4 792 380 794 380 797 L379 806.6 L376.6 810 L369.6 810.2 L368.8 815 L364.4 819.8 C368 819 370 818.9 372.6 819.2 C378 820 382 822 386 825.4 C390 829 393 833 394.6 837.4 L393 839.8 L386 840 C391 845 394 852 394.2 860 C394 874 383 884.8 368.8 884.9 C354 884.6 342.6 874 342.1 860 L342.2 857 C339 860.4 335 862 330 862.8 L310 863.5 L215.4 862.9 L210 863.4 C208 872 202 877 195 879.2 C191 884 186 888 180 889.2 C174 890.2 169 890 163.8 889.4 C154 886 148.6 880 147.7 872.4 L147.1 865 L147 858.4 L143.4 858.4 L142.6 867.2 L138 869.8 L136.7 868.6 L137.2 854.8 L131.2 854.4 C128.6 853.8 127.8 853 127.6 851 L127.3 844 C128 841 129 840 130.8 838.8 L130.8 827.6 L133.2 826.2 L133.5 796 L131.8 792 Z'
    + ' M207.1 768 L207.4 739 C208 735 210 732.4 213.8 731.4 L258.4 728 L258.4 798 C257 795 255.6 793.8 253.6 792.8 C250 791.4 246 790.8 242.4 790.8 L217.2 790.6 L215.8 783.6 C214.8 777 214 773 212.8 770.6 C211.8 769 210.6 768.5 209.4 768.4 Z'
    + ' M269.8 728.2 L322 728.8 L326.4 755 L327.9 773 L327.7 783 L327.2 806.6 L324.6 836.6 L322.2 847.2 L303.7 847.2 L303.5 823 C303.4 820 302.4 818.4 300 817.8 L296.6 817.4 L273.2 817.4 L273.2 806.6 C273 805 272 804.6 270.2 804.4 L269.9 800 Z';
  await cut(a, b, path.join(outE, 'entrance-auto.png'), { box: [112, 684, 416, 906], outline: auto });
}

/* ---------- 2. what to bring ---------- */
{
  const [a, b, file] = await Promise.all(['bring-table-v1', 'bring-table-v1-empty', 'bring-table-v2'].map(load));
  const f = (n) => path.join(outB, `bring-${n}`);
  const kept = JSON.parse(await readFile(f('meta.json'), 'utf8').catch(() => '{"pieces":{}}')).pieces.reports;
  const pieces = {};
  pieces.medicines = await cut(a, b, f('medicines.png'), { box: [390, 550, 720, 860], left: 22, outline: 'M417.8 584 C420 575 441 569.4 463.4 569.4 C486 569.4 507 575 509.2 584 L509.2 607 C508.8 610.6 507 612.6 504.8 613.8 L505.4 617 C517 620.6 524 628 524.2 638 L524.2 647 L549 642.6 C557 641.6 561.6 645 563.4 651 L593.8 752 L593.8 755.6 L628 749.8 C637 748.6 645 749.8 650 753.6 L688 791.6 C691.4 796 690.6 801.6 685 803.8 L551 830.6 C541 831.8 533 830 529 825 L497.4 784 C495 779.6 497 775.6 502 773.6 L519 769 L513.6 752.6 C503 759 484 763.6 463 763.6 C434 763.4 408 756 402.4 744 C401 741 400.8 738 400.8 734 L400.8 644 C401 631 408 622 421.8 617 L422 613.8 C419.6 612.6 418 610.6 417.8 607 Z' });
  pieces.diary = await cut(a, b, f('diary.png'), { box: [752, 610, 1112, 862], outline: 'M775.2 653 C776 643 782 636 790 634.6 L799 634.9 L806 632.9 L1012 632.9 C1024 633 1031 637 1033.6 646 L1062.6 780 C1063.6 786 1061.6 790.6 1057.6 792.6 L1063 816 C1064.4 824 1061 830 1054 830.8 L790 831.3 C778 830.6 771.4 823 771.4 812 Z' });
  pieces.pregnancy = await cut(file, b, f('pregnancy.png'), { box: [1108, 604, 1526, 868], outline: 'M1131 656 C1131 648 1136 645.6 1141 643.4 C1146 640 1145.6 634 1148 630 C1150 627 1153 625.8 1157 625.8 L1226 625.8 C1232 626 1234 629 1236 633 C1238 637.4 1241 639.8 1246 639.9 L1402 640 C1411 640 1417 644 1418.4 650 L1419.4 653.4 L1426 656 L1433.6 661.4 L1438.8 666 L1443 671 L1445.6 676 L1469.6 821 C1470.4 826 1469 828.6 1465.6 829.4 C1464 832 1461 832.8 1457 832.8 L1448 833.4 C1443 836.6 1436 837 1428 837 L1148 837.4 C1137 837 1130.6 830 1130.6 820 L1130.4 808 Z' });
  const FEET = 835;   // where the things stand on their table
  const out = Object.fromEntries(Object.entries(pieces).map(([n, p]) => [n, { w: p.w, h: p.h, foot: p.y + p.h - FEET }]));
  await writeFile(f('meta.json'), JSON.stringify({ pieces: { ...(kept && { reports: kept }), ...out } }, null, 1) + '\n');
}
