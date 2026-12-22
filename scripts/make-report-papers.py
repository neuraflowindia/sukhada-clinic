"""make-report-papers.py: a one-off tool (not part of dev or build). Draws "Old reports" for What to bring on Visit us
(components/visit/Bring): a few loose sheets, fanned out as they come out of an envelope, seen from the same height and in the same
light as the three pictures beside it (medicines, diary, pregnancy file). Every sheet is a real curved surface: it is projected,
lit and throws its own shadow on the sheets under it. Nothing on the sheets can be read: rows, a small table, a heart trace.
Needs numpy and Pillow. Run from the website folder, then `npm run images`:
  python3 scripts/make-report-papers.py
Writes src/assets/bring/bring-reports.png and its size in bring-meta.json."""
import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(SITE, 'src', 'assets', 'bring')
SS = 3                      # drawn three times larger
CW, CH = 480 * SS, 420 * SS
ORIGIN = (212 * SS, 352 * SS)   # where the world's middle front lies
PITCH = math.radians(51)
D = 900.0
W, H = 200.0, 282.0         # a sheet, in the other pictures' pixels
TW, TH = 920, 1290          # its drawing
rng = np.random.default_rng(7)

NAVY, INK, ROSE, GOLD = (52, 74, 134), (120, 120, 132), (214, 160, 158), (201, 160, 74)


def sheet(kind):
    paper = {'table': (255, 250, 243), 'trace': (254, 240, 236), 'form': (252, 243, 230), 'slip': (248, 233, 208), 'blue': (236, 240, 248)}[kind]
    im = Image.new('RGB', (TW, TH), paper)
    d = ImageDraw.Draw(im)
    def rows(y, n, x0=90, x1=830, gap=46, col=(203, 199, 194)):
        for i in range(n):
            d.rounded_rectangle((x0, y + i * gap, x0 + (x1 - x0) * float(rng.uniform(0.62, 1)), y + i * gap + 13), 6, fill=col)
        return y + n * gap
    d.rounded_rectangle((90, 84, 150, 144), 30, fill=NAVY if kind != 'trace' else ROSE)
    d.rounded_rectangle((176, 92, 520, 112), 8, fill=(108, 124, 166) if kind != 'trace' else (190, 150, 150))
    d.rounded_rectangle((176, 126, 420, 140), 7, fill=(196, 196, 202))
    if kind == 'table':
        y = rows(212, 3)
        y += 34
        d.rounded_rectangle((90, y, 830, y + 56), 8, fill=(206, 216, 238))
        for r in range(7):
            yy = y + 56 + r * 62
            if r % 2:
                d.rectangle((90, yy, 830, yy + 62), fill=(243, 240, 233))
            for x0, x1 in ((112, 330), (420, 520), (640, 760)):
                d.rounded_rectangle((x0, yy + 24, x0 + (x1 - x0) * float(rng.uniform(0.7, 1)), yy + 38), 6, fill=(168, 168, 178) if x0 != 420 else (120, 132, 168))
        rows(y + 56 + 7 * 62 + 50, 3, x1=640)
    elif kind == 'trace':
        for x in range(60, 870, 27):
            d.line((x, 200, x, 1190), fill=(244, 214, 209), width=2 if (x - 60) % 135 else 4)
        for y in range(200, 1200, 27):
            d.line((60, y, 870, y), fill=(244, 214, 209), width=2 if (y - 200) % 135 else 4)
        for base in (380, 650, 920):
            pts = []
            for x in range(60, 871, 3):
                p = ((x - 60) % 162) / 162
                v = 14 * math.exp(-((p - .2) / .035) ** 2) - 16 * math.exp(-((p - .36) / .012) ** 2) + 124 * math.exp(-((p - .4) / .014) ** 2) - 34 * math.exp(-((p - .445) / .014) ** 2) + 26 * math.exp(-((p - .68) / .055) ** 2)
                pts.append((x, base - v))
            d.line(pts, fill=(70, 66, 84), width=7, joint='curve')
    else:
        y = rows(220, 5)
        rows(y + 40, 6)
        rows(y + 370, 4, x1=600)
    # paper: a breath of fibre
    a = np.asarray(im).astype(np.float32)
    n = np.asarray(Image.fromarray((rng.random((TH // 3, TW // 3)) * 255).astype(np.uint8)).resize((TW, TH), Image.BICUBIC)).astype(np.float32) / 255 - .5
    return np.clip(a + n[..., None] * 5, 0, 255)


def project(x, y, z):
    depth = y * math.cos(PITCH) - z * math.sin(PITCH)
    k = D / (D + depth)
    return ORIGIN[0] + x * k * SS, ORIGIN[1] - (y * math.sin(PITCH) + z * math.cos(PITCH)) * k * SS


def surface(cx, cy, rot, base, curl):
    """The sheet's points: u to the right, v from its front edge to the back."""
    nu, nv = 1150, 1560
    u, v = np.meshgrid((np.arange(nu) + .5) / nu, (np.arange(nv) + .5) / nv)
    fr, fl, wave = curl
    z = base + fr * np.clip(u - v - .34, 0, None) ** 2 * 60 + fl * np.clip((1 - u) - v - .4, 0, None) ** 2 * 60 + wave * (np.sin(u * 3.0 + 1.1) * .5 + .5) * (1 - v * .6)
    X, Y = (u - .5) * W, v * H
    r = math.radians(rot)
    return u, v, cx + X * math.cos(r) - Y * math.sin(r), cy + X * math.sin(r) + Y * math.cos(r), z


def splat(px, py, values, weight=None):
    ix, iy = px.astype(np.int32).ravel(), py.astype(np.int32).ravel()
    ok = (ix >= 0) & (ix < CW) & (iy >= 0) & (iy < CH)
    at = iy[ok] * CW + ix[ok]
    n = np.bincount(at, minlength=CW * CH).astype(np.float32)
    out = np.stack([np.bincount(at, values[..., c].ravel()[ok], minlength=CW * CH) for c in range(values.shape[-1])], -1) / np.maximum(n, 1)[:, None]
    return out.reshape(CH, CW, -1), n.reshape(CH, CW) > 0


def solid(mask):
    im = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    return np.asarray(im).astype(np.float32) / 255


rgb = np.zeros((CH, CW, 3), np.float32)
alpha = np.zeros((CH, CW), np.float32)
DARK = np.array((58, 38, 28), np.float32)


def shade(mask, sigma, amount):
    """a soft shadow over what is there, and over the bare table round it (as pure dark, like the other cuts)"""
    global rgb, alpha
    m = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sigma * SS))).astype(np.float32) / 255 * amount
    out = m + alpha * (1 - m)
    rgb = np.where(out[..., None] > 0, (DARK * m[..., None] + rgb * (alpha * (1 - m))[..., None]) / np.maximum(out, 1e-4)[..., None], rgb)
    alpha = out


sheets = [
    ('slip', -22, 30, 19, 0.0, (0.0, 0.8, 1.0)),
    ('trace', 34, 20, -21, 1.4, (1.3, 0.0, 1.6)),
    ('form', -6, 22, 9, 2.8, (0.5, 0.6, 2.0)),
    ('trace', 14, 9, -10, 4.2, (1.2, 0.3, 2.0)),
    ('table', -12, 0, 2, 5.6, (1.9, 0.4, 2.4)),
]
L = np.array((-.42, -.3, .86)); L /= np.linalg.norm(L)
for kind, cx, cy, rot, base, curl in sheets:
    u, v, X, Y, Z = surface(cx, cy, rot, base, curl)
    # its shadow falls to the right and a little back, further where the paper lifts
    lift = Z - base + 1.4
    sx, sy = project(X + lift * .62 + 1.0, Y + lift * .2 - .8, np.full_like(Z, max(0, base - 1.5)))
    _, m = splat(sx, sy, np.ones(X.shape + (1,), np.float32))
    shade(solid(m), 1.2, .26)
    shade(solid(m), 6, .17)
    tex = sheet(kind)
    col = tex[((1 - v) * (TH - 1)).astype(int), (u * (TW - 1)).astype(int)]
    du = np.stack([np.gradient(q, axis=1) for q in (X, Y, Z)], -1)
    dv = np.stack([np.gradient(q, axis=0) for q in (X, Y, Z)], -1)
    n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lit = np.clip((n @ L), 0, 1) / L[2]
    warm = 1 - .055 * u - .05 * (1 - v)           # the light comes from the upper left
    col = np.clip(col * (np.clip(.3 + .7 * lit, .5, 1.06) * warm)[..., None] * np.array((1.0, .978, .945)), 0, 255)
    # the thin edge of the paper: a line lighter in front, darker at the right
    edge = np.minimum.reduce([u * W, (1 - u) * W, v * H, (1 - v) * H])
    col = np.where((edge < .55)[..., None], col * .9, col)
    px, py = project(X, Y, Z)
    img, m = splat(px, py, col)
    # fill the pinholes the splatting leaves
    k = solid(m)
    hole = (k > 0) & ~m
    if hole.any():
        near = np.asarray(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))).astype(np.float32)
        img[hole] = near[hole]
    rgb = rgb * (1 - k[..., None]) + img * k[..., None]
    alpha = k + alpha * (1 - k)
    last = (cx, cy, rot, base, curl)

# the gold clip at the top left of the upper sheet: one bent wire, its light and its shadow
big = 2
clip = [(0, 0), (0, 34), (1.6, 38.4), (6, 40), (10.4, 38.4), (12, 34), (12, -4), (10.8, -7.4), (7.4, -9), (4, -7.4), (2.8, -4), (2.8, 27), (4, 29.6), (6.4, 30.6), (8.6, 29.6), (9.4, 27), (9.4, 4)]
cx, cy, rot, base, curl = last
r = math.radians(rot)
def at(p, dz=1.2, ox=0.0, oy=0.0):
    x, y = -62 + p[0] + ox, H - 30 + p[1] * .82 + oy
    return project(cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r), base + dz)
def wire(color, width, **k):
    im = Image.new('L', (CW * big, CH * big), 0)
    pts = [tuple(c * big for c in at(p, **k)) for p in clip]
    ImageDraw.Draw(im).line(pts, fill=255, width=round(width * SS * big), joint='curve')
    return np.asarray(im.resize((CW, CH), Image.LANCZOS)).astype(np.float32) / 255
shade(wire(None, 2.6, dz=0, ox=1.2, oy=-1.6), .8, .42)
for color, width, k in (((150, 108, 38), 2.7, {}), ((214, 172, 84), 1.9, dict(ox=-.15, oy=.2)), ((255, 236, 184), .7, dict(ox=-.45, oy=.5))):
    m = wire(color, width, **k)
    rgb = rgb * (1 - m[..., None]) + np.array(color, np.float32) * m[..., None]
    alpha = np.maximum(alpha, m)

pic = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')
# reduce with the colour weighted by its own cover, so no dark rim appears
p = np.asarray(pic).astype(np.float32); a = p[..., 3:] / 255
sm = lambda x: np.stack([np.asarray(Image.fromarray(x[..., c]).resize((CW // SS, CH // SS), Image.BOX)) for c in range(x.shape[-1])], -1)
ca, cc = sm(a), sm(p[..., :3] * a)
small = np.dstack([np.clip(cc / np.maximum(ca, 1e-4), 0, 255), ca * 255]).astype(np.uint8)
ys, xs = np.where(small[..., 3] > 4)
box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
out = Image.fromarray(small, 'RGBA').crop(box)
out.save(os.path.join(OUT, 'bring-reports.png'), optimize=True)
solid_rows = np.where((small[..., 3] > 235).sum(1) > 3)[0]
path = os.path.join(OUT, 'bring-meta.json')
meta = json.load(open(path))
meta['pieces']['reports'] = {'w': out.width, 'h': out.height, 'foot': int(box[3] - 1 - solid_rows.max())}
json.dump(meta, open(path, 'w'), indent=1); open(path, 'a').write('\n')
print('bring-reports', out.size, 'KB', round(os.path.getsize(os.path.join(OUT, 'bring-reports.png')) / 1024), meta['pieces']['reports'])
