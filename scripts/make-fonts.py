"""make-fonts.py: a one-off tool (not part of dev or build): cuts from each Latin face the characters the site's own
words use, so a page fetches about 40 KB less. The outlines, axes and features are untouched, so nothing looks different.
The full files stay beside them for any other character (a name with an accent): src/styles/fonts.css gives each its own
unicode-range, so a full file is fetched only when a page really holds such a character.
Needs fontTools and brotli (pip install fonttools brotli). Run from the website folder:
  python3 scripts/make-fonts.py
CORE below and the ranges in fonts.css must be changed together."""
import os
from fontTools import subset
from fontTools.ttLib import TTFont

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'fonts')
CORE = [*range(0x20, 0x7F), 0xA0, 0xA9, 0xB0, 0xB7, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026,
        0x2039, 0x203A, 0x20B9, 0x2190, 0x2192, 0x2212]

for name in ('source-serif-4-roman-latin', 'source-serif-4-italic-latin', 'atkinson-hyperlegible-next-latin'):
    font = TTFont(os.path.join(FONTS, f'{name}.woff2'))
    options = subset.Options()
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.notdef_outline = True
    cut = subset.Subsetter(options)
    cut.populate(unicodes=CORE)
    cut.subset(font)
    font.flavor = 'woff2'
    out = os.path.join(FONTS, f'{name}-core.woff2')
    font.save(out)
    print(name, round(os.path.getsize(out) / 1024, 1), 'KB')

# The figures of the emergency page's plates, for its Hindi page only: digits and the few signs that stand in Hindi headings,
# held at weight 600 (about 3 KB; that page then never fetches the 38 KB roman cut above). Declared in
# src/components/emergency/emergency.css as 'VA Plate', with the same characters as its unicode-range.
from fontTools.varLib import instancer

PLATE = [0x20, 0x21, 0x28, 0x29, 0x2C, 0x2D, 0x2E, 0x2F, *range(0x30, 0x3B), 0x3F, 0xA0, 0xB7, 0x2013, 0x2019]
font = TTFont(os.path.join(FONTS, 'source-serif-4-roman-latin.woff2'))
axes = {a.axisTag: a for a in font['fvar'].axes}
font = instancer.instantiateVariableFont(font, {tag: 600 if tag == 'wght' else min(60, axes[tag].maxValue) for tag in axes})
options = subset.Options()
options.layout_features = ['kern', 'lnum', 'pnum', 'tnum']
options.hinting = False
cut = subset.Subsetter(options)
cut.populate(unicodes=PLATE)
cut.subset(font)
font.flavor = 'woff2'
out = os.path.join(FONTS, 'source-serif-4-plate.woff2')
font.save(out)
print('source-serif-4-plate', round(os.path.getsize(out) / 1024, 1), 'KB')
