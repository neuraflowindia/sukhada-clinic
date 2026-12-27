"""make-call-report.py: a one-off tool (not part of dev or build). Prints real lines on the report that the doctor holds to the camera
in the video call on Visit us (components/visit/VideoVisits). The picture came with grey bars for words; this takes them off the
paper (the paper's own shade is laid over them) and prints four results in the site's letters, lying in the sheet's own perspective,
under the pen, the ring and the fingers. The ringed one is the three-month sugar: a little high, the kind of result a video visit is
enough for. Laboratory reports are printed in English in every language, so one picture serves all three.
Needs numpy and Pillow. Run from the website folder on the picture as it came (git show 1dc32f33:…/call-physician-hands.webp), then
`npm run images`:
  python3 scripts/make-call-report.py <the picture as it came>
Writes src/assets/visit/call-physician-hands.webp."""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONT = os.path.join(SITE, 'public', 'fonts', 'atkinson-hyperlegible-next-latin.woff2')
ROWS = [('Haemoglobin', '13.4'), ('Cholesterol', '182'), ('HbA1c', '6.1%'), ('Creatinine', '1.1'), ('Vitamin D', '32'), ('TSH', '2.4')]
# the sheet's four corners in the picture, and its own size; and where the pen's tip lies in the picture
QUAD = [(113, 488), (843, 414), (905, 1444), (167, 1490)]
TW, TH = 1460, 2020
TIP = (374, 914)

im = Image.open(sys.argv[1]).convert('RGBA')
a = np.asarray(im).astype(np.float32)
rgb, alpha = a[..., :3], a[..., 3:]
H, W = rgb.shape[:2]

# where the paper is
inside = Image.new('L', (W, H), 0)
ImageDraw.Draw(inside).polygon(QUAD, fill=255)
inside = np.asarray(inside) > 0
lo, hi = rgb.min(-1), rgb.max(-1)
chroma = hi - lo

# the bars beside the hand lie in its shadow: they are only a tint over it, so each is lifted off by the step between it and the paper
# next to it, and the shadow stays. Each: the left end, then its upper and lower edge there and at x = 420
BESIDE = [(215, 967.5, 991.5, 961, 985.5), (240, 1024, 1047, 1012.5, 1035.5), (240, 1089, 1112.5, 1077, 1100.5), (240, 1138, 1161, 1129.5, 1152.5), (234, 1203.5, 1228, 1193.5, 1218.5), (237, 1253.5, 1276.5, 1245.5, 1267.5)]
seam = np.zeros((H, W), bool)
for x0, t0, b0, t1, b1 in BESIDE:
    big = Image.new('L', (W * 4, H * 4), 0)
    end = 425.5 if t0 in (1024, 1253.5) else 432          # two of them stop here
    up, low = (t0 + (t1 - t0) * (end - x0) / (420 - x0)), (b0 + (b1 - b0) * (end - x0) / (420 - x0))
    ImageDraw.Draw(big).polygon([(x0 * 4, t0 * 4), (end * 4, up * 4), (end * 4, low * 4), (x0 * 4, b0 * 4)], fill=255)
    m = np.asarray(big.resize((W, H), Image.Resampling.BOX)).astype(np.float32) / 255
    # the step, column by column (it grows a little in the shadow), as a smooth curve
    c = rgb.max(-1) - rgb.min(-1)
    xs, steps = [], []
    for x in range(x0 + 6, int(end) - 8, 4):
        f = (x - x0) / (420 - x0)
        t, l = t0 + (t1 - t0) * f, b0 + (b1 - b0) * f
        on = [(yy, x + k) for yy in range(int(t) + 5, int(l) - 4) for k in range(4)]
        by = [(yy, x + k) for yy in [*range(int(t) - 9, int(t) - 3), *range(int(l) + 5, int(l) + 11)] for k in range(4)]
        on, by = ([p for p in q if c[p] < 44 and 100 < rgb[p].mean()] for q in (on, by))
        if len(on) > 40 and len(by) > 24:
            xs.append(x)
            steps.append(np.median([rgb[p] for p in on], 0) / np.median([rgb[p] for p in by], 0))
    fits = np.polynomial.polynomial.polyfit(np.array(xs) / 400, np.array(steps), 2)
    at = np.clip(np.arange(W), xs[0], xs[-1]) / 400
    tint = sum(fits[k][None] * at[:, None] ** k for k in range(3))[None]
    m = m * np.clip((62 - c) / 18, 0, 1) * (rgb.mean(-1) > 74)
    rgb = rgb / (1 - m[..., None] * (1 - tint))
    e = np.asarray(Image.fromarray(((m > 0.02) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))).astype(int) - np.asarray(Image.fromarray(((m > 0.98) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))).astype(int)
    seam |= e > 0
lo, hi = rgb.min(-1), rgb.max(-1)
chroma = hi - lo
smooth = np.stack([np.asarray(Image.fromarray(np.clip(rgb[..., c], 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(13))) for c in range(3)], -1).astype(np.float32)
seam &= (chroma < 60) & (rgb.mean(-1) > 96) & (smooth.max(-1) - smooth.min(-1) < 46)
rgb = np.where(seam[..., None], smooth, rgb)
beside = np.zeros((H, W), bool)
beside[952:1290, 200:428] = True

lum = rgb.mean(-1)
red = inside & (rgb[..., 0] - rgb[..., 1] > 26) & (np.abs(rgb[..., 1] - rgb[..., 2]) < 22) & (rgb[..., 0] > 110)
yy, xx = np.mgrid[0:H, 0:W]
red &= (yy > 815) & (yy < 950) & (xx > 180) & (xx < 860)


def grow(mask, n):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(n))) > 0


def soft(x, r):
    """a box blur twice over, on numbers"""
    x = np.asarray(x, np.float64)
    for _ in range(2):
        for axis in (0, 1):
            pad = [(r + 1, r) if k == axis else (0, 0) for k in (0, 1)]
            c = np.cumsum(np.pad(x, pad, mode='edge'), axis=axis)
            n = x.shape[axis]
            x = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(c, range(n), axis)) / (2 * r + 1)
    return x


# the paper's own shade: where a sheet's grey is as light as the lightest near it, darker towards the fingers. A bar is a clear step under it
plain = inside & (chroma < 58) & (lum > 96)
near = np.asarray(Image.fromarray(np.where(plain, lum, 0).astype(np.uint8)).filter(ImageFilter.MaxFilter(41))).astype(float)
near = soft(near, 12)
bar = plain & (chroma < 40) & (lum < near * 0.885) & (lum > near * 0.5)
bar &= ~beside
bar = grow(np.asarray(Image.fromarray((bar * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 0, 13)
paper = plain & ~bar & ~grow(red, 7) & (lum > near * 0.87)
far = 0.01                             # where no plain paper lies close by, a little of what lies further off
w = soft(paper * 1.0, 13) + far * soft(paper * 1.0, 45) + 1e-9
shade = np.stack([(soft(rgb[..., c] * paper, 13) + far * soft(rgb[..., c] * paper, 45)) / w for c in range(3)], -1)
over = grow(inside & ((chroma > 62) | (lum < near * 0.55)) & ~grow(red, 9), 3)
grain = np.random.default_rng(5).normal(0, 1.1, (H, W, 1))
keep = soft(((bar | grow(red, 9)) & ~over) * 1.0, 1)[..., None]
clean = rgb * (1 - keep) + (shade + grain) * keep

# what lies on the paper: the fingers, the pen, the ring
free = inside & ((np.abs(clean - shade).max(-1) < 26) | (beside & (chroma < 50) & (lum > 110)))
free = np.asarray(Image.fromarray((free * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255

# the print, flat, then laid into the sheet's perspective
flat = Image.new('L', (TW, TH), 0)
d = ImageDraw.Draw(flat)
pen = Image.new('L', (TW, TH), 0)


def letters(size, weight):
    f = ImageFont.truetype(FONT, size)
    f.set_variation_by_axes([weight])
    return f


d.text((150, 236), 'Blood report', font=letters(104, 700), fill=255, anchor='ls')
name, value = letters(124, 520), letters(136, 740)
step = 202
first = 858 - 2 * step
for i, (n, v) in enumerate(ROWS):
    y = first + i * step
    d.text((150, y), n, font=name, fill=205, anchor='ls')
    d.text((1330, y), v, font=value, fill=255, anchor='rs')
src = [(0, 0), (TW, 0), (TW, TH), (0, TH)]
m, b = [], []
for (x, y), (u, v) in zip(QUAD, src):
    m += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    b += [u, v]
coef = np.linalg.solve(np.array(m, float), np.array(b, float))


def lay(sheet):
    big = sheet.transform((W * 2, H * 2), Image.Transform.PERSPECTIVE, [coef[0] / 2, coef[1] / 2, coef[2], coef[3] / 2, coef[4] / 2, coef[5], coef[6] / 2, coef[7] / 2], Image.Resampling.BICUBIC)
    return np.asarray(big.resize((W, H), Image.Resampling.LANCZOS)).astype(np.float32) / 255


# the ring, drawn by hand round the third row: one turn and a little more, its end under the pen's tip
k = coef[6] * TIP[0] + coef[7] * TIP[1] + 1
tip = ((coef[0] * TIP[0] + coef[1] * TIP[1] + coef[2]) / k, (coef[3] * TIP[0] + coef[4] * TIP[1] + coef[5]) / k)
cx, cy, rx = TW / 2, first + 2 * step - 43, 668
full = 0.74                            # a ring drawn round words is fuller at its ends than an ellipse
far_x = abs((tip[0] - cx) / rx) ** (1 / full)
ry = (tip[1] - cy) / np.sqrt(1 - far_x ** 2) ** full
t1 = np.pi - np.arccos(far_x)
turn = np.linspace(t1 - 2 * np.pi * 1.02, t1, 900)
back = np.linspace(1, 0, 900)          # how much of the way is still to be drawn: the ring does not quite close on its own beginning
at = lambda v: np.sign(v) * np.abs(v) ** full
path = [(cx + at(np.cos(u)) * (rx - 8 * g), cy + at(np.sin(u)) * (ry + 24 * g * g * g) + 4 * np.sin(2 * u) * g) for u, g in zip(turn, back)]
ImageDraw.Draw(pen).line([(float(x), float(y)) for x, y in path], fill=255, width=11, joint='curve')
laid, ring = lay(flat), lay(pen)
ink = (laid * free)[..., None] * 0.94
out = clean * (1 - ink) + np.array([34, 46, 84], np.float32) * ink
ink = (ring * free)[..., None] * 0.92
out = out * (1 - ink) + np.array([178, 38, 52], np.float32) * ink
Image.fromarray(np.concatenate([np.clip(out, 0, 255), alpha], -1).astype(np.uint8)).save(os.path.join(SITE, 'src', 'assets', 'visit', 'call-physician-hands.webp'), quality=92, method=6)
