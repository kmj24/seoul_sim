"""Regenerate four 50 m tiles from the vendored OSM extract. Standard library only."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
raw = json.loads((root/'data/raw/lake.json').read_text())
out = root/'src/world/data'
out.mkdir(exist_ok=True)
unit = raw['unitMeters']

def local(pair):
    return [round(pair[0]*unit - 105, 3), round(pair[1]*unit + 515, 3)]

# Sutherland–Hodgman clipping. Keep identical boundary vertices in neighbouring cells.
def clip(ring, x, z):
    for axis, limit, sign in [(0,x,1),(0,x+50,-1),(1,z,1),(1,z+50,-1)]:
        if not ring: return []
        result = []
        a = ring[-1]
        for b in ring:
            inside = (b[axis]-limit)*sign >= 0
            if inside != ((a[axis]-limit)*sign >= 0):
                t = (limit-a[axis])/(b[axis]-a[axis])
                result.append([round(p+t*(q-p), 5) for p,q in zip(a,b)])
            if inside: result.append(b)
            a = b
        ring = result
    return ring

# Use the south bank only. Land is south (+Z) of this monotone chain.
bank = [local(p) for p in raw['lake'][-5:]+raw['lake'][:1]]
land = bank + [[200, 50], [-110, 50]]
buildings = []
for h,rings,osm in raw['buildings']:
    assert len(rings) == 1
    buildings.append(dict(osm=osm, height=round(h*unit, 2), ring=list(map(local, rings[0]))))
roads = [dict(width=round(w*unit, 3), line=list(map(local,r))) for w,r in raw['roads']]
def save(file, obj):
    (out/file).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'))+'\n')

save('context.json', dict(tower=local(raw['tower']), bank=bank, roads=roads))
for i in range(2):
    for j in range(2):
        x,z = (i-1)*50, (j-1)*50
        features = []
        for b in buildings:
            ring = clip(b['ring'],x,z)
            if len(ring)>=3: features.append({**b,'ring':ring})
        save(f'tile-{i}-{j}.json', dict(id=f'{i},{j}', land=clip(land,x,z), buildings=features))
