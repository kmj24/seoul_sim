import { beforeAll, expect, it } from 'vitest'
import { waterLevel } from '../src/game/sound'
import { Walker, skin } from '../src/systems/Walker'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { bridge, dry, inWater, shoreDistance, shoreWalls } from '../src/world/lake'
import routes from '../src/world/east/routes.json'
import water from '../src/world/east/water.json'
import { bank, safe, shore, spawn } from '../src/world/site'
import { terrain } from '../src/world/landscape'
import { floor } from '../src/world/terrain'

beforeAll(initPhysics)

// 구역 불러오기(D14) 전이므로 평지와 물가 벽만 있는 전체 호수에서 검사한다.
class LakeWalker extends Walker {
  constructor(at: { x: number; z: number }) {
    super(
      [
        floor('flat'),
        ...shoreWalls().map((w) => ({ x: w.x, y: 1.5, z: w.z, w: w.length, h: 3, d: w.depth, yaw: w.yaw })),
      ],
      (p, i) => i === 0 && dry(p),
      { ...at, y: skin },
    )
  }
  drop() {
    this.put({ x: this.foot.x, y: -4, z: this.foot.z }, false)
  }
}
const toward = (w: Walker, [x, z]: number[], speed = 1) => {
  const dx = x - w.foot.x,
    dz = z - w.foot.z,
    d = Math.hypot(dx, dz) || 1
  return { x: (dx / d) * speed, y: 0, z: (dz / d) * speed }
}
const onBridge = (p: { x: number; z: number }) => inWater(p) && Math.abs(p.x + 111.5) < 4
// 동호 물가를 약 15m마다 하나씩 고르고 육지 쪽 방향을 함께 구한다.
const banks = water.lake[0].flatMap((a, i, ring) => {
  const b = ring[(i + 1) % ring.length]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  return Array.from({ length: Math.ceil(length / 15) }, (_, k, n = Math.ceil(length / 15)) => {
    const t = (k + 0.5) / n
    const p = { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t }
    const out = { x: (b[1] - a[1]) / length, z: -(b[0] - a[0]) / length }
    const side = inWater({ x: p.x + out.x * 0.1, z: p.z + out.z * 0.1 }) ? -1 : 1
    return { ...p, nx: out.x * side, nz: out.z * side }
  }).filter((p) => p.x > -104)
})

it('지금 걷는 구역의 안전 위치와 물소리는 이전 계산과 같다', () => {
  const old = (p: { x: number; z: number }) => {
    let best = Infinity
    for (let i = 1; i < bank.length; i++) {
      const [x, z] = bank[i - 1],
        dx = bank[i][0] - x,
        dz = bank[i][1] - z
      const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz)))
      best = Math.min(best, Math.hypot(p.x - x - t * dx, p.z - z - t * dz))
    }
    return 1 / (1 + (best / 14) ** 2)
  }
  let checked = 0
  for (let x = -49.4; x <= 49.4; x += 0.4)
    for (let z = -34; z <= 49.4; z += z < -24 ? 0.02 : 1) {
      const p = { x, z }
      const before = z >= shore(x) + 0.8
      // 이전에 저장한 위치는 모두 복원한다. 새로 허용하는 폭은 3cm보다 좁다.
      if (before) expect(dry(p), `${x},${z}`).toBe(true)
      else if (dry(p)) expect(shore(x) + 0.8 - z).toBeLessThan(0.03)
      if (before) expect(waterLevel(p)).toBeCloseTo(old(p), 9)
      checked++
    }
  expect(checked).toBeGreaterThan(100000)
  expect(safe(spawn, [])).toBe(true)
  // 이전과 같은 호안 세 구간만 벽이 된다.
  const near = shoreWalls({ left: -50, top: -50, right: 50, bottom: 50 })
  const spans = bank.slice(1).map((b, i) => Math.hypot(b[0] - bank[i][0], b[1] - bank[i][1]) + 0.15)
  expect(near.map((w) => w.length.toFixed(4)).sort()).toEqual(
    spans
      .slice(2)
      .map((n) => n.toFixed(4))
      .sort(),
  )
})

it('동서남북 어느 물가에서든 달리며 점프해도 물에 들어가지 않는다', () => {
  const faces = new Set<string>()
  expect(banks.length).toBeGreaterThan(60)
  for (const { x, z, nx, nz } of banks) {
    faces.add(Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? '동' : '서') : nz > 0 ? '남' : '북')
    const land = { x: x + nx * 2.5, z: z + nz * 2.5 }
    expect(inWater(land), `${x},${z}`).toBe(false)
    const w = new LakeWalker(land)
    try {
      w.jump()
      for (let i = 0; i < 90; i++) {
        if (w.grounded) w.jump()
        w.advance(dt, { x: -nx, y: 0, z: -nz })
        expect(inWater(w.foot), `${w.foot.x},${w.foot.z}`).toBe(false)
      }
      expect(shoreDistance(w.foot)).toBeLessThan(1)
      expect(dry(w.checkpoint)).toBe(true)
      const saved = w.checkpoint
      w.drop()
      w.advance(dt, { x: 0, y: 0, z: 0 })
      expect(w.recoveries).toBe(1)
      expect(Math.hypot(w.foot.x - saved.x, w.foot.z - saved.z)).toBeLessThan(0.01)
    } finally {
      w.dispose()
    }
  }
  expect([...faces].sort()).toEqual(['남', '동', '북', '서'].sort())
}, 30000)

it('다리는 양방향으로 건너고 난간 밖으로 떨어지지 않는다', () => {
  const [a, b] = [bridge.from, bridge.to]
  const mid = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 }
  expect(inWater(mid)).toBe(true)
  expect(dry(mid)).toBe(true)
  expect(waterLevel(mid)).toBe(1)
  // 다리 옆의 물은 걸을 수 없는 곳이다.
  expect(dry({ x: mid.x + 3, z: mid.z })).toBe(false)
  expect(dry({ x: mid.x - 3, z: mid.z })).toBe(false)
  for (const side of [-1, 1]) {
    const w = new LakeWalker(mid)
    try {
      for (let i = 0; i < 150; i++) {
        if (w.grounded) w.jump()
        w.advance(dt, { x: side, y: 0, z: 0 })
      }
      const off = Math.abs(w.foot.x - mid.x)
      expect(off).toBeGreaterThan(1)
      expect(off).toBeLessThan(bridge.width / 2)
      w.drop()
      w.advance(dt, { x: 0, y: 0, z: 0 })
      expect(dry(w.foot)).toBe(true)
    } finally {
      w.dispose()
    }
  }
})

it.each([
  ['시계 방향', false],
  ['반대 방향', true],
])('산책로를 따라 %s으로 동호를 한 바퀴 걷는다', (_, reverse) => {
  const line = reverse ? [...routes.loop.line].reverse() : routes.loop.line
  const w = new LakeWalker({ x: line[0][0], z: line[0][1] })
  let metres = 0,
    crossing = 0
  w.onStep = (d) => {
    metres += d
  }
  try {
    for (const target of line.slice(1)) {
      const limit = w.steps + (Math.hypot(target[0] - w.foot.x, target[1] - w.foot.z) / 4 / dt) * 1.2 + 30
      while (Math.hypot(target[0] - w.foot.x, target[1] - w.foot.z) > 0.1) {
        w.advance(dt, toward(w, target))
        if (w.steps > limit) throw Error(`막힘: ${w.foot.x}, ${w.foot.z} → ${target}`)
        if (inWater(w.foot)) {
          expect(onBridge(w.foot)).toBe(true)
          expect(dry(w.foot)).toBe(true)
          crossing++
        }
      }
    }
    expect(w.recoveries).toBe(0)
    expect(Math.abs(metres - routes.loop.length)).toBeLessThan(8)
    expect(crossing * dt * 4).toBeGreaterThan(20)
  } finally {
    w.dispose()
  }
}, 30000)

it('땅 메시는 호수 자리만 비우고 섬을 채운다', () => {
  const geo = terrain()
  const p = geo.getAttribute('position'),
    index = geo.index!
  const covers = (x: number, z: number) => {
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k))
      const side = (m: number, n: number) =>
        (p.getX(n) - p.getX(m)) * (z - p.getZ(m)) - (p.getZ(n) - p.getZ(m)) * (x - p.getX(m))
      const s = [side(a, b), side(b, c), side(c, a)]
      if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return true
    }
    return false
  }
  for (let x = -690; x < 420; x += 13)
    for (let z = -460; z < 60; z += 13) expect(covers(x, z), `${x},${z}`).toBe(!inWater({ x, z }))
  geo.dispose()
})
