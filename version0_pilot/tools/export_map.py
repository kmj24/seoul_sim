"""Build the V0 city from a local OSM extract (Python 3.9+, Shapely 2).
Run extract.py first. Pass the intermediate JSON path and output JSON path.
Source © OpenStreetMap contributors, ODbL 1.0. No contributor metadata exported.
"""
import json, math, random, re, sys
from pathlib import Path
from shapely.geometry import LineString, Polygon, box, Point
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely import make_valid

region = json.loads(Path(sys.argv[1]).read_text())
ways = {i: (tags, coords) for i,tags,coords in region['lines']}
nodes = {i:(lon,lat) for i,lon,lat,_ in region['points']}
def project(p):
    # 석촌역 원점, 대교 쪽을 -Z로 맞춘 국소 평면. 1 단위 = 100m
    e=(p[0]-127.1071105)*88410
    n=(p[1]-37.5052954)*110996
    a=.55
    return (round((e*math.cos(a)+n*math.sin(a))/100,4),round((e*math.sin(a)-n*math.cos(a))/100,4))
def line(i):
    return LineString([project(p) for p in ways[i][1]])
def parts(geom,kind):
    if geom.is_empty:return
    if geom.geom_type==kind:
        yield geom
    elif hasattr(geom,'geoms'):
        for child in geom.geoms:yield from parts(child,kind)
def ring(l):
    return [[round(x,3),round(z,3)] for x,z in l.coords]
def poly(g):
    return [ring(r)[:-1] for r in [g.exterior,*g.interiors]]
def number(v,default):
    m=re.match(r'\d+(?:\.\d+)?',str(v))
    return float(m[0]) if m else default
rng=random.Random(300)
# 남북 길이와 중심을 유지하고 좌우를 각각 1,305m씩 넓힌다.
far, near = -37, 1.5
half = (near - far) / 2
bbox=box(-half,far,half,near)
han=unary_union([Polygon(line(i)).intersection(bbox) for i in [469332612,961505274]]).simplify(.035)
lake=Polygon(line(636500726),[line(59170771),line(714737957)]).simplify(.022)
stream=make_valid(Polygon(line(222074695))).intersection(bbox).simplify(.016)
water=unary_union([han,lake,stream])
park=water.buffer(.57).intersection(bbox).simplify(.045)
buildings=[]; footprints=[];roads=[];edges=[]; greens=[]
widths={'trunk':.16,'trunk_link':.092,'primary':.15,'secondary':.12,'tertiary':.094,
        'primary_link':.071,'secondary_link':.066,'residential':.063,'unclassified':.06,'service':.045,
        'living_street':.046,'cycleway':.03,'footway':.025,'path':.023,'pedestrian':.055}
for i,q in ways.items():
    t=q[0]
    if not t:continue
    l=line(i)
    if not l.intersects(bbox):continue
    if t.get('highway') in widths and not t.get('tunnel') and t.get('indoor')!='yes' and not t.get('layer','').startswith('-'):
        typ=t['highway'];w=widths[typ]
        if t.get('name') in ('송파대로','자양로') and typ=='primary':w=.208
        if t.get('bridge') and t.get('name') in ('송파대로','자양로') and l.centroid.y<-17: continue
        if t.get('bridge') and t.get('name')=='강동대로' and l.centroid.y<-21.8: continue
        if w<.04 and not l.intersects(park):continue
        for seg in parts(l.intersection(bbox).simplify(.014),'LineString'):
            if seg.length<.04:continue
            roads.append([w,ring(seg)])
            edges.append(seg.buffer(w*.58))
    if not l.is_ring:continue
    area=make_valid(Polygon(l)).intersection(bbox)
    if t.get('leisure') in ('park','pitch') or t.get('natural')=='wood' or t.get('landuse') in ('forest','grass'):
        greens.append(area)
    if not t.get('building') or t['building'] in ('roof','no','construction') or i==914963586:continue
    floors=number(t.get('building:levels'),14 if t['building']=='apartments' else rng.randint(3,7))
    h=number(t.get('height'),floors*3.3)
    for shape in parts(area.simplify(.012),'Polygon'):
        if shape.area<.003 or h<2:continue
        footprints.append(shape)
        buildings.append([round(h/100,3),poly(shape),i])
parks=unary_union([park,*greens]).simplify(.026)
trees=[]
free=prep(bbox.buffer(-.095).difference(unary_union([*edges,*footprints,water.buffer(.045),box(-1,-32,-.22,-17.8)])))
grass=prep(parks)
for _ in range(21000):
    p=Point(rng.uniform(-half,half),rng.uniform(far,near))
    if not free.contains(p):continue
    if (grass.contains(p) and rng.random()<.83) or rng.random()<.088:
        trees.append([round(p.x,3),round(p.y,3),1 if lake.distance(p)<.42 and rng.random()<.65 else 0])
ripples=[]
for _ in range(2850):
    p=Point(rng.uniform(-half,half),rng.uniform(far,-5))
    if water.contains(p.buffer(.11)) and abs(p.x+.6)>.34:ripples.append([round(p.x,3),round(p.y,3)])
data={'attribution':'© OpenStreetMap contributors https://www.openstreetmap.org/copyright',
      'license':'https://opendatacommons.org/licenses/odbl/1-0/',
      'origin':[127.1071105,37.5052954],'unitMeters':100,'rotation':.55,'bounds':bbox.bounds,
      'places':[project(nodes[k]) for k in [6094326940,12520558001,6033315017,436839042,6033315010,6094326941]],
      'bridge':ring(line(724657098).simplify(.01)),
      'railBridge':ring(line(1025707747).simplify(.01)),
      'olympicBridge':ring(line(1050460798).simplify(.01)),
      'buildings':buildings,'roads':roads,'parks':[poly(g) for g in parts(parks,'Polygon')],
      'water':[poly(g) for g in parts(water,'Polygon')],'trees':trees,'ripples':ripples}
print({k:len(v) for k,v in data.items() if isinstance(v,list)},data['places'])
Path(sys.argv[2]).write_text(json.dumps(data,separators=(',',':')))
