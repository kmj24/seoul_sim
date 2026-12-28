"""Compare the south shore and footway with nearest Mapzen Skadi grid nodes."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

root = Path(__file__).resolve().parents[2]
raw = json.loads((root / 'data/raw/lake.json').read_text())
site = json.loads((root / 'src/world/data/context.json').read_text())
source = 'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N37/N37E127.hgt.gz'
digest = 'ef253d549196ce2239cb8c8c85f912b7f660855dc2cdf969dd174d2689b44a11'
archive = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(archive).hexdigest() != digest:
    sys.exit('N37E127 원본이 바뀌었습니다. 출처와 해상도를 다시 확인하세요.')
grid = gzip.decompress(archive)
if len(grid) != 3601 * 3601 * 2:
    sys.exit('1초각 격자가 아닙니다.')


def ordinate(line, x):
    for (a, b), (c, d) in zip(line, line[1:]):
        if a <= x <= c:
            return b + (d - b) * (x - a) / (c - a)
    raise ValueError(x)


def sample(x, z):
    # Invert the orthogonal transform used to export the original map.
    c, s = math.cos(raw['rotation']), math.sin(raw['rotation'])
    lon = raw['origin'][0] + ((x + 105) * c + (z - 515) * s) / 88410
    lat = raw['origin'][1] + ((x + 105) * s - (z - 515) * c) / 110996
    row, col = round((38 - lat) * 3600), round((lon - 127) * 3600)
    if not (0 <= row <= 3600 and 0 <= col <= 3600):
        raise ValueError('outside N37E127')
    height, = struct.unpack_from('>h', grid, 2 * (3601 * row + col))
    return dict(x=x, z=round(z, 3), lon=round(lon, 8), lat=round(lat, 8),
                row=row, col=col, meters=None if height == -32768 else height)


footway = site['roads'][3]['line']
pairs = [dict(shore=sample(x, ordinate(site['bank'], x)),
              footway=sample(x, ordinate(footway, x))) for x in (-40, -20, 0, 20, 40)]
print(json.dumps(dict(source=source, sha256=digest, spacingArcsec=1, pairs=pairs), indent=2))
