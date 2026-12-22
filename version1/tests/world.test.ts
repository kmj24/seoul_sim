import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { blocks, loadSite, ParkWalker, safe, shore, spawn } from '../src/world/site'
import { initPhysics, dt } from '../src/systems/physics/physics'
import { constrainCamera, type Solid } from '../src/systems/Walker'
import { bounds, locate, plan, ZoneManager, type ZoneId } from '../src/world/zones'

let solids: Solid[]
let site: Awaited<ReturnType<typeof loadSite>>
beforeAll(async () => {
  await initPhysics()
  site = await loadSite(new AbortController().signal)
  solids = blocks(site.tiles)
})
afterAll(() => site.dispose())

describe('M0 · 동호 남측 지도', () => {
  it('50m 격자 네 칸의 지면과 건물 네 동에 실측 평면 좌표를 사용한다', () => {
    expect(site.tiles.length).toBe(4)
    const ids = new Set<number>()
    for (const tile of site.tiles) {
      const { x, z, size } = bounds(tile.id)
      expect(size).toBe(50)
      for (const [u, v] of [...tile.land, ...tile.buildings.flatMap((b) => b.ring)]) {
        expect(Math.abs(u - x)).toBeLessThanOrEqual(25)
        expect(Math.abs(v - z)).toBeLessThanOrEqual(25)
      }
      tile.buildings.forEach((b) => ids.add(b.osm))
    }
    expect([...ids].sort()).toEqual([730009515, 730009516, 801832682, 801832683])
    expect(shore(-46.2)).toBeCloseTo(-27.1)
    expect(shore(26.7)).toBeCloseTo(-32.9)
    expect(safe(spawn, solids)).toBe(true)
  })
  it('닫힌 장면으로 돌아온 응답을 붙이지 않는다', async () => {
    const manager = new ZoneManager<number, number>({
      fetch: async () => 1,
      build: () => 1,
      release: () => {},
    })
    manager.update(plan(spawn))
    expect(manager.loading).toBe(4)
    manager.dispose()
    await Promise.resolve()
    expect(manager.active().size).toBe(0)
    expect(manager.counters.stale).toBe(4)
  })
  it('실패한 요청은 재시도하고 다섯 번 왕복 후 모두 해제한다', async () => {
    let failure = true,
      live = 0
    const manager = new ZoneManager<number, number>({
      fetch: async () => {
        if (failure) throw Error('지연')
        return 1
      },
      build: () => ++live,
      release: () => {
        live--
      },
    })
    const focus = (zone: ZoneId) => new Map([[zone, 'near' as const]])
    manager.update(focus('0,0'))
    await Promise.resolve()
    expect(manager.counters.failed).toBe(1)
    failure = false
    for (let i = 0; i < 5; i++)
      for (const z of ['0,0', '1,0'] as const) {
        manager.update(focus(z))
        await Promise.resolve()
        expect(manager.settled()).toBe(true)
        expect(live).toBe(1)
      }
    manager.dispose()
    expect(live).toBe(0)
  })
  it('시작 전 취소한 로더는 즉시 종료한다', async () => {
    const c = new AbortController()
    c.abort()
    await expect(loadSite(c.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('K2 · 구역 경계를 지나는 이동', () => {
  it.each([30, 60, 120])('%iHz에서 10초간 걷기와 달리기', (hz) => {
    for (const speed of [1.6, 4]) {
      const world = new ParkWalker(solids, { x: -12, z: 16 })
      try {
        for (let i = 0; i < 10 * hz; i++) world.advance(1 / hz, { x: speed / 4, y: 0, z: 0 })
        expect(world.steps).toBe(600)
        expect(world.foot.x + 12).toBeCloseTo(speed * 10, 2)
        expect(locate(world.foot).column).toBe(1)
        expect(world.recoveries).toBe(0)
      } finally {
        world.dispose()
      }
    }
  })
})

describe('K3 · 보행 경계와 안전 위치', () => {
  it('점프해도 호안선을 넘지 않고 안전 위치가 물에 저장되지 않는다', () => {
    const w = new ParkWalker(solids, { x: 0, z: -26 })
    try {
      w.jump()
      for (let i = 0; i < 200; i++) {
        w.advance(dt, { x: 0, y: 0, z: -1 })
        expect(w.foot.z).toBeGreaterThan(shore(w.foot.x))
      }
      expect(w.foot.z).toBeLessThan(-29)
      expect(safe(w.checkpoint, solids)).toBe(true)
    } finally {
      w.dispose()
    }
  })
  it('건물 벽과 카메라 충돌을 같은 외곽선에서 처리한다', () => {
    const w = new ParkWalker(solids, { x: -5, z: 24 })
    try {
      for (let i = 0; i < 180; i++) w.advance(dt, { x: 0, y: 0, z: 1 })
      expect(w.foot.z).toBeGreaterThan(31)
      expect(w.foot.z).toBeLessThan(34)
      expect(constrainCamera(w, w.foot, 0, 10, 6, true, 6, dt).distance).toBeLessThan(1)
    } finally {
      w.dispose()
    }
  })
  it('외곽에서 멈추고 낙하하면 마지막 안전 좌표로 복귀한다', () => {
    class Fall extends ParkWalker {
      drop() {
        this.put({ x: 60, y: -4, z: 0 }, false)
      }
    }
    const w = new Fall(solids, { x: 40, z: 8 })
    try {
      for (let i = 0; i < 200; i++) w.advance(dt, { x: 1, y: 0, z: 0 })
      expect(w.foot.x).toBeGreaterThan(49)
      expect(w.foot.x).toBeLessThan(50)
      const saved = w.checkpoint
      w.drop()
      w.advance(dt, { x: 0, y: 0, z: 0 })
      expect(w.recoveries).toBe(1)
      expect(w.checkpoint).toEqual(saved)
      expect(w.foot.x).toBeCloseTo(saved.x)
    } finally {
      w.dispose()
    }
  })
})
