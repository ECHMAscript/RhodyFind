"""
Builds the app's icon font: only the Material Community Icons the app uses.

The full font is 1.3 MB and its name list ~190 KB of JavaScript; the app uses a
few hundred of its ~7,000 icons. This scans src/ for icon names, writes their
glyph map to src/components/icon/glyphs.json and a font with just those glyphs
to assets/fonts/rhody-icons.ttf. TypeScript then rejects any icon name that
isn't in the map, so a missing icon is a type error, never a blank square.

    python3 -m pip install fonttools   (once)
    python3 scripts/build-icon-font.py
Run it again after using a new icon.
"""
import json
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
FULL_MAP = json.loads((VENDOR / 'glyphmaps/MaterialCommunityIcons.json').read_text())
FULL_FONT = VENDOR / 'Fonts/MaterialCommunityIcons.ttf'
OUT_MAP = ROOT / 'src/components/icon/glyphs.json'
OUT_FONT = ROOT / 'assets/fonts/rhody-icons.ttf'

# Every quoted word in the source that names an icon (some extra plain words
# like "map" or "home" are icons too; a few unused glyphs cost nothing).
words = set()
for path in (ROOT / 'src').rglob('*'):
    if path.suffix not in {'.ts', '.tsx', '.json'} or path == OUT_MAP or 'wasm' in path.parts:
        continue
    words.update(re.findall(r"""['"`]([a-z0-9][a-z0-9-]*)['"`]""", path.read_text(encoding='utf-8')))
used = sorted(w for w in words if w in FULL_MAP)
glyphs = {name: FULL_MAP[name] for name in used}

OUT_MAP.write_text(json.dumps(glyphs, indent=0, sort_keys=True) + '\n')

opts = subset.Options()
opts.layout_features = []
opts.name_IDs = ['*']
opts.notdef_outline = True
font = TTFont(FULL_FONT)
sub = subset.Subsetter(opts)
sub.populate(unicodes=sorted(set(glyphs.values())))
sub.subset(font)

# Keep each icon where it's drawn. Saving recalculates every glyph's bounds
# (the full font stores 0 for them), but the left side bearings in hmtx stay 0.
# Browsers trust the side bearing and slide the outline so its left edge sits
# there, which pushed every narrow icon (map pins, "P", buildings) to the left
# of its circle. Matching the side bearing to the outline's real left edge
# draws each icon exactly as designed, centered in its box.
glyf, hmtx = font['glyf'], font['hmtx']

# A few icons are drawn well off the middle of their square (the buffet sits
# 18% low), which shows inside a round badge. Those more than 5% off are moved
# to the middle. Kept as drawn: the spinner, which turns about its own center,
# and the play triangle, set right on purpose so it looks balanced.
KEEP_AS_DRAWN = {'loading', 'play'}
name_of = {font.getBestCmap()[cp]: name for name, cp in glyphs.items() if cp in font.getBestCmap()}
upm = font['head'].unitsPerEm
em_mid_y = (font['hhea'].ascent + font['hhea'].descent) / 2
moved = []

for name in font.getGlyphOrder():
    g = glyf[name]
    g.recalcBounds(glyf)
    if not hasattr(g, 'xMin') or g.isComposite():
        continue
    icon = name_of.get(name)
    dx = hmtx[name][0] / 2 - (g.xMin + g.xMax) / 2
    dy = em_mid_y - (g.yMin + g.yMax) / 2
    if icon and icon not in KEEP_AS_DRAWN and max(abs(dx), abs(dy)) > 0.05 * upm:
        g.coordinates.translate((round(dx), round(dy)))
        g.recalcBounds(glyf)
        moved.append(icon)
    hmtx[name] = (hmtx[name][0], g.xMin)
font.save(OUT_FONT)
if moved:
    print(f'Centered {len(moved)} icons drawn off the middle: {", ".join(sorted(moved))}')

print(f'{len(glyphs)} icons: {OUT_FONT.stat().st_size / 1024:.0f} KB font (full: {FULL_FONT.stat().st_size / 1024:.0f} KB)')
