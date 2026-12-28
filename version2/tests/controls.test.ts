import { beforeAll, expect, it } from 'vitest'
import { WalkControls } from '../src/systems/movement/controls'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { skin, Walker } from '../src/systems/Walker'

beforeAll(initPhysics)

it.each([30, 60, 120])('%iHz에서 10초 걷기 16m, 달리기 40m와 대각선 속도를 유지한다', (hz) => {
  const controls = new WalkControls()
  controls.key('KeyW', true)
  controls.press(1, 'D')
  const world = new Walker([{ plane: true, y: 0 }], () => true, { x: 0, y: skin, z: 0 })
  try {
    for (const run of [false, true]) {
      const start = world.foot.clone()
      controls.key('ShiftLeft', run)
      for (let i = 0; i < hz * 10; i++) world.advance(1 / hz, controls.vector(0))
      expect(world.foot.distanceTo(start)).toBeCloseTo(run ? 40 : 16, 2)
    }
  } finally {
    world.dispose()
  }
})

it('양쪽 Shift와 터치, 탭 이탈, 실험실의 기존 4m/s 입력을 구분한다', () => {
  const c = new WalkControls()
  c.press(1, 'W')
  c.key('ShiftLeft', true)
  c.key('ShiftRight', true)
  c.key('ShiftLeft', false)
  expect(c.vector(0).length()).toBe(1)
  c.key('ShiftRight', false)
  expect(c.vector(0).length()).toBeCloseTo(0.4)
  expect(c.vector(0, false).length()).toBe(1)
  c.runToggle = true
  expect(c.vector(0).length()).toBe(1)
  c.runToggle = false
  c.key('ShiftRight', true)
  c.clear()
  expect(c.vector(0).length()).toBe(0)
  expect(c.running).toBe(false)
})

it('한 프레임 안의 이륙과 착지를 물리 스텝마다 전달한다', () => {
  const w = new Walker([{ plane: true, y: 0 }], () => true, { x: 0, y: skin, z: 0 })
  try {
    const samples: boolean[] = []
    w.onStep = (_, grounded) => samples.push(grounded)
    w.jump()
    for (let i = 0; i < 8; i++) w.advance(dt * 8, { x: 0, y: 0, z: 0 })
    expect(samples).toHaveLength(64)
    expect(samples.indexOf(true)).toBe(53)
    expect(samples.slice(53).every(Boolean)).toBe(true)
  } finally {
    w.dispose()
  }
})
