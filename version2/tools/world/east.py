"""Build 50 m tiles and walking routes for the east lake. Standard library only."""
import heapq, json, math
from pathlib import Path

root = Path(__file__).resolve().parents[2]
raw = json.loads((root / 'data/raw/east.json').read_text(encoding='utf-8'))
out = root / 'src/world/east'
unit, cell = raw['unitMeters'], 50
x0, z0, x1, z1 = raw['box']

def local(p):
    return (round(p[0] * unit - 105, 3), round(p[1] * unit + 515, 3))

def sub(a, b): return (a[0] - b[0], a[1] - b[1])
def cross(a, b): return a[0] * b[1] - a[1] * b[0]
def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def pairs(line): return list(zip(line, line[1:]))
def area(ring): return sum(cross(a, b) for a, b in zip(ring, ring[1:] + ring[:1])) / 2
def nearest(p, a, b):
    d = sub(b, a)
    t = max(0, min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 or 1)))
    return t, dist(p, lerp(a, b, t))
def within(p, ring):
    hit = False
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            hit = not hit
    return hit
def meet(a, b, c, d):
    """선분 ab와 cd가 만나는 위치를 각 선분의 비율로 돌려준다."""
    u, v, w = sub(b, a), sub(d, c), sub(c, a)
    det = cross(u, v)
    if det == 0: return None
    i, j = cross(w, v) / det, cross(w, u) / det
    return (i, j) if 0 <= i <= 1 and 0 <= j <= 1 else None

# Sutherland–Hodgman. 이웃 구역의 경계 꼭짓점은 같은 값으로 계산된다.
def clip(ring, x, z):
    for axis, limit, sign in [(0, x, 1), (0, x + cell, -1), (1, z, 1), (1, z + cell, -1)]:
        if not ring: return []
        result, a = [], ring[-1]
        for b in ring:
            inside = (b[axis] - limit) * sign >= 0
            if inside != ((a[axis] - limit) * sign >= 0):
                # 방향이 달라도 같은 점이 나오도록 끝점 순서를 고정한다.
                p, q = sorted((a, b))
                t = (limit - p[axis]) / (q[axis] - p[axis])
                point = list(lerp(p, q, t))
                point[axis] = limit
                result.append(tuple(point))
            if inside: result.append(b)
            a = b
        ring = result
    # 중간에 반올림하면 이웃 구역과 경계 점이 어긋난다. 마지막에 한 번만 한다.
    ring = [(round(x, 5), round(z, 5)) for x, z in ring]
    ring = [p for i, p in enumerate(ring) if p != ring[i - 1]]
    return ring if len(ring) >= 3 and abs(area(ring)) > 1e-6 else []

lake = [[local(p) for p in ring] for ring in raw['lake']]
roads = [dict(id=i, width=round(w * unit, 3), line=[local(p) for p in line]) for i, w, line in raw['roads']]
buildings = [dict(osm=osm, height=round(h * unit, 2), ring=[local(p) for p in rings[0]]) for h, rings, osm in raw['buildings']]
holes = sum(len(rings) > 1 for _, rings, _ in raw['buildings'])
tower = local(raw['tower'])

# --- 보행 그래프: 산책로(2.5m)와 자전거도로(3m)를 교차점과 접점에서 나눈다 ---
WALK = (2.5, 3)
GAP = 0.15  # 원본 좌표가 0.1m 단위라 한쪽 끝의 반올림 차이까지만 붙인다.

def graph(kinds):
    segments = [(a, b, r['id']) for r in roads if r['width'] in kinds for a, b in pairs(r['line'])]
    cuts = [[0, 1] for _ in segments]
    for i, (a, b, _) in enumerate(segments):
        for j in range(i + 1, len(segments)):
            c, d, _ = segments[j]
            hit = meet(a, b, c, d)
            if hit:
                cuts[i].append(hit[0]); cuts[j].append(hit[1])
                continue
            for p in (c, d):
                t, gap = nearest(p, a, b)
                if gap <= GAP: cuts[i].append(t)
            for p in (a, b):
                t, gap = nearest(p, c, d)
                if gap <= GAP: cuts[j].append(t)
    points, edges = [], []
    def node(p):
        for i, q in enumerate(points):
            if dist(p, q) <= GAP: return i
        points.append(p)
        return len(points) - 1
    for (a, b, road), at in zip(segments, cuts):
        ids = [node(lerp(a, b, t)) for t in sorted(at)]
        edges += [(p, q, dist(points[p], points[q]), road) for p, q in pairs(ids) if p != q]
    return points, edges

def search(edges, start):
    links = {}
    for a, b, length, road in edges:
        links.setdefault(a, []).append((b, length, road))
        links.setdefault(b, []).append((a, length, road))
    best, back, queue = {start: 0}, {}, [(0, start)]
    while queue:
        d, at = heapq.heappop(queue)
        if d > best[at]: continue
        for to, length, road in links.get(at, []):
            if d + length < best.get(to, math.inf):
                best[to] = d + length
                back[to] = (at, road)
                heapq.heappush(queue, (d + length, to))
    return best, back

def trace(back, start, end):
    ids, used = [end], []
    while ids[-1] != start:
        previous, road = back[ids[-1]]
        ids.append(previous); used.append(road)
    return ids[::-1], used[::-1]

# 동호 중심에서 남쪽으로 그은 선을 한 번만 건너는 가장 짧은 순환을 찾는다.
centre, south = (120, -150), (120, 1000)
def ring_route(points, edges):
    gates = [e for e in edges if meet(points[e[0]], points[e[1]], centre, south)]
    rest = [e for e in edges if e not in gates]
    found = None
    for a, b, length, road in gates:
        best, back = search(rest, b)
        if a in best and (not found or best[a] + length < found[0]):
            ids, used = trace(back, b, a)
            found = (best[a] + length, [a] + ids, [road] + used)
    return found

def inspect(line, used):
    """길이 물, 건물, 차도와 만나는 곳을 기록한다."""
    wet, blocked, streets = [], [], []
    shore = wall = (math.inf, None)
    for (a, b), road in zip(pairs(line), used):
        steps = max(1, math.ceil(dist(a, b) / 0.25))
        for i in range(steps):
            p = lerp(a, b, (i + 0.5) / steps)
            if within(p, lake[0]) and not any(within(p, h) for h in lake[1:]):
                wet.append((p, dist(a, b) / steps))
            else:
                shore = min(shore, (min(nearest(p, c, d)[1] for c, d in pairs(lake[0] + lake[0][:1])), p))
            for building in buildings:
                wall = min(wall, (min(nearest(p, c, d)[1] for c, d in pairs(building['ring'] + building['ring'][:1])), p))
            for building in buildings:
                if within(p, building['ring']) and building['osm'] not in blocked: blocked.append(building['osm'])
        for r in roads:
            if r['width'] in WALK: continue
            for c, d in pairs(r['line']):
                hit = meet(a, b, c, d)
                if hit:
                    p = lerp(a, b, hit[0])
                    if all(dist(p, q['point']) > 0.5 for q in streets):
                        streets.append(dict(point=[round(v, 2) for v in p], road=r['id'], width=r['width']))
    return dict(
        length=round(sum(dist(a, b) for a, b in pairs(line)), 1),
        roads=list(dict.fromkeys(used)),
        overWater=dict(metres=round(sum(s for _, s in wet), 1), **({'from': [round(v, 1) for v in wet[0][0]], 'to': [round(v, 1) for v in wet[-1][0]]} if wet else {})),
        # 중심선에서 가장 가까운 물가와 건물까지의 거리(m)와 그 위치
        shoreGap=[round(shore[0], 1), [round(v, 1) for v in shore[1]]], wallGap=[round(wall[0], 1), [round(v, 1) for v in wall[1]]],
        buildings=blocked, streets=streets,
    )

def rounded(ids, points): return [[round(v, 3) for v in points[i]] for i in ids]

def routes():
    result = {}
    for name, kinds in [('foot', (2.5,)), ('walk', WALK)]:
        points, edges = graph(kinds)
        loop = ring_route(points, edges)
        if not loop: continue
        _, ids, used = loop
        result['loop'] = dict(kinds=name, line=rounded(ids, points), **inspect([points[i] for i in ids], used))
        break
    points, edges = graph(WALK)
    on_loop = [i for i, p in enumerate(points) if any(nearest(p, a, b)[1] <= GAP for a, b in pairs(result['loop']['line']))]
    # 고리의 모든 점을 거리 0인 출발점으로 묶는다.
    best, back = search(edges + [(-1, i, 0, -1) for i in on_loop], -1)
    goal = min((i for i in best if i >= 0), key=lambda i: (dist(points[i], tower), i))
    ids, used = trace(back, -1, goal)
    result['tower'] = dict(line=rounded(ids[1:], points), towerDistance=round(dist(points[goal], tower), 1), **inspect([points[i] for i in ids[1:]], used[1:]))
    return result

def save(name, value):
    (out / name).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')

def bridge(loop):
    """고리가 물 위를 지나는 곳에 산책로 중심선을 따라 다리를 놓는다."""
    a, b = loop['overWater']['from'], loop['overWater']['to']
    # 양 끝을 물가에서 1.5m 더 늘려 땅과 겹친다. 폭은 자료가 없어 추정한 값이다.
    extra = 1.5 / dist(a, b)
    return {'from': [round(v, 2) for v in lerp(a, b, -extra)], 'to': [round(v, 2) for v in lerp(a, b, 1 + extra)], 'width': 4}

def drawing(found):
    """판정 결과를 눈으로 대조하는 지도. 위쪽은 지도의 -Z 방향이다."""
    def path(line, close=False): return 'M' + 'L'.join(f'{x:g} {z:g}' for x, z in line) + ('Z' if close else '')
    def stroke(line, color, width, extra=''): return f'<path d="{path(line)}" fill="none" stroke="{color}" stroke-width="{width:g}" stroke-linejoin="round"{extra}/>'
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {z0} {x1 - x0} {z1 - z0}" width="1100" height="1000" font-family="sans-serif" font-size="9">',
             '<title>동호와 타워 앞 보행 경로</title>', f'<rect x="{x0}" y="{z0}" width="{x1 - x0}" height="{z1 - z0}" fill="#eef3e6"/>',
             f'<path d="{"".join(path(r, True) for r in lake)}" fill="#9fd3e6" fill-rule="evenodd"/>']
    parts += [stroke(r['line'], '#c9c9c4' if r['width'] not in WALK else '#e2c79a', r['width']) for r in sorted(roads, key=lambda r: (r['width'] in WALK, r['id']))]
    parts += [f'<path d="{path(b["ring"], True)}" fill="#b9a99a"/>' for b in buildings]
    parts += [f'<path d="M{x} {z0}V{z1}" stroke="#0002" stroke-width=".4"/>' for x in range(x0, x1, cell)]
    parts += [f'<path d="M{x0} {z}H{x1}" stroke="#0002" stroke-width=".4"/>' for z in range(z0, z1, cell)]
    parts += [stroke(found['loop']['line'], '#0a8f6c', 2.6), stroke(found['tower']['line'], '#d9601a', 2.6)]
    wet = found['loop']['overWater']
    if wet['metres']: parts.append(stroke([wet['from'], wet['to']], '#d11f4a', 3.4))
    parts.append('<rect x="-50" y="-50" width="100" height="100" fill="none" stroke="#143b3a" stroke-width="1.4" stroke-dasharray="5 3"/>')
    parts.append(f'<circle cx="{tower[0]:g}" cy="{tower[1]:g}" r="4" fill="#7a3cc2"/>')
    for x, z, text in [(tower[0] + 7, tower[1] + 3, '롯데월드타워 좌표'), (-46, 6, '남측 코스 구역'), (90, -140, f'동호 한 바퀴 {found["loop"]["length"]:g} m'), (62, -300, f'타워 쪽 {found["tower"]["length"]:g} m'), (-104, -114, f'물 위 {wet["metres"]:g} m')]:
        parts.append(f'<text x="{x:g}" y="{z:g}">{text}</text>')
    parts.append(f'<text x="{x0 + 4}" y="{z1 - 4}" font-size="7">© OpenStreetMap contributors · ODbL 1.0</text></svg>')
    return '\n'.join(parts) + '\n'

if __name__ == '__main__':
    out.mkdir(exist_ok=True)
    for old in out.glob('*.json'): old.unlink()
    found = routes()
    columns, rows = (x1 - x0) // cell, (z1 - z0) // cell
    save('context.json', dict(left=x0, top=z0, columns=columns, rows=rows, cell=cell, tower=tower, roads=roads, buildings=buildings))
    save('water.json', dict(lake=lake, bridge=bridge(found['loop'])))
    save('routes.json', found)
    for i in range(columns):
        for j in range(rows):
            x, z = x0 + i * cell, z0 + j * cell
            parts = [{**b, 'ring': ring} for b in buildings if (ring := clip(b['ring'], x, z))]
            # 첫 고리는 물, 나머지는 섬이다.
            water = [ring for r in lake if (ring := clip(r, x, z))]
            save(f'tile-{i}-{j}.json', dict(id=f'{i},{j}', water=water, buildings=parts))
    (root / 'currentDevLevel/phases/east-lake.svg').write_text(drawing(found), encoding='utf-8', newline='\n')
    print('tiles', columns * rows, 'buildings', len(buildings), 'with courtyard', holes)
    for name, r in found.items():
        print(name, {k: v for k, v in r.items() if k != 'line'}, 'points', len(r['line']))
