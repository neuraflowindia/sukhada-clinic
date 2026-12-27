"""make-hand-fonts.py: a one-off tool (not part of dev or build). Two things on the doctors' pages are written by hand, in three
languages, each in its own hand, and only the letters of those lines are cut from it (SIL Open Font License 1.1, all of them):
  his    the sheet a patient takes home (components/doctor/PlanSheet): Kalam 400, latin and devanagari
         -> public/fonts/plan-latin.woff2, plan-deva.woff2 (`plan` in content/pages/doctor, the days and months, the digits)
  hers   the question cards and the note on her desk (components/doctor/AskDesk): Caveat 500 for English and Hinglish, Tillana 500
         for Hindi with its own digits and marks -> her-latin.woff2, her-deva.woff2, her-digits.woff2 (`words.note`, `promises`,
         `ask`, her name)
Hindi joins its letters, so its words are checked one by one and written down in scripts/hand-fonts.json.
When one of the lines changes, run it again (tests/logic/pages/hand-fonts.test.ts tells). The sources are on
https://fonts.google.com or in the npm packages @fontsource/kalam, @fontsource/caveat and @fontsource/tillana.
Needs fontTools, brotli, pyyaml and uharfbuzz (pip install fonttools brotli pyyaml uharfbuzz). Run from the website folder:
  python3 scripts/make-hand-fonts.py his <kalam latin 400> <kalam devanagari 400>
  python3 scripts/make-hand-fonts.py hers <caveat latin 500> <tillana devanagari 500> <tillana latin 500>"""
import io
import json
import os
import re
import sys
import uharfbuzz as hb
import yaml
from fontTools import subset
from fontTools.ttLib import TTFont

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS = os.path.join(SITE, 'public', 'fonts')
LIST = os.path.join(SITE, 'scripts', 'hand-fonts.json')
MONTHS = {
    'en': 'January February March April May June July August September October November December',
    'hi': 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर',
}


def content(lang, name):
    with open(os.path.join(SITE, 'src', 'content', *name.split('/'), f'{lang}.yaml'), encoding='utf-8') as f:
        return yaml.safe_load(f)


def his(lang):
    days = content(lang, 'words')['days']['short'].values()
    return [*content(lang, 'pages/doctor')['physician']['plan'].values(), *days, MONTHS['hi' if lang == 'hi' else 'en'], '0123456789/,.']


def hers(lang):
    page = content(lang, 'pages/doctor')['gynaecologist']
    with open(os.path.join(SITE, 'src', 'data', 'practice.yaml'), encoding='utf-8') as f:
        name = yaml.safe_load(f)['doctors']['gynaecologist']['name']['full'][lang]
    return [page['words']['note'], *page['promises'].values(), *page['ask'].values(), name]


def shaper(font):
    """a function that sets one word in this font as a browser does: the letters it draws and how wide each is"""
    raw = io.BytesIO()
    font.save(raw)
    face = hb.Font(hb.Face(raw.getvalue()))

    def shape(word):
        buf = hb.Buffer()
        buf.add_str(word)
        buf.guess_segment_properties()
        hb.shape(face, buf)
        return [(g.codepoint, p.x_advance) for g, p in zip(buf.glyph_infos, buf.glyph_positions)]
    return shape


def cut(source, lines, keep, name):
    font = TTFont(source)
    font.flavor = None
    text = ''.join(c for c in ' '.join(lines) if keep(c))
    words = sorted(set(re.findall('[\u0900-\u097f\u200c\u200d]+', ' '.join(lines)) if keep is deva else text.split()))
    whole = shaper(font)
    # the joined letters these lines really use; and the half letters on the way to them: a join such as KYA is made from the half
    # KA first, and is not made at all when that is missing from the file
    parts = words + [f'{c}\u094d\u200d' for c in set(text) if '\u0915' <= c <= '\u0939'] + [f'\u0915\u094d{c}' for c in set(text) if '\u0915' <= c <= '\u0939']
    used = {g for part in parts for g, _ in whole(part)}
    options = subset.Options()
    options.layout_features = ['*']
    options.layout_closure = False
    options.name_IDs = [0, 1, 2, 13, 14]
    s = subset.Subsetter(options)
    s.populate(text=text, gids=used)
    s.subset(font)
    mine = shaper(font)
    broken = [w for w in words if [a for _, a in whole(w)] != [a for _, a in mine(w)]]
    if broken:
        raise SystemExit(f'{name}: these words are not set as in the whole font: {" ".join(broken)}')
    font.flavor = 'woff2'
    out = os.path.join(FONTS, name)
    font.save(out)
    if keep is deva:
        known = json.load(open(LIST, encoding='utf-8')) if os.path.exists(LIST) else {}
        with open(LIST, 'w', encoding='utf-8') as f:
            json.dump({**known, name: words}, f, ensure_ascii=False, indent=1, sort_keys=True)
            f.write('\n')
    print(name, round(os.path.getsize(out) / 1024, 1), 'KB', len(words), 'words set as in the whole font')


def deva(c):
    return '\u0900' <= c <= '\u097f' or c == ' '


def latin(c):
    return not deva(c) or c == ' '


if __name__ == '__main__':   # make-report-font.py uses the parts above for the check-up report's own lines
    who, *fonts = sys.argv[1:]
    if who == 'his':
        cut(fonts[0], his('en') + his('hinglish') + his('hi'), latin, 'plan-latin.woff2')
        cut(fonts[1], his('hi'), deva, 'plan-deva.woff2')
    else:
        cut(fonts[0], hers('en') + hers('hinglish'), latin, 'her-latin.woff2')
        cut(fonts[1], hers('hi'), deva, 'her-deva.woff2')
        cut(fonts[2], hers('hi'), latin, 'her-digits.woff2')
