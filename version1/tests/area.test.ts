import 'fake-indexeddb/auto'
import { beforeAll, expect, it, vi } from 'vitest'
import { database, openSave } from '../src/game/save'
import { emptyJournal } from '../src/game/quest'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { Area, loadTile, retryAfter } from '../src/world/area'
import context from '../src/world/east/context.json'
import routes from '../src/world/east/routes.json'
import { inWater } from '../src/world/lake'
import { fixedSolids, ParkWalker, safe, spawn, tower, towerRing } from '../src/world/site'
import { gapTo } from '../src/world/shape'
import { bottom, columns, left, locate, plan, right, rows, top, type ZoneId } from '../src/world/zones'

beforeAll(initPhysics)
const signal = () => new AbortController().signal
// 요청한 구역의 응답을 다음 순서로 넘긴다. 실제 파일은 빠르므로 지연은 검사에서 직접 만든다.
const settle = async (area: Area) => {
  for (let i = 0; i < 400 && !area.settled(); i++) await Promise.resolve()
  if (!area.settled()) await vi.waitFor(() => expect(area.settled()).toBe(true))
}
function open(fetch = loadTile, dress?: (zone: ZoneId) => () => void) {
  const world = new ParkWalker(fixedSolids('flat'), spawn)
  const base = world.size
  const area = new Area(world, dress, fetch)
  return {
    world,
    area,
    base,
    close() {
      area.dispose()
      expect(world.size).toBe(base)
      world.dispose()
    },
  }
}

it('구역 수와 범위가 지도 파일과 같다', () => {
  expect([columns, rows, left, top, right, bottom]).toEqual([11, 10, -150, -450, 400, 50])
  expect(context.buildings).toHaveLength(35)
  expect(locate(spawn)).toEqual({ column: 2, row: 8 })
})

it('구역 경계를 다섯 번 왕복해도 충돌체와 소품이 늘지 않는다', async () => {
  const shown = new Map<ZoneId, number>()
  const { world, area, close } = open(loadTile, (zone) => {
    shown.set(zone, (shown.get(zone) ?? 0) + 1)
    return () => shown.set(zone, shown.get(zone)! - 1)
  })
  const visible = () => [...shown.values()].reduce((a, b) => a + b, 0)
  // 동호 남쪽 물가를 따라 세 칸을 오간다. 매번 양 끝에서 같은 상태여야 한다.
  const ends = [
    { x: -20, z: -14 },
    { x: 130, z: -40 },
  ]
  try {
    await area.load(ends[0], signal())
    await settle(area)
    const first = new Map<number, unknown>()
    for (let round = 0; round < 5; round++)
      for (const [i, end] of ends.entries()) {
        world.start(end)
        area.follow(world.foot, dt)
        await settle(area)
        const now = {
          size: world.size,
          live: world.live.length,
          visible: visible(),
          levels: area.levels(),
          gated: area.gated,
        }
        if (round) expect(now).toEqual(first.get(i))
        else first.set(i, now)
        expect(now.gated).toBe(0)
        expect(now.visible).toBe(now.levels.near)
        expect(Math.max(...shown.values())).toBe(1)
      }
    expect(area.counters.released).toBeGreaterThan(20)
    expect(area.counters.failed + area.counters.revived).toBe(0)
  } finally {
    close()
    expect(visible()).toBe(0)
  }
})

it('준비되지 않은 구역에는 들어가지 못하고 준비되면 이어서 걷는다', async () => {
  const late = new Map<ZoneId, () => void>()
  // 동쪽으로 갈수록 응답이 오지 않는 연결
  const { world, area, close } = open((zone) =>
    Number(zone.split(',')[0]) < 6
      ? loadTile(zone)
      : new Promise((resolve) => late.set(zone, () => void loadTile(zone).then(resolve))),
  )
  try {
    // 나무를 피해 동쪽으로 이어지는 산책로 위를 달린다.
    const start = { x: 60, z: -31.55 }
    await area.load(start, signal())
    world.start(start)
    const run = async (seconds: number) => {
      for (let i = 0; i < seconds / dt; i++) {
        if (world.grounded && i % 30 === 0) world.jump()
        const [x, z] = world.foot.x < 111.5 ? [112.7, -41] : [198.1, -63.1]
        const dx = x - world.foot.x,
          dz = z - world.foot.z,
          d = Math.hypot(dx, dz)
        world.advance(dt, { x: dx / d, y: 0, z: dz / d })
        area.follow(world.foot, dt)
        if (i % 60 === 0) await Promise.resolve()
      }
    }
    // 6번째 칸은 X 150m에서 시작한다. 뛰어올라도 넘지 못한다.
    await run(30)
    expect(world.foot.x).toBeGreaterThan(149)
    expect(world.foot.x).toBeLessThan(150)
    expect(area.held(world.foot)).toBe(true)
    expect(safe({ x: 160, z: -53.2 }, world.live)).toBe(false)
    expect(world.recoveries).toBe(0)
    for (const answer of late.values()) answer()
    await settle(area)
    expect(area.gated).toBe(0)
    expect(area.held(world.foot)).toBe(false)
    await run(4)
    expect(world.foot.x).toBeGreaterThan(160)
  } finally {
    close()
  }
}, 10000)

it('실패한 구역은 2초 뒤 다시 요청하고 그동안 충돌체를 남기지 않는다', async () => {
  let broken = false
  const { world, area, close } = open((zone) => (broken ? Promise.reject(Error('끊김')) : loadTile(zone)))
  try {
    await area.load(spawn, signal())
    await settle(area)
    broken = true
    const far = { x: 60, z: 30 }
    world.start(far)
    area.follow(world.foot, dt)
    await vi.waitFor(() => expect(area.counters.failed).toBeGreaterThan(0))
    const { failed, requests } = area.counters
    expect(area.gated).toBeGreaterThan(0)
    for (let t = 0; t < retryAfter - 0.1; t += dt) area.follow(world.foot, dt)
    expect(area.counters.requests).toBe(requests)
    broken = false
    for (let t = 0; t < 0.2; t += dt) area.follow(world.foot, dt)
    await settle(area)
    expect(area.counters.failed).toBe(failed)
    expect(area.gated).toBe(0)
  } finally {
    close()
  }
})

it('첫 구역을 읽지 못하거나 장면을 닫으면 시작을 멈춘다', async () => {
  const bad = open(() => Promise.reject(Error('끊김')))
  await expect(bad.area.load(spawn, signal())).rejects.toThrow('호수 구역')
  bad.close()
  const stop = new AbortController()
  const slow = open(() => new Promise(() => {}))
  const waiting = slow.area.load(spawn, stop.signal)
  stop.abort()
  await expect(waiting).rejects.toMatchObject({ name: 'AbortError' })
  slow.close()
  const closed = open()
  await expect(closed.area.load(spawn, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  closed.close()
})

it('멀리서 저장한 위치는 주변 건물을 불러온 뒤 검사해 복원한다', async () => {
  const north = { x: 200, z: -238, yaw: 40 }
  const inside = context.buildings.map(({ ring }) => ring).find((r) => r.every(([x, z]) => x > 260 && z > -20))!
  const wall = {
    x: inside.reduce((s, p) => s + p[0], 0) / inside.length,
    z: inside.reduce((s, p) => s + p[1], 0) / inside.length,
    yaw: 0,
  }
  for (const [point, expected] of [
    [north, north],
    [wall, spawn],
  ] as const) {
    const { world, area, close } = open()
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open(database, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('player')
      request.onsuccess = () => resolve(request.result)
    })
    db.transaction('player', 'readwrite')
      .objectStore('player')
      .put({ version: 1, ...point }, 'south')
    db.close()
    const save = await openSave(world.live, 'flat', (p) => area.load(p, signal()))
    try {
      expect(save.point).toEqual(expected)
      world.start(save.point)
      expect(safe(world.foot, world.live)).toBe(true)
      await save.save({ ...north, yaw: 1 }, emptyJournal).catch((e) => expect(point).toBe(wall) ?? e)
      // 멀리 있어도 출발점 주변은 남아 있어 바로 돌아간다.
      world.reset()
      area.follow(world.foot, 0)
      expect(area.held(world.foot)).toBe(false)
      expect(safe(world.foot, world.live)).toBe(true)
    } finally {
      save.close()
      close()
    }
  }
})

it.each([
  ['동호 한 바퀴', routes.loop.line],
  ['동호 반대로 한 바퀴', [...routes.loop.line].reverse()],
  ['타워 앞까지', routes.tower.line],
  ['타워 앞에서 호숫길로', [...routes.tower.line].reverse()],
])('%s 걷는 동안 구역이 바뀌어도 막히거나 떨어지지 않는다', async (_, line) => {
  const { world, area, close } = open()
  try {
    const [x, z] = line[0]
    await area.load({ x, z }, signal())
    world.start({ x, z })
    const zones = new Set<string>()
    for (const target of line.slice(1)) {
      const limit = world.steps + (Math.hypot(target[0] - world.foot.x, target[1] - world.foot.z) / 4 / dt) * 1.3 + 40
      while (true) {
        const dx = target[0] - world.foot.x,
          dz = target[1] - world.foot.z,
          d = Math.hypot(dx, dz)
        if (d < 0.1) break
        world.advance(dt, { x: dx / d, y: 0, z: dz / d })
        area.follow(world.foot, dt)
        const { column, row } = locate(world.foot)
        if (!zones.has(`${column},${row}`)) {
          zones.add(`${column},${row}`)
          await settle(area)
        }
        if (world.steps > limit) throw Error(`막힘: ${world.foot.x}, ${world.foot.z} → ${target}`)
        if (inWater(world.foot)) expect(world.foot.x).toBeLessThan(-108)
      }
    }
    expect(world.recoveries).toBe(0)
    expect(area.counters.failed).toBe(0)
    expect(zones.size).toBeGreaterThan(line.length === routes.loop.line.length ? 20 : 3)
  } finally {
    close()
  }
}, 30000)

it('건물과 타워를 뚫지 못하고 타워 안은 저장하지 않는다', async () => {
  const { world, area, close } = open()
  try {
    const at = { x: tower[0] + 45, z: tower[1] }
    await area.load(at, signal())
    world.start(at)
    for (let i = 0; i < 500; i++) world.advance(dt, { x: -1, y: 0, z: 0 })
    // 동쪽 벽 앞에서 멈춘다.
    expect(world.foot.x).toBeGreaterThan(tower[0] + 30)
    expect(gapTo(world.foot, towerRing, true)).toBeLessThan(0.6)
    expect(safe({ x: tower[0], z: tower[1] }, world.live)).toBe(false)
    expect(plan(at).size).toBeLessThanOrEqual(25)
  } finally {
    close()
  }
})
