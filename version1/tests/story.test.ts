import { beforeAll, expect, it } from 'vitest'
import { detour, downhill, guidance, lap, lapLength, south } from '../src/game/course'
import { Lookout, spotIds, spots, towerYaw, type SpotId } from '../src/game/lookout'
import { accept, available, current, emptyJournal, lakeRound, looked, looking, observed, stepQuest } from '../src/game/quest'
import { wayTo } from '../src/game/way'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { Area } from '../src/world/area'
import { inWater } from '../src/world/lake'
import { gapTo, type Pair } from '../src/world/shape'
import { blocks, fixedSolids, hostPoints, ParkWalker, safe, spawn, tower, towerRing } from '../src/world/site'
import { approach } from '../src/world/tower'
import { locate } from '../src/world/zones'

beforeAll(initPhysics)
const gate = spots.gate

it('동문 앞 전망 지점은 포장 위의 빈 곳이고 충분히 올려다봐야 감상할 수 있다', () => {
  const solids = blocks([])
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36
    expect(safe({ x: gate.x + Math.sin(a) * gate.enter, z: gate.z + Math.cos(a) * gate.enter }, solids)).toBe(true)
  }
  expect(gapTo(gate, approach)).toBeLessThan(0.01)
  expect(gapTo(gate, towerRing, true)).toBeGreaterThan(10)
  // 마루와 이야기하는 거리와 겹치지 않는다.
  expect(Math.hypot(gate.x - hostPoints.maru.x, gate.z - hostPoints.maru.z)).toBeGreaterThan(3.3 + gate.leave)
  const v = new Lookout(false, gate)
  const yaw = towerYaw(gate)
  expect(v.update(gate, yaw + 90, -40, true)).toBe('right')
  expect(v.update(gate, yaw, 5, true)).toBe('up')
  expect(v.update(gate, yaw, -29, true)).toBe('up')
  expect(v.update(gate, yaw, -31, true)).toBe('ready')
  expect(v.update(gate, yaw, -27, true)).toBe('ready')
  expect(v.update(gate, yaw, -25, true)).toBe('up')
  // 시선 맞추기가 고르는 각도로는 언제나 감상할 수 있다.
  for (const id of spotIds) {
    const l = new Lookout(false, spots[id])
    expect(l.observe(true, spots[id], towerYaw(spots[id]), spots[id].aim, true)).toBe(true)
    for (const other of spotIds) if (other !== id) expect(l.update(spots[other], 0, 0, true)).toBe('away')
  }
})

it('이미 끝낸 감상만 다시 접속한 뒤에도 본 것으로 남는다', () => {
  const sky = accept(emptyJournal, 'sky-tower', gate)
  expect(spotIds.map((id) => looked(sky, id))).toEqual([false, false, false])
  expect(spotIds.map((id) => looked(observed(sky, 'gate'), id))).toEqual([false, true, false])
})

it('먼 표식까지는 호수를 가로지르지 않고 산책로로 안내한다', () => {
  const [bx, bz] = approach[0]
  for (const [from, to] of [
    [spawn, approach[0]],
    [{ x: bx, z: bz }, south.stops[0].point],
    [{ x: 390, z: -170 }, approach[0]],
    [{ x: -118, z: -90 }, south.stops[0].point],
  ] as [typeof spawn, Pair][]) {
    const way = wayTo(from, to)
    const length = way.points.slice(1).reduce((s, [x, z], i) => s + Math.hypot(x - way.points[i][0], z - way.points[i][1]), 0)
    expect(way.meters).toBeCloseTo(length, 6)
    expect(way.points.at(-1)).toEqual(to)
    // 길 위의 구간을 1m마다 확인한다. 물 위를 지나는 곳은 서쪽 다리뿐이다.
    for (let i = 2; i < way.points.length - 1; i++) {
      const [a, b] = way.points[i - 1],
        [c, d] = way.points[i]
      const n = Math.ceil(Math.hypot(c - a, d - b))
      for (let k = 0; k <= n; k++) {
        const p = { x: a + ((c - a) * k) / (n || 1), z: b + ((d - b) * k) / (n || 1) }
        if (inWater(p)) expect(p.x).toBeLessThan(-108)
      }
    }
  }
  // 한 바퀴의 절반보다 돌아가지 않는다.
  expect(wayTo({ x: lap[0][0], z: lap[0][1] }, lap[13]).meters).toBeLessThan(597)
  // 가까운 표식은 곧장 가리키고 거리도 직선으로 잰다.
  expect(detour(0, { x: spawn.x + 39, z: spawn.z }, south)).toBeNull()
  expect(guidance(0, { x: bx, z: bz + 30, yaw: 0 }, downhill)?.meters).toBeCloseTo(30)
  expect(detour(downhill.stops.length, spawn, downhill)).toBeNull()
})

it('동쪽 끝 전망 지점은 한 바퀴 길 위의 빈 곳이고 타워 앞으로 호수가 펼쳐진다', () => {
  const { east } = spots
  const solids = blocks([])
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36
    expect(safe({ x: east.x + Math.sin(a) * east.enter, z: east.z + Math.cos(a) * east.enter }, solids)).toBe(true)
  }
  expect(gapTo(east, lap)).toBeLessThan(0.01)
  // 타워 쪽으로 호수가 100m 넘게 펼쳐진다.
  const n = Math.hypot(tower[0] - east.x, tower[1] - east.z)
  let wet = 0
  for (let d = 0; d < n; d++)
    wet += Number(inWater({ x: east.x + ((tower[0] - east.x) * d) / n, z: east.z + ((tower[1] - east.z) * d) / n }))
  expect(wet).toBeGreaterThan(100)
})

it('한 바퀴 의뢰는 어디서 받아도 처음 표식부터 호수 전체를 돈다', () => {
  const { stops } = lakeRound.track
  expect(available(lakeRound)).toBe(true)
  expect(stops[0].remaining).toBeCloseTo(lapLength, 0)
  for (const p of [spawn, spots.east, hostPoints.maru]) {
    const j = accept(emptyJournal, 'lake-round', p)
    expect(j.active).toEqual({ id: 'lake-round', goal: 0, next: 0 })
    // 북쪽에서 받고 뒤쪽 표식을 먼저 지나도 인정하지 않는다.
    const [x, z] = stops[lakeRound.goals[1].at].point
    expect(stepQuest(j, { x, z }, true)).toBe(j)
  }
  // 다른 의뢰는 예전처럼 가까운 표식부터 시작한다.
  expect(accept(emptyJournal, 'lake-tower', spots.lake).active!.next).toBeGreaterThan(0)
})

it.each([
  ['lake-tower', 'sky-tower', 'lake-round'],
  ['lake-tower', 'lake-round', 'sky-tower'],
  ['sky-tower', 'lake-tower', 'lake-round'],
  ['sky-tower', 'lake-round', 'lake-tower'],
  ['lake-round', 'lake-tower', 'sky-tower'],
  ['lake-round', 'sky-tower', 'lake-tower'],
])('출발점에서 화살표만 따라 %s, %s, %s 순서로 모두 끝낸다', async (...order) => {
  const world = new ParkWalker(fixedSolids('flat'), spawn)
  const area = new Area(world)
  const settle = async () => {
    for (let i = 0; i < 4000 && !area.settled(); i++) await new Promise((r) => setTimeout(r, 0))
    expect(area.settled()).toBe(true)
  }
  const lookouts = spotIds.map((id): [SpotId, Lookout] => [id, new Lookout(false, spots[id])])
  let j = emptyJournal
  world.onStep = (_, g) => (j = stepQuest(j, world.foot, g))
  try {
    await area.load(spawn, new AbortController().signal)
    world.start(spawn)
    let zone = ''
    for (const id of order) {
      j = accept(j, id, world.foot)
      expect(j.active?.id).toBe(id)
      const { quest, next } = current(j)!
      // 안내된 거리에 코스 길이를 더하고 10% 여유를 둔다. 막히면 시간 안에 끝나지 않는다.
      const all = guidance(next, { ...world.foot, yaw: 0 }, quest.track)!.meters + quest.track.stops[0].remaining
      const limit = (all / 4 / dt) * 1.1
      for (let steps = 0; j.active; steps++) {
        if (steps > limit) throw Error(`막힘: ${id} ${j.active.next}번째, ${world.foot.x}, ${world.foot.z}`)
        const seen = lookouts.find(([spot, l]) =>
          l.observe(true, world.foot, towerYaw(world.foot), spots[spot].aim, world.grounded, looking(j, spot)),
        )
        if (seen) j = observed(j, seen[0])
        const now = current(j)!
        const r = (guidance(now.next, { ...world.foot, yaw: 0 }, now.quest.track)!.angle * Math.PI) / 180
        world.advance(dt, { x: Math.sin(r), y: 0, z: -Math.cos(r) })
        area.follow(world.foot, dt)
        const here = locate(world.foot)
        if (zone !== `${here.column},${here.row}`) {
          zone = `${here.column},${here.row}`
          await settle()
        }
        if (inWater(world.foot)) expect(world.foot.x).toBeLessThan(-108)
      }
      const [x, z] = quest.track.stops.at(-1)!.point
      expect(Math.hypot(world.foot.x - x, world.foot.z - z)).toBeLessThan(quest.track.reach + 0.1)
    }
    expect(j).toEqual({ done: order, active: null })
    expect(world.recoveries).toBe(0)
  } finally {
    area.dispose()
    world.dispose()
  }
}, 60000)

it('출발점에서 멀리 떠나는 화살표가 다온을 뚫고 지나가지 않는다', () => {
  const p = { ...spawn, yaw: 0 }
  let closest = Infinity
  for (let i = 0; i < 400; i++) {
    const a = (guidance(0, p, downhill)!.angle * Math.PI) / 180
    p.x += Math.sin(a) * 0.1
    p.z -= Math.cos(a) * 0.1
    closest = Math.min(closest, Math.hypot(p.x - hostPoints.daon.x, p.z - hostPoints.daon.z))
  }
  // 서쪽 다리 쪽으로 30m 넘게 나아간다.
  expect(p.x).toBeLessThan(spawn.x - 25)
  // 누리와 다온의 몸이 닿지 않는 거리
  expect(closest).toBeGreaterThan(0.9)
})
