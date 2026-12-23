"""Regenerate the south-bank context from the vendored OSM extract. Standard library only."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
raw = json.loads((root/'data/raw/lake.json').read_text())
out = root/'src/world/data'
out.mkdir(exist_ok=True)
unit = raw['unitMeters']

def local(pair):
    return [round(pair[0]*unit - 105, 3), round(pair[1]*unit + 515, 3)]

# Use the south bank only. Land is south (+Z) of this monotone chain.
bank = [local(p) for p in raw['lake'][-5:]+raw['lake'][:1]]
roads = [dict(width=round(w*unit, 3), line=list(map(local,r))) for w,r in raw['roads']]
def save(file, obj):
    (out/file).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':'))+'\n', encoding='utf-8', newline='\n')

save('context.json', dict(tower=local(raw['tower']), bank=bank, roads=roads))
