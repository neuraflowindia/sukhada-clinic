"""make-report-font.py: a one-off tool (not part of dev or build). On the report of the check-ups page (components/checkups/
CheckupReport) the doctor's two lines and the next date are written by hand, in three languages. This cuts from Kalam only the
letters of those lines (`sheet.report.notes` in content/pages/checkups/*.yaml), of the months and the digits:
public/fonts/report-latin.woff2 and report-deva.woff2. When one of the lines changes, run it again (tests/logic/checkups.test.ts tells).
The font, its licence and what is needed: scripts/make-hand-fonts.py, whose parts it uses. Run from the website folder:
  python3 scripts/make-report-font.py <kalam latin 400 file> <kalam devanagari 400 file>"""
import importlib.util
import os
import sys
import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('hand', os.path.join(HERE, 'make-hand-fonts.py'))
hand = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hand)


def words(lang):
    with open(os.path.join(HERE, '..', 'src', 'content', 'pages', 'checkups', f'{lang}.yaml'), encoding='utf-8') as f:
        notes = yaml.safe_load(f)['sheet']['report']['notes']
    return [line for pair in notes.values() for line in pair.values()] + [hand.MONTHS['hi' if lang == 'hi' else 'en'], '0123456789-']


hand.cut(sys.argv[1], words('en') + words('hinglish') + words('hi'), hand.latin, 'report-latin.woff2')
hand.cut(sys.argv[2], words('hi'), hand.deva, 'report-deva.woff2')
