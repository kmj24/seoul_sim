import { beforeAll, expect, it } from 'vitest'
import { course, advanceCourse, guidance } from '../src/game/course'
import { blocks, loadSite, ParkWalker, spawn } from '../src/world/site'
import { initPhysics, dt } from '../src/systems/physics/physics'
import { speeds } from '../src/systems/Walker'

beforeAll(initPhysics)
it('해제 상태, 공중, 순서를 건너뛴 도착은 진행시키지 않는다', () => {
  const [x, z] = course.at(-1)!.point
  expect(advanceCourse(-1, spawn, true)).toBe(-1)
  expect(advanceCourse(0, spawn, false)).toBe(0)
  expect(advanceCourse(0, spawn, true)).toBe(1)
  expect(advanceCourse(1, { x, z }, true)).toBe(1)
  expect(advanceCourse(course.length, { x, z }, true)).toBe(course.length)
  expect(guidance(course.length, spawn)).toBeNull()
})
it('시선에 상대적인 화살표와 첫 지점까지의 거리를 구한다', () => {
  expect(guidance(0, { x: spawn.x, z: spawn.z + 5, yaw: 0 })).toMatchObject({ meters: 5, angle: 0 })
  expect(guidance(0, { x: spawn.x - 5, z: spawn.z, yaw: -90 })?.angle).toBeCloseTo(0)
  expect(course[0].remaining).toBeGreaterThan(70)
  expect(course[0].remaining).toBeLessThan(72)
  expect(course.at(-1)?.remaining).toBe(0)
})
it.each([speeds.walk, speeds.run])('%sm/s로 표식만 따라가서 코스를 완주한다', async (speed) => {
  const site = await loadSite(new AbortController().signal)
  const w = new ParkWalker(blocks(site.tiles), spawn)
  let next = 0,
    air = 0
  w.onStep = (_, g) => {
    if (!g) air++
    next = advanceCourse(next, w.foot, g)
  }
  try {
    w.advance(dt, { x: 0, y: 0, z: 0 })
    for (let i = 0; i < Math.ceil(80 / speed / dt) && next < course.length; i++) {
      const guide = guidance(next, { x: w.foot.x, z: w.foot.z, yaw: 0 })!
      const r = (guide.angle * Math.PI) / 180
      w.advance(dt, { x: (Math.sin(r) * speed) / speeds.run, y: 0, z: (-Math.cos(r) * speed) / speeds.run })
    }
    expect(next).toBe(course.length)
    expect(air).toBe(0)
    expect(w.recoveries).toBe(0)
    expect(w.foot.x).toBeGreaterThan(38.7)
  } finally {
    w.dispose()
    site.dispose()
  }
})
