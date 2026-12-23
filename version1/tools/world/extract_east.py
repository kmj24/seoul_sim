"""Copy the east lake and tower front out of a region map into data/raw/east.json.

Run once, only when the source map changes:
  python3 tools/world/extract_east.py ../version0_pilot/src/engine/jamsil.json
"""
import json, sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
source = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
# V1 원점은 기존 네 구역과 같다. 50m 격자에 맞춘 범위(m).
box = [-150, -450, 400, 50]
unit = source['unitMeters']
lo = [(box[0] + 105) / unit, (box[1] - 515) / unit]
hi = [(box[2] + 105) / unit, (box[3] - 515) / unit]

def touches(line):
    xs, zs = zip(*line)
    return min(xs) <= hi[0] and max(xs) >= lo[0] and min(zs) <= hi[1] and max(zs) >= lo[1]

# 석촌호수는 외곽선과 섬 두 개로 된 물이다. 한강과 성내천은 범위 밖이다.
water = [rings for rings in source['water'] if touches(rings[0])]
assert len(water) == 1
out = dict(
    attribution=source['attribution'], license=source['license'], origin=source['origin'],
    unitMeters=unit, rotation=source['rotation'], box=box, tower=source['places'][1], lake=water[0],
    # 번호는 원본 배열의 위치다. 판정 결과에서 어떤 길인지 추적한다.
    roads=[[i, w, line] for i, (w, line) in enumerate(source['roads']) if touches(line)],
    buildings=[b for b in source['buildings'] if touches(b[1][0])],
)
target = root / 'data/raw/east.json'
target.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
print({k: len(v) for k, v in out.items() if k in ('lake', 'roads', 'buildings')}, target.stat().st_size, 'bytes')
