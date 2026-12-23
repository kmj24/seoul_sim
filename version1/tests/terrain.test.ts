import { beforeAll, expect, it } from 'vitest'
import { type BufferGeometry, PlaneGeometry, Shape, ShapeGeometry, Vector2 } from 'three'
import { connections } from '../src/world/connections'
import { drape } from '../src/world/drape'
import { ground, gradeStart, gradeEnd } from '../src/world/terrain'
import { blocks, ParkWalker, roads, safe, trialSpawn, type Pair } from '../src/world/site'
import { loadSouth } from './south'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { restore } from '../src/game/save'
import { skin, type Solid } from '../src/systems/Walker'
import { pairs } from '../data/raw/elevation.json'
let solids: Solid[]
beforeAll(async () => {
  await initPhysics()
  solids = blocks(await loadSouth(), 'grade')
})

it('호안과 산책로 5쌍 중 4쌍이 같은 고도 표본을 참조한다', () => {
  expect(pairs).toHaveLength(5)
  expect(pairs.filter(({ shore: a, footway: b }) => a.row === b.row && a.col === b.col)).toHaveLength(4)
})
it('네 타일의 공유 경계와 긴 포장면이 경사 전환점을 지나며 같은 높이를 쓴다', () => {
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  const meshes: BufferGeometry[] = [
    [-50, -50],
    [0, -50],
    [-50, 0],
    [0, 0],
  ].map(([x, z]) =>
    new ShapeGeometry(new Shape(corners.map(([u, v]) => new Vector2(x + u * 50, -(z + v * 50))))).rotateX(
      -Math.PI / 2,
    ),
  )
  meshes.push(new PlaneGeometry(4, 80).rotateX(-Math.PI / 2).rotateY(0.2))
  const seam = new Map<number, Set<number>>()
  for (const mesh of meshes) {
    const geo = drape(mesh, 'grade')
    const p = geo.getAttribute('position')
    expect(geo.getAttribute('uv').count).toBe(p.count)
    for (let i = 0; i < p.count; i += 3) {
      const zs = [0, 1, 2].map((k) => p.getZ(i + k))
      for (const z of [gradeStart, gradeEnd]) expect(Math.min(...zs) < z && Math.max(...zs) > z).toBe(false)
      for (let k = i; k < i + 3; k++) {
        expect(p.getY(k)).toBeCloseTo(ground('grade', p.getZ(k)), 5)
        if (p.getX(k) === 0 && Math.abs(p.getZ(k)) === 10) {
          const z = p.getZ(k)
          if (!seam.has(z)) seam.set(z, new Set())
          seam.get(z)!.add(meshes.indexOf(mesh))
        }
      }
    }
    geo.dispose()
  }
  expect(seam.get(-10)?.size).toBe(2)
  expect(seam.get(10)?.size).toBe(2)
})

it.each([1.6, 4])('%sm/s로 오르막과 내리막을 왕복할 때 타일 이음부에서 뜨거나 걸리지 않는다', (speed) => {
  const w = new ParkWalker(solids, trialSpawn, 'grade')
  try {
    for (const sign of [1, -1]) {
      let max = 0,
        air = 0
      for (let i = 0; i < Math.round(34 / speed / dt); i++) {
        w.advance(dt, { x: 0, y: 0, z: (sign * speed) / 4 })
        if (!w.grounded) air++
        max = Math.max(max, Math.abs(w.foot.y - skin - ground('grade', w.foot.z)))
      }
      expect(air).toBe(0)
      expect(max).toBeLessThan(0.01)
      expect(Math.abs(w.foot.z - (sign === 1 ? 20 : -14))).toBeLessThan(2)
      expect(w.foot.y - skin).toBeCloseTo(sign === 1 ? 1.2 : 0, 2)
    }
    expect(w.recoveries).toBe(0)
  } finally {
    w.dispose()
  }
})
it('경사에서 X 경계를 넘어 저장한 좌표는 재접속과 낙하 후 같은 높이로 복귀한다', () => {
  class Fall extends ParkWalker {
    drop() {
      this.put({ x: 60, y: -4, z: 0 }, false)
    }
  }
  const w = new Fall(solids, { x: -3, z: -3 }, 'grade')
  try {
    for (let i = 0; i < 100; i++) w.advance(dt, { x: 1, y: 0, z: 0 })
    const saved = w.checkpoint
    expect(saved.x).toBeGreaterThan(2)
    const p = restore({ ...saved, y: 1234, yaw: 180, version: 1 }, solids, 'grade')
    const restored = new ParkWalker(solids, p, 'grade')
    try {
      expect(restored.foot.y).toBeCloseTo(w.foot.y, 2)
      expect(restored.foot.y).toBeCloseTo(ground('grade', saved.z) + skin, 4)
    } finally {
      restored.dispose()
    }
    w.drop()
    w.advance(dt, { x: 0, y: 0, z: 0 })
    expect(w.recoveries).toBe(1)
    expect(w.foot.x).toBeCloseTo(saved.x)
    expect(w.foot.y).toBeCloseTo(ground('grade', saved.z) + skin, 2)
    w.reset()
    expect(w.foot.z).toBe(trialSpawn.z)
    expect(w.foot.y).toBeCloseTo(skin)
  } finally {
    w.dispose()
  }
})

it.each([0.15, 0.8])('시험용 %sm 턱의 자동 오르기 한도를 적용한다', (h) => {
  const w = new ParkWalker([{ x: 0, z: 1, y: h / 2, w: 4, h, d: 2 }], { x: 0, z: -2 })
  try {
    for (let i = 0; i < 140; i++) w.advance(dt, { x: 0, y: 0, z: 0.4 })
    expect(w.grounded).toBe(true)
    if (h < 0.45) {
      expect(w.foot.z).toBeGreaterThan(1)
      expect(w.foot.y - skin).toBeCloseTo(h, 2)
    } else {
      expect(w.foot.z).toBeLessThan(0)
      expect(w.foot.y - skin).toBeCloseTo(0, 2)
    }
  } finally {
    w.dispose()
  }
})

it('중심선 접점은 산책로 합류 한 곳과 자전거도로·차도 접점 두 곳이다', () => {
  expect(connections.map((c) => [c.s.road, c.t.road, c.street])).toEqual([
    [0, 3, false],
    [1, 6, true],
    [6, 8, true],
  ])
  expect(connections[0].gap).toBeCloseTo(0.035, 3)
})

// 두 선분의 긴 쪽에서 접점까지 걸어온 뒤 다른 선분으로 꺾는다.
function approach({ a, b }: { a: Pair; b: Pair }, [x, z]: Pair): Pair {
  const dist = ([u, v]: Pair) => Math.hypot(x - u, z - v)
  const end = dist(a) > dist(b) ? a : b
  return [x + (3 * (end[0] - x)) / dist(end), z + (3 * (end[1] - z)) / dist(end)]
}
for (const { s, t, point } of connections) {
  it('점프 없이 접점 왕복 ' + s.road + ' ↔ ' + t.road, () => {
    for (const [from, to] of [
      [s, t],
      [t, s],
    ]) {
      const [x, z] = approach(from, point)
      const w = new ParkWalker(solids, { x, z }, 'grade')
      try {
        for (const [u, v] of [point, approach(to, point)]) {
          for (let i = 0; i < 150; i++) {
            const dx = u - w.foot.x,
              dz = v - w.foot.z,
              d = Math.hypot(dx, dz)
            if (d < 0.04) break
            w.advance(dt, { x: (dx / d) * 0.4, y: 0, z: (dz / d) * 0.4 })
          }
          expect(Math.hypot(u - w.foot.x, v - w.foot.z)).toBeLessThan(0.04)
          expect(w.grounded).toBe(true)
        }
        expect(w.recoveries).toBe(0)
      } finally {
        w.dispose()
      }
    }
  })
}

it('산책로와 자전거도로 중심선에 장애물이 없는지 10cm 간격으로 확인한다', () => {
  const counts: number[] = []
  for (const { width, line } of roads) {
    if (width > 3) continue
    let count = 0
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [a, b] = line[i]
      const n = Math.ceil(Math.hypot(x - a, z - b) / 0.1)
      for (let k = 0; k <= n; k++) {
        const p = { x: x + ((a - x) * k) / n, z: z + ((b - z) * k) / n }
        if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 49) continue
        count++
        if (!safe(p, solids)) throw Error('길을 가로막은 장애물 ' + JSON.stringify(p))
      }
    }
    counts.push(count)
  }
  expect(counts).toHaveLength(4)
  expect(Math.min(...counts)).toBeGreaterThan(400)
})
it('경사에서 입력을 놓았을 때 미끄러지지 않는다', () => {
  const w = new ParkWalker(solids, { x: -10, z: -3 }, 'grade')
  try {
    for (let i = 0; i < 600; i++) w.advance(dt, { x: 0, y: 0, z: 0 })
    expect(Math.hypot(w.foot.x + 10, w.foot.z + 3)).toBeLessThan(0.01)
  } finally {
    w.dispose()
  }
})
