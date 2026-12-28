// D13 시험용 지도. east.py의 구역 나누기를 옮겨 서쪽으로 넓힌 구역 파일을 만든다.
// 기존 게임의 src/world/east는 읽기만 한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (url) => JSON.parse(readFileSync(new URL(url, import.meta.url), 'utf8'))
const cell = 50

export function build(box) {
  const source = read('../../../version0_pilot/src/engine/jamsil.json')
  const [x0, z0, x1, z1] = box
  const round = (v, n) => Number(v.toFixed(n))
  const local = ([x, z]) => [round(x * source.unitMeters - 105, 3), round(z * source.unitMeters + 515, 3)]
  const touches = (line) => {
    const xs = line.map((p) => p[0]),
      zs = line.map((p) => p[1])
    return Math.min(...xs) <= x1 && Math.max(...xs) >= x0 && Math.min(...zs) <= z1 && Math.max(...zs) >= z0
  }
  const roads = source.roads
    .map(([w, line], id) => ({ id, width: round(w * source.unitMeters, 3), line: line.map(local) }))
    .filter((r) => touches(r.line))
  const buildings = source.buildings
    .map(([h, rings, osm]) => ({ osm, height: round(h * source.unitMeters, 2), ring: rings[0].map(local) }))
    .filter((b) => touches(b.ring))
  const lake = source.water.map((rings) => rings.map((r) => r.map(local))).filter((rings) => touches(rings[0]))[0]

  const area = (ring) =>
    ring.reduce((s, [x, z], i) => {
      const [a, b] = ring[(i + 1) % ring.length]
      return s + x * b - z * a
    }, 0) / 2
  const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])
  function clip(ring, x, z) {
    for (const [axis, limit, sign] of [[0, x, 1], [0, x + cell, -1], [1, z, 1], [1, z + cell, -1]]) {
      const result = []
      ring.forEach((b, i) => {
        const a = ring.at(i - 1)
        const inside = (b[axis] - limit) * sign >= 0
        if (inside !== (a[axis] - limit) * sign >= 0) {
          // 방향이 달라도 같은 점이 나오도록 끝점 순서를 고정한다.
          const [p, q] = before(a, b) ? [a, b] : [b, a]
          const t = (limit - p[axis]) / (q[axis] - p[axis])
          const point = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
          point[axis] = limit
          result.push(point)
        }
        if (inside) result.push(b)
      })
      ring = result
    }
    ring = ring.map((p) => p.map((v) => round(v, 5)))
    ring = ring.filter((p, i) => p[0] !== ring.at(i - 1)[0] || p[1] !== ring.at(i - 1)[1])
    return ring.length >= 3 && Math.abs(area(ring)) > 1e-6 ? ring : []
  }

  const columns = (x1 - x0) / cell,
    rows = (z1 - z0) / cell
  const tower = local(source.places[1])
  const files = { 'context.json': { left: x0, top: z0, columns, rows, cell, tower, roads, buildings } }
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const x = x0 + i * cell,
        z = z0 + j * cell
      files[`tile-${i}-${j}.json`] = {
        id: `${i},${j}`,
        water: lake.map((ring) => clip(ring, x, z)).filter((ring) => ring.length),
        buildings: buildings.map((b) => ({ ...b, ring: clip(b.ring, x, z) })).filter((b) => b.ring.length),
      }
    }
  return files
}

export const out = fileURLToPath(new URL('./data/', import.meta.url))
// 동호의 고리, 타워 길과 다리는 그대로 쓴다. 서쪽으로 세 칸(150m)을 더한다.
export function write(box = [-300, -450, 400, 50]) {
  mkdirSync(out, { recursive: true })
  const files = build(box)
  for (const name of ['routes.json', 'water.json']) files[name] = read('../../src/world/east/' + name)
  // 시험판이 열려 있을 때 다시 불러오지 않도록 바뀐 파일만 쓴다.
  for (const [name, value] of Object.entries(files)) {
    const text = JSON.stringify(value) + '\n'
    if (!existsSync(out + name) || readFileSync(out + name, 'utf8') !== text) writeFileSync(out + name, text)
  }
}
