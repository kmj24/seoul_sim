"""Filter a BBBike Seoul OSM extract into a local intermediate map. No contributor metadata."""
import sys, json
from pathlib import Path
import osmium as osm

def extract(file):
    stream = osm.FileProcessor(file).with_locations('flex_mem')
    stream.with_filter(osm.filter.KeyFilter('highway','building','leisure','landuse','natural','railway','name','water','bridge'))
    points = []
    lines = []
    must_keep = {469332612,961505274,636500726,59170771,714737957,724657098}
    def local(loc):
        return loc.valid() and 127.065 < loc.lon < 127.128 and 37.494 < loc.lat < 37.544
    for obj in stream:
        if obj.is_node() and local(obj.location):
            if obj.id in [6094326940,12520558001,6033315017,436839042] or obj.tags.get('railway')=='station':
                points.append([obj.id, obj.location.lon,obj.location.lat,obj.tags.get('name')])
        elif obj.is_way() and len(obj.nodes)>1:
            if obj.id not in must_keep:
                if not any(k in obj.tags for k in ('highway','building','leisure','landuse','natural','railway','water','bridge')): continue
                if not any(local(n.location) for n in obj.nodes):continue
            coords=[(n.location.lon,n.location.lat) for n in obj.nodes if n.location.valid()]
            if len(coords)>1:
                lines.append([obj.id,dict(obj.tags),coords])
    # 멀티폴리곤의 바깥선과 섬은 자체 태그가 없어 위 필터에서 빠질 수 있다.
    missing = must_keep - {w[0] for w in lines}
    if missing:
        for way in osm.FileProcessor(file).with_locations('flex_mem').with_filter(osm.filter.IdFilter(missing)):
            if way.is_way():
                lines.append([way.id,dict(way.tags),[(n.location.lon,n.location.lat) for n in way.nodes]])
    return {'points': points,'lines':lines}
if __name__=='__main__':
    result=extract(sys.argv[1])
    print(len(result['lines']),len(result['points']))
    Path(sys.argv[2]).write_text(json.dumps(result,separators=(',',':')))
