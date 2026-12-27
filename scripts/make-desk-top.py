"""make-desk-top.py: a one-off tool (not part of dev or build). Dr. Meera's desk seen from above, the ground her question cards
lie on (components/doctor/AskDesk.astro). It is the wood of the desk in the first picture of her page, not a new one: the strip of
desk between its back and its front edge is taken from src/assets/desk/gynaecologist-room.webp, its light and shade are taken out
(the page lays its own light on it), the grain is drawn a little wider, as it looks from above, and three lengths of it are laid
side by side with soft joins. Writes gynaecologist-top.webp (laptops) and gynaecologist-top-phone.webp beside it.
Needs numpy and Pillow. Run from the website folder:  python3 scripts/make-desk-top.py"""
import os
import numpy as np
from PIL import Image, ImageFilter

DESK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'desk')
WOOD = (229, 194, 173)      # the desk's middle tone in the picture's own light
TOP, FOOT = 536, 930        # the desk between its back and its front edge, in the picture's pixels


def soft(a, x, y):
    """a wide soft blur, each channel on its own, edges repeated"""
    h, w, _ = a.shape
    small = Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize((max(2, w // 8), max(2, h // 8)), Image.LANCZOS)
    pad = 40
    s = np.pad(np.asarray(small).astype('float32'), ((pad, pad), (pad, pad), (0, 0)), mode='reflect')
    img = Image.fromarray(s.astype('uint8')).filter(ImageFilter.GaussianBlur((x / 8, y / 8)))
    img = img.crop((pad, pad, pad + small.width, pad + small.height)).resize((w, h), Image.BICUBIC)
    return np.asarray(img).astype('float32')


room = np.asarray(Image.open(os.path.join(DESK, 'gynaecologist-room.webp')).convert('RGB')).astype('float32')[TOP:FOOT]
grain = room - soft(room, 80, 44)                 # what is left is the grain itself and its slow changes of tone
rng = np.random.default_rng(7)


def length(x, width, tall, flip):
    """one length of wood: a piece of the grain, drawn `tall` high"""
    a = grain[:, x:x + width]
    a = a[::-1] if flip else a
    lo, hi = a.min(), a.max()
    out = [np.asarray(Image.fromarray(a[..., c]).resize((width, tall), Image.BICUBIC)) for c in range(3)]
    return np.clip(np.stack(out, -1), lo, hi)


def top(width, height, starts):
    """lengths laid one below the other, 150 px of each lying softly over the next"""
    over, tall = 150, 0
    n = len(starts)
    tall = int(np.ceil((height + over * (n - 1)) / n))
    out = np.zeros((height + 4, width, 3), 'float32')
    weight = np.zeros((height + 4, 1, 1), 'float32')
    for i, x in enumerate(starts):
        a = length(x, width, tall, i % 2 == 1)
        w = np.ones(tall, 'float32')
        ramp = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, over))
        if i:
            w[:over] = ramp
        if i < n - 1:
            w[-over:] = ramp[::-1]
        y = i * (tall - over)
        end = min(y + tall, height + 4)
        out[y:end] += a[:end - y] * w[:end - y, None, None]
        weight[y:end, 0, 0] += w[:end - y]
    out = (out / np.maximum(weight, 1e-3))[:height]
    # the slow figure of the wood: long, barely seen changes of tone along the grain
    yy, xx = np.mgrid[0:height, 0:width].astype('float32')
    figure = sum(a * np.sin(yy / p + 0.9 * np.sin(xx / q + f) + f) for a, p, q, f in ((2.6, 47, 520, 0.4), (1.9, 88, 760, 2.1), (1.4, 23, 410, 4.0)))
    return np.clip(np.array(WOOD) + out * 1.25 + figure[..., None] * np.array([1.0, 1.08, 1.12]) + rng.normal(0, 0.5, (height, width, 1)), 0, 255)


for name, size, starts, quality in (('gynaecologist-top', (2000, 1280), (1450, 0, 900), 80), ('gynaecologist-top-phone', (860, 1500), (2300, 300, 1700, 1000), 78)):
    img = Image.fromarray(top(*size, starts).astype('uint8'))
    path = os.path.join(DESK, f'{name}.webp')
    img.save(path, quality=quality, method=6)
    print(name, img.size, round(os.path.getsize(path) / 1024), 'KB')
