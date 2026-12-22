"""make-driver-font.py: a one-off tool (not part of dev or build). The driver's card on Visit us (components/visit/DriverCard)
is written in Hindi letters on the English and Hinglish pages too, which do not load the site's Hindi faces (about 80 KB each).
This cuts from Noto Sans Devanagari only the letters of the card's Hindi lines (the clinic's name and address in data/practice.yaml,
and visit:driver.step1 to .step3), at the two weights it uses, as they are joined in those lines. When one of them changes, run it again.
Needs fontTools, brotli and uharfbuzz (pip install fonttools brotli uharfbuzz). Run from the website folder:
  python3 scripts/make-driver-font.py"""
import io
import os
import re
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS = os.path.join(SITE, 'public', 'fonts')
words = open(os.path.join(SITE, 'src', 'content', 'pages', 'visit', 'en.yaml'), encoding='utf-8').read()
card = words.split('\ndriver:', 1)[1]
lines = [re.search(rf'^  {key}: "(.+)"$', card, re.M).group(1) for key in ('step1', 'step2', 'step3')]
clinic = open(os.path.join(SITE, 'src', 'data', 'practice.yaml'), encoding='utf-8').read().split('\nclinic:', 1)[1]
for key in ('name', 'line1'):
    lines.append(re.search(rf'^ +{key}:.*?\bhi: "([^"]+)"', clinic, re.M | re.S).group(1).replace('\\u00A0', ' '))

font = TTFont(os.path.join(FONTS, 'noto-sans-devanagari.woff2'))
axes = {a.axisTag for a in font['fvar'].axes}
limits = {'wght': (600, 700)}
if 'wdth' in axes:
    limits['wdth'] = 100
font = instancer.instantiateVariableFont(font, limits)
# the joined letters these lines really use (shaped word by word, as a browser does)
raw = io.BytesIO()
font.flavor = None
font.save(raw)
face = hb.Font(hb.Face(raw.getvalue()))
used = set()
for word in re.split(r'\s+', ' '.join(lines)):
    buf = hb.Buffer()
    buf.add_str(word)
    buf.guess_segment_properties()
    hb.shape(face, buf)
    used.update(g.codepoint for g in buf.glyph_infos)
options = subset.Options()
options.layout_features = ['*']
options.layout_closure = False
cut = subset.Subsetter(options)
cut.populate(text=''.join(lines), gids=used)
cut.subset(font)
font.flavor = 'woff2'
out = os.path.join(FONTS, 'driver-deva.woff2')
font.save(out)
print('driver-deva', round(os.path.getsize(out) / 1024, 1), 'KB')
