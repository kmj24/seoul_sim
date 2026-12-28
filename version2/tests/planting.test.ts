import { beforeAll, expect, it } from 'vitest'
import type { Solid } from '../src/systems/Walker'
import { loadTile } from '../src/world/area'
import context from '../src/world/east/context.json'
import routes from '../src/world/east/routes.json'
import { bridge, inWater, shoreDistance } from '../src/world/lake'
import { planted } from '../src/world/planting'
import { gapTo, inside, type Pair } from '../src/world/shape'
import { benches, blocks, fixedSolids, lamps, safe, trees } from '../src/world/site'
import { approach, plazaRing } from '../src/world/tower'
import { columns, id, rows } from '../src/world/zones'

const spots = [
  ...planted.trees.map(([x, z]) => ({ x, z, kind: '나무' })),
  ...planted.lamps.map(([x, z]) => ({ x, z, kind: '가로등' })),
  ...planted.benches.map(({ x, z }) => ({ x, z, kind: '벤치' })),
]
let solids: Solid[], bare: Solid[]
beforeAll(async () => {
  const zones = Array.from({ length: columns * rows }, (_, i) => id(i % columns, Math.floor(i / columns)))
  const tiles = await Promise.all(zones.map(loadTile))
  solids = blocks(tiles)
  // 소품을 뺀 상태. 건물, 물가와 바깥 경계만 있다.
  bare = [...fixedSolids('flat'), ...solids.filter((s) => s.hull)]
})

it('남측에 직접 배치한 소품은 그대로 두고 새 소품은 그 밖에만 놓는다', () => {
  expect(trees.length - planted.trees.length).toBe(31)
  expect(benches.length - planted.benches.length).toBe(5)
  expect(lamps.length - planted.lamps.length).toBe(6)
  expect(trees[0]).toEqual([-41, -15])
  expect(benches[0]).toEqual({ x: -34, z: -17.7, yaw: 0.084 })
  for (const { x, z } of spots) expect(Math.abs(x) < 52 && z > -52, `${x},${z}`).toBe(false)
  expect(planted.trees.length).toBeGreaterThan(200)
  expect(planted.benches.length).toBeGreaterThan(20)
  expect(planted.lamps.length).toBeGreaterThan(40)
})

it('소품은 물, 건물, 타워, 다리와 겹치지 않고 서로 떨어져 있다', () => {
  for (const p of spots) {
    const at = `${p.kind} ${p.x},${p.z}`
    expect(inWater(p), at).toBe(false)
    expect(shoreDistance(p), at).toBeGreaterThan(1.7)
    expect(inside(p, plazaRing), at).toBe(false)
    expect(gapTo(p, approach), at).toBeGreaterThan(4.4)
    expect(gapTo(p, [bridge.from, bridge.to]), at).toBeGreaterThan(4.9)
    for (const { ring } of context.buildings) {
      expect(inside(p, ring as Pair[]), at).toBe(false)
      expect(gapTo(p, ring as Pair[], true), at).toBeGreaterThan(1.4)
    }
  }
  for (const [i, a] of spots.entries())
    for (const b of spots.slice(i + 1)) {
      const least = a.kind === '나무' && b.kind === '나무' ? 5.9 : 0.9
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.kind} ${a.x},${a.z}`).toBeGreaterThan(least)
    }
})

it('산책로와 자전거도로, 차도의 가운데를 새로 막지 않는다', () => {
  let checked = 0,
    close = 0
  for (const { line, width } of context.roads) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const nx = (b[1] - a[1]) / length,
        nz = (a[0] - b[0]) / length
      const n = Math.ceil(length / 0.5)
      // 가운데뿐 아니라 포장의 양옆까지 걸을 수 있어야 한다.
      for (let k = 0; k <= n; k++)
        for (const off of [-width / 2, 0, width / 2]) {
          const p = {
            x: a[0] + ((b[0] - a[0]) * k) / n + nx * off,
            z: a[1] + ((b[1] - a[1]) * k) / n + nz * off,
          }
          if (Math.abs(p.x) < 53 && p.z > -53) continue
          checked++
          // 3m 안에 새 소품이 없으면 막힐 수 없다. 가까운 곳만 자세히 검사한다.
          if (!spots.some((q) => Math.abs(q.x - p.x) < 3 && Math.abs(q.z - p.z) < 3)) continue
          if (!safe(p, bare)) continue
          close++
          expect(safe(p, solids), `${p.x},${p.z}`).toBe(true)
        }
    }
  }
  expect(checked).toBeGreaterThan(10000)
  expect(close).toBeGreaterThan(1000)
})

it('호숫가 벤치는 길을 향하고 산책로 가까이에 있다', () => {
  const paths = [routes.loop.line, routes.tower.line] as Pair[][]
  for (const { x, z, yaw } of planted.benches) {
    const gap = (p: { x: number; z: number }) => Math.min(...paths.map((line) => gapTo(p, line)))
    expect(gap({ x, z })).toBeLessThan(3.6)
    expect(gap({ x: x - Math.sin(yaw), z: z - Math.cos(yaw) })).toBeLessThan(gap({ x, z }) - 0.8)
  }
})
