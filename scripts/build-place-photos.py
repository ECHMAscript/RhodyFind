"""
Downloads the free-license campus photos listed below from Wikimedia Commons,
saves a large and a small WebP of each in assets/places/commons/, and writes
src/data/places/commonsPhotos.ts with each photo's credit, license, shape and
average color (shown while it loads).

Every file here was checked by hand: free license (CC BY, CC BY-SA, CC0 or
public domain), a description or category that says which building it shows,
and no URI logo in view (so the football game panorama and the Ryan Center's
court, with logos front and center, are left out).

  python scripts/build-place-photos.py      (needs Pillow; Python 3)
"""
import io
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'assets/places/commons'
OUT_TS = ROOT / 'src/data/places/commonsPhotos.ts'
UA = {'User-Agent': 'RhodyFind campus app photo builder (non-commercial student project)'}
LARGE, SMALL = 1400, 640

# place id -> [(Commons file, caption[, share of the height to crop off the top])]
PHOTOS = {
    'ryan-center': [('Ryan Center1.jpg', 'The arena from outside')],
    'meade-stadium': [
        ('Meade Stadium.jpg', 'Meade Stadium'),
        ('Meade-West2.JPG', 'The east stands from Keaney Road'),
    ],
    'keaney-gym': [('Keaney Gym1.jpg', 'The front of Keaney Gymnasium'), ('KeaneyGym.jpg', 'The court inside')],
    'boss-arena': [('Brad Boss Arena.jpg', 'The rink inside')],
    'lippitt': [('Lippitt Hall, URI.jpg', 'Lippitt Hall, built as a drill hall and armory')],
    # The scan has a black strip along the top.
    'avedisian': [('Avedisian Hall 2015.tif', 'Avedisian Hall in 2015', 0.025)],
    'kirk': [('Chester H. Kirk Center for Advanced Technology.jpg', 'The Kirk Center')],
    'fogarty': [('Fogarty Hall.jpg', 'Fogarty Hall')],
    'mssc': [
        ('URI Multicultural Center.jpg', 'The Multicultural Center'),
        (
            'Arthur L. Hardge memorial statue at the University of Rhode Island, Kingston.jpg',
            'The memorial to Rev. Arthur L. Hardge outside the center (Arnold Price, 2000)',
        ),
    ],
    'washburn': [('Washburn Hall-1921.jpg', 'Washburn Hall on the Quad in 1921')],
    'kingston-library': [
        ('Kingston Rhode Island Free Library.jpg', 'The Kingston Free Library'),
        ('Kingston Free Library, South Kingstown, Rhode Island.png', 'An early photo of the library'),
    ],
}


def api(params):
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({**params, 'format': 'json'})
    for wait in (2, 4, 8, 16, 32):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30))
        except Exception as e:  # rate limits: back off and retry
            if '429' not in str(e):
                raise
            time.sleep(wait)
    raise RuntimeError('Commons kept refusing (HTTP 429)')


def clean(html):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html or '')).strip()


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    entries = {}
    for place, files in PHOTOS.items():
        for n, (name, caption, *crop) in enumerate(files, 1):
            info = api({'action': 'query', 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': LARGE, 'titles': 'File:' + name})
            page = next(iter(info['query']['pages'].values()))
            ii = page['imageinfo'][0]
            meta = ii['extmetadata']
            license = clean(meta.get('LicenseShortName', {}).get('value'))
            if not re.search(r'CC BY|CC0|Public domain|No restrictions', license, re.I):
                raise SystemExit(f'{name}: license "{license}" is not one we can use')
            artist = clean(meta.get('Artist', {}).get('value')).split(' (')[0]
            data = urllib.request.urlopen(urllib.request.Request(ii.get('thumburl') or ii['url'], headers=UA), timeout=60).read()
            img = Image.open(io.BytesIO(data)).convert('RGB')
            if crop:
                img = img.crop((0, round(img.height * crop[0]), img.width, img.height))
            stem = f'{place}-{n}'
            for width, suffix, q in ((LARGE, '', 80), (SMALL, '-sm', 76)):
                im = img.copy()
                if im.width > width:
                    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
                im.save(OUT_DIR / f'{stem}{suffix}.webp', 'WEBP', quality=q, method=6)
            r, g, b = img.resize((1, 1), Image.BOX).getpixel((0, 0))
            license_text = 'public domain' if re.search('public domain|no restrictions', license, re.I) else license
            entries.setdefault(place, []).append(
                {
                    'stem': stem,
                    'caption': caption,
                    'credit': f'{artist or "Unknown author"}, {license_text}',
                    'url': ii['descriptionurl'],
                    'aspect': round(img.width / img.height, 3),
                    'color': f'#{r:02X}{g:02X}{b:02X}',
                }
            )
            print(f'{stem}: {license_text}, {img.width}x{img.height}')
            time.sleep(1.5)

    lines = [
        '// Generated by scripts/build-place-photos.py from Wikimedia Commons. Do not edit by hand.',
        "import type { PlacePhoto } from './types';",
        '',
        'export const COMMONS_PHOTOS: Record<string, PlacePhoto[]> = {',
    ]
    for place, photos in entries.items():
        lines.append(f'  {json.dumps(place)}: [')
        for p in photos:
            lines.append('    {')
            lines.append(f"      source: require('../../../assets/places/commons/{p['stem']}.webp'),")
            lines.append(f"      small: require('../../../assets/places/commons/{p['stem']}-sm.webp'),")
            for k in ('aspect', 'color', 'caption', 'credit', 'url'):
                lines.append(f'      {k}: {json.dumps(p[k], ensure_ascii=False)},')
            lines.append('    },')
        lines.append('  ],')
    lines.append('};')
    OUT_TS.write_text('\n'.join(lines) + '\n')
    total = sum(f.stat().st_size for f in OUT_DIR.iterdir())
    print(f'{sum(len(v) for v in entries.values())} photos for {len(entries)} places, {total / 1024:.0f} KB')


main()
