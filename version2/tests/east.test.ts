import { expect, it } from 'vitest'
import current from '../src/world/data/context.json'
import context from '../src/world/east/context.json'
import { radius } from '../src/systems/physics/physics'
import water from '../src/world/east/water.json'
import routes from '../src/world/east/routes.json'

type Pair = number[]
type Tile = { id: string; water: Pair[][]; buildings: { osm: number; height: number; ring: Pair[] }[] }
const tiles = Object.values(
  import.meta.glob<Tile>('../src/world/east/tile-*.json', { eager: true, import: 'default' }),
)
const { left, top, columns, rows, cell } = context
const lake = water.lake[0]
const find = (i: number, j: number) => tiles.find((t) => t.id === `${i},${j}`)!

function within([x, z]: Pair, ring: Pair[]) {
  let hit = false
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length]
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) hit = !hit
  })
  return hit
}
function gap([x, z]: Pair, line: Pair[]) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1]
    const dx = line[i][0] - a,
      dz = line[i][1] - b
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
    best = Math.min(best, Math.hypot(x - a - t * dx, z - b - t * dz))
  }
  return best
}
// 경로를 0.5m 이하 간격으로 훑는다.
function walk(line: Pair[]) {
  return line.slice(1).flatMap((b, i) => {
    const a = line[i]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)
    return Array.from({ length: n }, (_, k) => [
      a[0] + ((b[0] - a[0]) * (k + 0.5)) / n,
      a[1] + ((b[1] - a[1]) * (k + 0.5)) / n,
    ])
  })
}
const length = (line: Pair[]) =>
  line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0)

it('구역 110칸을 합치면 원래의 호수가 되고 물과 건물은 각 칸을 벗어나지 않는다', () => {
  expect(tiles).toHaveLength(columns * rows)
  expect(new Set(tiles.map((t) => t.id)).size).toBe(110)
  for (const tile of tiles) {
    const [i, j] = tile.id.split(',').map(Number)
    const x = left + i * cell,
      z = top + j * cell
    for (const ring of [...tile.water, ...tile.buildings.map((b) => b.ring)])
      for (const [a, b] of ring) {
        expect(a >= x && a <= x + cell && b >= z && b <= z + cell).toBe(true)
      }
    // 칸 안의 100곳에서 물 여부가 원본과 같다.
    for (let n = 0; n < 100; n++) {
      const p = [x + ((n % 10) + 0.37) * 5, z + (Math.floor(n / 10) + 0.43) * 5]
      expect(tile.water.some((ring) => within(p, ring))).toBe(within(p, lake))
    }
  }
})

it('이웃한 칸은 경계에서 같은 꼭짓점을 쓴다', () => {
  let shared = 0
  const edge = (tile: Tile, axis: number, at: number) =>
    [...tile.water, ...tile.buildings.map((b) => b.ring)]
      .flat()
      .filter((p) => p[axis] === at)
      .map((p) => p[1 - axis])
      .sort((a, b) => a - b)
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++)
      for (const [axis, next] of [
        [0, i + 1 < columns && find(i + 1, j)],
        [1, j + 1 < rows && find(i, j + 1)],
      ] as const) {
        if (!next) continue
        const at = (axis ? top + j * cell : left + i * cell) + cell
        const here = edge(find(i, j), axis, at)
        expect(edge(next, axis, at)).toEqual(here)
        shared += here.length
      }
  expect(shared).toBeGreaterThan(50)
})

it('지금 걷는 구역의 호안선, 도로, 타워 좌표와 일치한다', () => {
  expect(context.tower).toEqual(current.tower)
  // 양 끝은 서호 쪽과 북쪽으로 이어지는 점이다. 모두 새 호수의 꼭짓점에 있다.
  for (const p of current.bank) expect(lake).toContainEqual(p)
  const lines = context.roads.map((r) => JSON.stringify(r.line))
  for (const road of current.roads) expect(lines).toContain(JSON.stringify(road.line))
})

it('산책로만으로 동호를 한 바퀴 돌아 출발점에 돌아온다', () => {
  const { loop } = routes
  expect(loop.kinds).toBe('foot')
  expect(loop.line[0]).toEqual(loop.line.at(-1))
  expect(length(loop.line)).toBeCloseTo(loop.length, 0)
  // 호수 안쪽 중심을 정확히 한 번 감싼다.
  let turn = 0
  for (let i = 1; i < loop.line.length; i++) {
    const [a, b] = [loop.line[i - 1], loop.line[i]].map(([x, z]) => Math.atan2(z + 150, x - 120))
    turn += Math.atan2(Math.sin(b - a), Math.cos(b - a))
  }
  expect(Math.abs(turn / (2 * Math.PI))).toBeCloseTo(1)
  const used = context.roads.filter((r) => loop.roads.includes(r.id))
  expect(used.map((r) => r.width)).toEqual([2.5, 2.5])
  const { from, to, metres } = loop.overWater
  let wet = 0
  for (const p of walk(loop.line)) {
    expect(Math.min(...used.map((r) => gap(p, r.line)))).toBeLessThan(0.16)
    // 물가 안전 여유 0.8m와 캡슐 반지름을 더한 만큼은 떨어져 있어야 걸을 수 있다.
    // 물 위를 지나는 곳은 서쪽 수로 한 군데다.
    if (within(p, lake)) {
      wet++
      expect(gap(p, [from!, to!])).toBeLessThan(0.6)
    } else if (gap(p, [from!, to!]) > 12)
      expect(gap(p, [...lake, lake[0]]), String(p)).toBeGreaterThan(0.8 + radius)
  }
  expect(wet * 0.5).toBeGreaterThan(metres - 2)
  // 지금 걷는 구역을 지나므로 기존 출발점에서 이어 갈 수 있다.
  expect(loop.line.some(([x, z]) => Math.abs(x) < 50 && Math.abs(z) < 50)).toBe(true)
})

it('고리에서 갈라져 타워 근처까지 이어지고 두 경로 모두 건물을 지나지 않는다', () => {
  const { loop, tower } = routes
  expect(gap(tower.line[0], loop.line)).toBeLessThan(0.16)
  const end = tower.line.at(-1)!
  expect(Math.hypot(end[0] - context.tower[0], end[1] - context.tower[1])).toBeCloseTo(tower.towerDistance, 0)
  const rings = tiles.flatMap((t) => t.buildings.map((b) => b.ring))
  for (const p of [...walk(loop.line), ...walk(tower.line)])
    expect(rings.some((ring) => within(p, ring))).toBe(false)
  for (const p of walk(tower.line)) expect(within(p, lake)).toBe(false)
})
