import { it, expect, beforeAll, afterEach, beforeEach } from 'vitest'
import { initPhysics, dt } from '../src/experiments/03-physics/physics'
import {
  CourseWorld,
  constrainCamera,
  direction,
  lanes,
  cameraRadius,
} from '../src/experiments/03-physics/course'
import { Vector3, Box3 } from 'three'
beforeAll(initPhysics)
let world: CourseWorld
beforeEach(() => {
  world = new CourseWorld()
})
afterEach(() => world.dispose())
const idle = new Vector3()
it.each(lanes.map((l, i) => [i, l.name] as const))('코스 %i %s · 양쪽 10회씩 보행', (lane) => {
  for (const side of [1, -1])
    for (let trial = 0; trial < 10; trial++) {
      world.spawn(lane, side)
      let peak = 0,
        air = 0
      const dir = direction(new Set(['W']), side === 1 ? 0 : 180)
      for (let i = 0; i < 205; i++) {
        world.advance(dt, dir)
        peak = Math.max(peak, world.foot.y)
        if (!world.grounded) air++
      }
      const z = world.foot.z * side
      if (lane === 0 || lane === 3) {
        expect(z).toBeGreaterThan(lane === 0 ? 0.55 : 0.42)
        expect(z).toBeLessThan(0.6)
        expect(world.face?.normal.y).toBeLessThan(0.1)
      } else {
        expect(z).toBeLessThan(-5)
        expect(peak).toBeCloseTo(lane === 1 ? 0.39 : 1.21, 1)
        if (lane === 2) expect(air).toBe(0)
      }
      expect(world.grounded).toBe(true)
    }
})
it.each([0, 0.35, 0.4, 0.45])('자동 턱 허용 %fm 양방향 비교', (height) => {
  world.setStep(height)
  for (const side of [-1, 1]) {
    world.spawn(1, side)
    for (let i = 0; i < 190; i++) world.advance(dt, { x: 0, y: 0, z: -side })
    expect(side * world.foot.z < 0).toBe(height >= 0.4)
  }
})
it('발밑의 평지를 저장하고 낙하 후 입력과 보간을 초기화한다', () => {
  world.advance(8 * dt, direction(new Set(['D']), 0))
  const safe = world.foot.clone()
  world.drop()
  for (let i = 0; i < 100 && !world.recoveries; i++) world.advance(dt, idle)
  expect(world.recoveries).toBe(1)
  expect(world.foot.distanceTo(safe)).toBeLessThan(0.01)
  expect(world.display().distanceTo(safe)).toBeLessThan(0.01)
  expect(world.grounded).toBe(true)
})
it('실제로 가장자리에서 걸어 나가도 안전 지점으로 돌아간다', () => {
  for (let i = 0; i < 200 && !world.recoveries; i++) world.advance(dt, { x: 0, y: 0, z: 1 })
  expect(world.recoveries).toBe(1)
  expect(world.foot.z).toBeGreaterThan(9.8)
  expect(world.foot.z).toBeLessThan(10)
})
it('점프는 한 번 소비하고 대각선 이동과 시간 상한을 지킨다', () => {
  world.jump()
  world.advance(1, direction(new Set(['W', 'D']), 90))
  expect(world.steps).toBe(8)
  expect(world.dropped).toBeCloseTo(52 * dt)
  expect(world.grounded).toBe(false)
  const delta = world.foot.clone().sub(new Vector3(2.5, 0, 6))
  expect(delta.x).toBeLessThan(0)
  expect(Math.hypot(delta.x, delta.z)).toBeCloseTo(4 * 8 * dt, 3)
  for (let i = 0; i < 65; i++) {
    if (!world.grounded) world.jump()
    world.advance(dt, idle)
  }
  expect(world.grounded).toBe(true)
})
it('본인과 출발선 센서를 무시하고 벽 옆 10cm 여유를 두 검사로 구분한다', () => {
  for (const ball of [true, false]) {
    expect(world.sight({ x: world.foot.x, y: 1.24, z: 6 }, { x: 0, y: 0, z: 1 }, 4, ball)).toBeNull()
  }
  const point = { x: -5.4, y: 1.24, z: 1 }
  const aim = { x: 0, y: 0, z: -1 }
  expect(world.sight(point, aim, 4, false)).toBeNull()
  expect(world.sight(point, aim, 4, true)?.index).toBe(1)
})
it('양쪽 360°와 급접근·후퇴에서 카메라 구가 벽을 뚫지 않는다', () => {
  const wall = new Box3(new Vector3(-9.5, 0, -0.2), new Vector3(-5.5, 3.2, 0.2))
  let last = 4.5,
    min = Infinity
  for (const side of [1, -1]) {
    for (let yaw = 0; yaw < 360; yaw++) {
      const cam = constrainCamera(
        world,
        { x: -7.5, y: 0.012, z: 0.58 * side },
        yaw,
        19,
        4.5,
        true,
        last,
        dt,
      )
      min = Math.min(min, wall.distanceToPoint(cam.position))
      expect(cam.position.z * side).toBeGreaterThan(0.2)
      last = cam.distance
    }
    for (let i = 0; i < 10; i++) {
      const near = constrainCamera(
        world,
        { x: -7.5, y: 0, z: 0.58 * side },
        side === 1 ? 180 : 0,
        0,
        4.5,
        true,
        4.5,
        dt,
      )
      expect(near.distance).toBeCloseTo(0.125, 2)
      last = near.distance
      for (let n = 0; n < 60; n++) {
        const far = constrainCamera(
          world,
          { x: -7.5, y: 0, z: 6 * side },
          side === 1 ? 180 : 0,
          0,
          4.5,
          true,
          last,
          dt,
        )
        expect(far.distance).toBeGreaterThan(last)
        if (!n) expect(far.distance).toBeLessThan(1)
        last = far.distance
      }
      expect(last).toBeCloseTo(4.5, 2)
    }
  }
  expect(min).toBeGreaterThanOrEqual(cameraRadius)
})

it('멈춘 동안에는 벽을 표시하고 물러난 뒤에는 해제한다', () => {
  world.spawn(0, 1)
  for (let n = 0; n < 110; n++) world.advance(dt, { x: 0, y: 0, z: -1 })
  for (let n = 0; n < 30; n++) world.advance(dt, idle)
  expect(world.face?.index).toBe(1)
  world.advance(dt, { x: 0, y: 0, z: 1 })
  expect(world.face?.index).toBe(0)
})
