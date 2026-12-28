import { beforeAll, expect, it } from 'vitest'
import { advanceCourse, guidance, lap, lapLength, makeLap, progress, type Turn } from '../src/game/course'
import { place } from '../src/game/place'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { Area } from '../src/world/area'
import { inWater } from '../src/world/lake'
import { gapTo, type Pair } from '../src/world/shape'
import { fixedSolids, ParkWalker, spawn } from '../src/world/site'
import { locate } from '../src/world/zones'

beforeAll(initPhysics)
const turns: Turn[] = ['clockwise', 'counter']
const starts = {
  출발점: spawn,
  '타워 앞': { x: 55.7, z: -307.5 },
  동쪽: { x: 390, z: -260 },
  '서쪽 다리': { x: -111.5, z: -117 },
  '길의 꺾인 곳': { x: lap[0][0], z: lap[0][1] },
}
// 화면 좌표에서 넓이의 부호가 양수면 시계 방향이다.
const area = (points: Pair[]) =>
  points.reduce((sum, [x, z], i) => {
    const [a, b] = points[(i + 1) % points.length]
    return sum + x * b - a * z
  }, 0)

it.each(Object.entries(starts))('%s에서 고르면 가장 가까운 길에서 출발해 제자리로 돌아온다', (_, p) => {
  const [right, left] = turns.map((turn) => makeLap(p, turn).stops)
  expect(area(right.map((s) => s.point))).toBeGreaterThan(0)
  expect(area(left.map((s) => s.point))).toBeLessThan(0)
  for (const stops of [right, left]) {
    for (const i of [0, 1]) expect(stops[0].point[i]).toBeCloseTo(stops.at(-1)!.point[i], 6)
    expect(Math.hypot(p.x - stops[0].point[0], p.z - stops[0].point[1])).toBeCloseTo(gapTo(p, lap), 6)
    expect(Math.abs(stops[0].remaining - lapLength)).toBeLessThan(0.1)
    expect(stops.at(-1)!.remaining).toBe(0)
    for (let i = 1; i < stops.length; i++) {
      const step = stops[i - 1].remaining - stops[i].remaining
      expect(step).toBeGreaterThan(0)
      expect(step).toBeLessThan(20.01)
      expect(gapTo({ x: stops[i].point[0], z: stops[i].point[1] }, lap)).toBeLessThan(1e-6)
    }
  }
})

it('길옆 잔디로 걸어도 표식을 놓치지 않지만 호수 건너편에서는 통과하지 않는다', () => {
  const track = makeLap(spawn, 'counter')
  let next = 0
  for (const [i, { point }] of track.stops.entries()) {
    // 길 가운데에서 바깥으로 5m 벗어난 곳
    const [a, b] = track.stops[i ? i - 1 : 1].point
    const d = Math.hypot(point[0] - a, point[1] - b)
    const p = { x: point[0] + ((point[1] - b) / d) * 5, z: point[1] - ((point[0] - a) / d) * 5 }
    next = advanceCourse(next, p, true, track)
    expect(next).toBe(i + 1)
  }
  expect(advanceCourse(1, { x: 117, z: -234 }, true, track)).toBe(1)
})

it('반대로 돌아가도 진척은 줄지 않고 앞쪽 표식을 건너뛰지 못한다', () => {
  const track = makeLap(spawn, 'counter')
  const at = (i: number) => ({ x: track.stops[i].point[0], z: track.stops[i].point[1] })
  let next = 0
  for (let i = 0; i <= 10; i++) next = advanceCourse(next, at(i), true, track)
  expect(next).toBe(11)
  const kept = progress(next, track)
  // 출발점이자 도착점인 곳까지 되돌아가도 완주로 치지 않는다.
  for (let i = 9; i >= 0; i--) next = advanceCourse(next, at(i), true, track)
  expect(next).toBe(11)
  expect(progress(next, track)).toBe(kept)
  // 반대쪽으로 한 바퀴 돌아와도 다음 표식부터 순서대로 이어간다.
  for (let i = track.stops.length - 1; i > 11; i--) next = advanceCourse(next, at(i), true, track)
  expect(next).toBe(11)
  for (let i = 11; i < track.stops.length; i++) next = advanceCourse(next, at(i), true, track)
  expect(next).toBe(track.stops.length)
  expect(progress(next, track)).toBe(1)
  expect(guidance(next, { ...spawn }, track)).toBeNull()
})

it.each([
  ['출발점', 'clockwise', spawn],
  ['출발점', 'counter', spawn],
  ['북쪽 산책로', 'clockwise', { x: 150, z: -232 }],
  ['북쪽 산책로', 'counter', { x: 150, z: -232 }],
] as const)('%s에서 화살표만 따라 %s 방향으로 완주한다', async (_, turn, from) => {
  const world = new ParkWalker(fixedSolids('flat'), spawn)
  const zones = new Area(world)
  const settle = async () => {
    for (let i = 0; i < 4000 && !zones.settled(); i++) await new Promise((r) => setTimeout(r, 0))
    expect(zones.settled()).toBe(true)
  }
  try {
    await zones.load(from, new AbortController().signal)
    world.start(from)
    const track = makeLap(from, turn)
    let next = 0,
      zone = ''
    const names: string[] = []
    world.onStep = (_, g) => (next = advanceCourse(next, world.foot, g, track))
    // 달리기 4m/s로 걸리는 시간에 10%를 더한다. 어딘가에 걸리면 시간 안에 끝나지 않는다.
    const limit = ((lapLength + 20) / 4 / dt) * 1.1
    let steps = 0
    while (next < track.stops.length) {
      if (steps++ > limit) throw Error(`막힘: ${next}번째, ${world.foot.x}, ${world.foot.z}`)
      const r = (guidance(next, { x: world.foot.x, z: world.foot.z, yaw: 0 }, track)!.angle * Math.PI) / 180
      world.advance(dt, { x: Math.sin(r), y: 0, z: -Math.cos(r) })
      zones.follow(world.foot, dt)
      const here = locate(world.foot)
      if (zone !== `${here.column},${here.row}`) {
        zone = `${here.column},${here.row}`
        await settle()
      }
      if (inWater(world.foot)) expect(world.foot.x).toBeLessThan(-108)
      if (place(world.foot) !== names.at(-1)) names.push(place(world.foot))
    }
    expect(world.recoveries).toBe(0)
    expect(new Set(names).size).toBe(4)
    expect(Math.hypot(world.foot.x - track.stops[0].point[0], world.foot.z - track.stops[0].point[1])).toBeLessThan(6.1)
  } finally {
    zones.dispose()
    world.dispose()
  }
}, 30000)
