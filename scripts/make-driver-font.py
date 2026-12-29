"""make-driver-font.py: a one-off tool (not part of dev or build). The driver's card on Visit us (components/visit/DriverCard)
is written in Hindi letters on the English and Hinglish pages too, which do not load the site's Hindi faces (about 80 KB each).
This cuts from Noto Sans Devanagari only the letters of the card's Hindi lines (the clinic's name and address in data/practice.yaml,
and visit:driver.step1 and .step2), at the two weights it uses, as they are joined in those lines. When one of them changes, run it again.
Needs fontTools, brotli and uharfbuzz (pip install fonttools brotli uharfbuzz). Run from the website folder:
  python3 scripts/make-driver-font.py"""
import io
import os
import re
import uharfbuzz as hb
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS = os.path.join(SITE, 'public', 'fonts')
page = open(os.path.join(SITE, 'src', 'content', 'pages', 'visit', 'en.yaml'), encoding='utf-8').read()
card = page.split('\ndriver:', 1)[1]
lines = [re.search(rf'^  {key}: "(.+)"$', card, re.M).group(1) for key in ('step1', 'step2')]
clinic = open(os.path.join(SITE, 'src', 'data', 'practice.yaml'), encoding='utf-8').read().split('\nclinic:', 1)[1]
for key in ('name', 'line1'):
    lines.append(re.search(rf'^ +{key}:.*?\bhi: "([^"]+)"', clinic, re.M | re.S).group(1).replace('\\u00A0', ' '))

font = TTFont(os.path.join(FONTS, 'noto-sans-devanagari.woff2'))
axes = {a.axisTag for a in font['fvar'].axes}
limits = {'wght': (600, 700)}
if 'wdth' in axes:
    limits['wdth'] = 100
font = instancer.instantiateVariableFont(font, limits)
# the joined letters these lines really use (shaped word by word, as a browser does), with every letter a joining step passes through
# on the way: without those a step falls out of the cut, and a dot or a hook lands on its neighbour
raw = io.BytesIO()
font.flavor = None
font.save(raw)
words = sorted(set(re.findall(r'[\u0900-\u097F\u200C\u200D]+', ' '.join(lines))))


def joined(face, word, on_step=None):
    """The word as it is drawn: each letter's width and its shift."""
    buf = hb.Buffer()
    buf.add_str(word)
    buf.guess_segment_properties()
    if on_step:
        buf.set_message_func(lambda _: on_step(buf) or True)
    hb.shape(face, buf)
    return buf


used = set()
face = hb.Font(hb.Face(raw.getvalue()))
for word in words:
    joined(face, word, lambda b: used.update(g.codepoint for g in b.glyph_infos or []))
used = {g for g in used if g < len(font.getGlyphOrder())}   # before the first step a buffer holds characters (from 0x0900), not letters of the face
options = subset.Options()
options.layout_features = ['*']
options.layout_closure = False
cut = subset.Subsetter(options)
cut.populate(text=''.join(lines), gids=used)
raw.seek(0)
font = TTFont(raw)   # read afresh: the instanced font does not keep every letter's weights in memory
cut.subset(font)
# the proof: the cut draws every word with the same letters, in the same places (a unit or two apart is rounding), as the full face
small = io.BytesIO()
font.save(small)
faces = [(hb.Font(hb.Face(b.getvalue())), TTFont(io.BytesIO(b.getvalue())).getGlyphSet()) for b in (raw, small)]
order = [TTFont(io.BytesIO(b.getvalue())).getGlyphOrder() for b in (raw, small)]
for word in words:
    whole, part = [], []
    for (f, shapes), names, seen in zip(faces, order, (whole, part)):
        buf = joined(f, word)
        for g, at in zip(buf.glyph_infos, buf.glyph_positions):
            pen = BoundsPen(shapes)
            shapes[names[g.codepoint]].draw(pen)
            seen.append((at.x_advance, at.x_offset, at.y_offset, *(pen.bounds or ())))
    if len(whole) != len(part) or any(len(a) != len(b) or any(abs(x - y) > 2 for x, y in zip(a, b)) for a, b in zip(whole, part)):
        raise SystemExit(f'driver-deva: {word} is not joined as in the full face')
font.flavor = 'woff2'
out = os.path.join(FONTS, 'driver-deva.woff2')
font.save(out)
print('driver-deva', round(os.path.getsize(out) / 1024, 1), 'KB')
