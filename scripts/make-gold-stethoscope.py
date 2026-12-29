#!/usr/bin/env python3
"""make-gold-stethoscope.py: a one-off tool (not part of dev or build).

The stethoscope on Dr. Sanjay's desk has a gold chest-piece; the site's own picture (src/assets/plates/stethoscope.png) has a
steel one. This gives the same picture the desk's gold, so the page's last card shows the instrument the page opened with.
Only the chest-piece is touched: its steel is mapped, light for light, onto the desk's gold, its face onto cream.
Run from the website folder:  python3 scripts/make-gold-stethoscope.py   (needs Pillow and numpy)
"""
from pathlib import Path

import numpy as np
from PIL import Image

plates = Path(__file__).resolve().parent.parent / 'src/assets/plates'
im = np.asarray(Image.open(plates / 'stethoscope.png').convert('RGBA')).astype(np.float32)
h, w = im.shape[:2]
yy, xx = np.mgrid[0:h, 0:w]
r, g, b = im[..., 0], im[..., 1], im[..., 2]
light = (0.299 * r + 0.587 * g + 0.114 * b) / 255


def ramp(stops):
    at = [s[0] for s in stops]
    return np.stack([np.interp(light, at, [s[1][c] for s in stops]) for c in range(3)], -1)


gold = ramp([(0, (44, 28, 8)), (0.3, (112, 74, 26)), (0.55, (186, 132, 56)), (0.75, (228, 180, 98)), (0.92, (252, 226, 164)), (1, (255, 246, 214))])
cream = ramp([(0, (90, 70, 50)), (0.5, (206, 186, 160)), (0.68, (238, 224, 204)), (1, (255, 250, 240))])

# the chest-piece: this corner of the picture, and never the navy tube or rim (their blue stands clear of their red)
corner = np.clip((492 - xx) / 6, 0, 1) * np.clip((yy - 446) / 6, 0, 1)
steel = np.clip(1 - (b - r - 4) / 18, 0, 1) * corner
face = np.clip((1 - np.hypot((xx - 313.5) / 95, (yy - 517) / 58)) * 18, 0, 1)
steel_only = np.clip(steel * (1 - face), 0, 1)[..., None]
out = im[..., :3] * (1 - steel_only) + gold * steel_only
out = out * (1 - face[..., None]) + cream * face[..., None]
Image.fromarray(np.dstack([np.clip(out, 0, 255), im[..., 3]]).astype(np.uint8), 'RGBA').save(plates / 'stethoscope-gold.png')
print('stethoscope-gold.png written')
