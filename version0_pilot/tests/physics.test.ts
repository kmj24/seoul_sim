import { beforeAll, afterEach, expect, it } from 'vitest'
import { dt, initPhysics, JumpWorld, prediction } from '../src/experiments/03-physics/physics'

beforeAll(async () => {
  await Promise.all([initPhysics(), initPhysics()])
})
let world: JumpWorld
afterEach(() => world.dispose())

function fly(hz = 60) {
  world.requestJump()
  for (let n = 0; n < 6 * hz && world.locked; n++) world.advance(1 / hz)
  expect(world.grounded).toBe(true)
  expect(world.height).toBeCloseTo(0, 4)
  expect(world.velocity).toBe(0)
  return world.snapshot().records.get(world.config.gravity)!
}

it('접지에서만 이륙하고 잔여 시간과 공중 중복 입력을 구별한다', () => {
  world = new JumpWorld()
  expect(world.grounded).toBe(true)
  world.requestJump()
  world.advance(dt / 2)
  expect(world.jumps).toBe(0)
  world.requestJump()
  world.advance(dt / 2)
  expect(world.grounded).toBe(false)
  expect(world.velocity).toBeGreaterThan(0)
  for (let n = 0; n < 59; n++) {
    world.requestJump()
    world.advance(dt)
  }
  expect(world.velocity).toBeLessThan(0)
  world.requestJump()
  world.advance(8 * dt)
  expect(world.grounded).toBe(true)
  expect(world.jumps).toBe(1)
  fly()
  expect(world.jumps).toBe(2)
})
it('중력을 절반으로 낮춘 두 기록을 비교하고 초속을 바꾸면 지운다', () => {
  world = new JumpWorld()
  const a = fly()
  world.configure({ gravity: 4.9, speed: 5 })
  const b = fly()
  expect(a.peak).toBeCloseTo(1.265, 3)
  expect(a.seconds).toBe(61 * dt)
  expect(b.peak).toBeCloseTo(2.541, 3)
  expect(b.seconds).toBe(123 * dt)
  expect(world.snapshot().records.size).toBe(2)
  world.configure({ gravity: 4.9, speed: 7 })
  expect(world.snapshot().records.size).toBe(0)
})
it.each([30, 60, 120])('%iHz에서도 물리 시간과 정점이 같다', (hz) => {
  world = new JumpWorld()
  const trial = fly(hz)
  expect(trial.peak).toBeCloseTo(1.265, 3)
  expect(trial.seconds).toBe(61 * dt)
})
it.each([
  [3, 8],
  [20, 2],
  [3, 2],
  [20, 8],
])('범위 끝 g=%i v=%i에서 접지와 이론 오차 확인', (gravity, speed) => {
  world = new JumpWorld()
  world.configure({ gravity, speed })
  const actual = fly(),
    theory = prediction(world.config)
  expect(Math.abs(theory.peak - actual.peak)).toBeLessThan(0.02)
  expect(Math.abs(theory.seconds - actual.seconds)).toBeLessThanOrEqual(dt)
})
it('표시 위치만 보간하고 정지 시 입력과 남은 시간을 지운다', () => {
  world = new JumpWorld()
  world.requestJump()
  world.advance(dt * 0.5)
  world.suspend()
  world.advance(1)
  expect(world.jumps).toBe(0)
  expect(world.steps).toBe(8)
  expect(world.dropped).toBeCloseTo(52 * dt)
  world.requestJump()
  world.advance(dt * 1.5)
  expect(world.displayHeight).toBeCloseTo(world.height / 2)
  world.configure({ gravity: 3, speed: 8 })
  expect(world.config.gravity).toBe(9.8)
  world.suspend()
  expect(world.displayHeight).toBe(world.height)
})
