"""Makes the two fonts of the page. sans.woff2, for every screen, out of Pretendard: one file for all weights from 400 to 800, with the characters of glyphs.txt: all that the game's texts use
today, and the most frequent syllables beside them, so that a changed line seldom needs a new file (test/font.test.mjs says when one does). title.woff2, for the title on the start screen,
out of Noto Serif KR: the letters of T.title in every language (title.txt).

usage, from the top of the repository, with the npm packages `pretendard` (1.3.9) and `@expo-google-fonts/noto-serif-kr` (0.4.4) unpacked somewhere:
    pip install fonttools brotli
    python3 src/ui/fonts/subset.py <folder of the first> <folder of the second>

The licence of Pretendard keeps its name for the whole of it, so these parts go by others: "Ashen Sans" and "Ashen Serif"."""
import re, sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
SOURCE = HERE.parent.parent
PACKAGE, SERIF = map(Path, sys.argv[1:3])
WEIGHTS = (400, 800)
FREQUENT = 75  # pieces of the package's own division of the syllables, from this one on: a higher number holds more frequent ones
SYMBOLS = '©°·×÷±–—‘’“”…′″←↑→↓○●✓•¡¿'


def syllables(text):
    return {c for c in text if '가' <= c <= '힣'}


def used():
    words = ''.join(p.read_text('utf8') for p in (SOURCE / 'text').rglob('*') if p.suffix in ('.js', '.ink'))
    return syllables(words + ''.join((SOURCE / file).read_text('utf8') for file in ('config/project.js', 'ui/page.html')))


def frequent():
    css = (PACKAGE / 'dist/web/static/pretendard-dynamic-subset.css').read_text('utf8')
    chars = set()
    for piece, ranges in re.findall(r'font-weight: 400;.*?subset\.(\d+)\.woff2.*?unicode-range: ([^;]+);', css, re.S):
        if int(piece) < FREQUENT:
            continue
        for part in ranges.replace('\n', ' ').split(','):
            first, *last = part.strip()[2:].split('-')
            chars |= set(map(chr, range(int(first, 16), int((last or [first])[0], 16) + 1)))
    return syllables(chars)


def cut(font, characters, name, file, listed):
    """Writes the part of a font that holds these characters, and the list of them."""
    options = subset.Options(flavor='woff2', layout_features=['kern', 'tnum', 'ccmp'], name_IDs=[0, 1, 2, 4, 6, 13, 14], hinting=False)
    cutter = subset.Subsetter(options)
    cutter.populate(text=characters)
    cutter.subset(font)
    for record in list(font['name'].names):
        if record.nameID in (1, 4, 6):
            font['name'].setName(name.replace(' ', '') if record.nameID == 6 else name, record.nameID, record.platformID, record.platEncID, record.langID)
    subset.save_font(font, HERE / file, options)
    missing = set(characters) - {chr(c) for c in font.getBestCmap()}
    (HERE / listed).write_text(''.join(sorted(set(characters) - missing)), 'utf8')
    print(file, len(set(characters)), 'characters,', (HERE / file).stat().st_size, 'bytes; not in the font:', ''.join(sorted(missing)) or 'none')


cut(instantiateVariableFont(TTFont(PACKAGE / 'dist/public/variable/PretendardVariable.ttf'), {'wght': WEIGHTS}),
    ''.join(used() | frequent() | set(map(chr, range(32, 127))) | set(SYMBOLS)), 'Ashen Sans', 'sans.woff2', 'glyphs.txt')
titles = [re.search(r"^  title: '([^']+)'", p.read_text('utf8'), re.M)[1] for p in (SOURCE / 'text').glob('*/world.js')]
cut(TTFont(SERIF / '600SemiBold/NotoSerifKR_600SemiBold.ttf'), ''.join(titles), 'Ashen Serif', 'title.woff2', 'title.txt')
