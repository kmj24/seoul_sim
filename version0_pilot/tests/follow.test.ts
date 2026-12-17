import { expect, it, vi, afterEach } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import {
  angleDelta,
  follow,
  initialRig,
  orbitDefaults,
  placeCamera,
  compareTracking,
} from '../src/experiments/02-character/follow'
import { advance, initialMotion, requestJump, step } from '../src/experiments/02-character/movement'
import { bindOrbitInput } from '../src/experiments/02-character/orbitInput'
afterEach(() => vi.unstubAllGlobals())
const origin = { x: 0, y: 0, z: 0 }

it('360도 경계를 가로질러 양방향 모두 최단 경로로 회전한다', () => {
  expect(angleDelta(359, 1)).toBe(2)
  expect(angleDelta(1, 359)).toBe(-2)
  const rig = { ...initialRig(), yaw: 359 }
  follow(rig, origin, { ...orbitDefaults, yaw: 1 }, 1 / 60)
  expect(rig.yaw).toBeGreaterThan(359)
})
it('시간 감쇠는 도착 시각을 한 표시 프레임 이내로 재현한다', () => {
  for (const rate of [4, 12, 24]) {
    const analytic = (Math.log(90) / rate) * 1000
    const rows = compareTracking(rate)
    for (const row of rows) {
      expect(row.timed).toBeGreaterThanOrEqual(analytic - 0.5)
      expect(row.timed).toBeLessThanOrEqual(analytic + 1000 / row.hz + 0.5)
    }
    expect(rows[1].timed).toBe(rows[1].fixed)
    expect(Math.abs(rows[0].fixed - 4 * rows[2].fixed)).toBeLessThan(3)
  }
  expect(compareTracking(12)).toEqual([
    { hz: 30, timed: 400, fixed: 767 },
    { hz: 60, timed: 383, fixed: 383 },
    { hz: 120, timed: 375, fixed: 192 },
  ])
})
it('같은 경과 시간이면 추적 위치·회전·거리의 감쇠가 같다', () => {
  const a = initialRig(),
    b = initialRig()
  const target = { ...orbitDefaults, yaw: 88, pitch: 43, radius: 7 }
  const pos = { x: 0.15, y: 0.1, z: 0.1 }
  follow(a, pos, target, 0.25)
  for (let i = 0; i < 30; i++) follow(b, pos, target, 1 / 120)
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'radius'] as const) expect(a[k]).toBeCloseTo(b[k], 8)
})
it('방위 90도에서 어깨가 -Z에 있고 카메라는 -X를 본다. 화각만 바꾸면 위치와 방향은 동일하다', () => {
  const camera = new PerspectiveCamera(52, 1.6, 0.1, 90)
  const rig = { ...initialRig(), yaw: 90 }
  placeCamera(camera, rig, 52)
  const start = camera.position.clone(),
    rotation = camera.quaternion.clone()
  expect(start.distanceTo(new Vector3(0, 1.24, -0.46))).toBeCloseTo(4.5)
  expect(camera.getWorldDirection(new Vector3()).x).toBeLessThan(-0.9)
  placeCamera(camera, rig, 35)
  expect(camera.position).toEqual(start)
  expect(camera.quaternion.toArray()).toEqual(rotation.toArray())
  expect(camera.fov).toBe(35)
})
it('좁은 화면에서 가까이 줌해도 화각 변경은 위치에 영향을 주지 않는다', () => {
  const camera = new PerspectiveCamera(35, 0.8, 0.1, 90)
  const rig = { ...initialRig(), radius: 1 }
  placeCamera(camera, rig, 35)
  const pos = camera.position.clone()
  placeCamera(camera, rig, 90)
  expect(camera.position).toEqual(pos)
})
it('근접 줌과 빠른 이동 중 피벗 지연 거리를 제한한다', () => {
  const rig = { ...initialRig(), radius: 1 }
  follow(rig, { ...origin, x: 10 }, { ...orbitDefaults, radius: 1 }, 1 / 60)
  expect(10 - rig.x).toBeCloseTo(0.13)
})
it('점프 예약은 0스텝 동안 유지되고 8스텝에서 1회 소비되며 공중 입력은 버린다', () => {
  const motion = initialMotion()
  const run = (dt: number) => advance(motion, dt, new Set(), 4, 0)
  requestJump(motion)
  run(step / 2)
  expect(motion.jumps).toBe(0)
  run(step * 7.5)
  expect(motion.jumps).toBe(1)
  expect(motion.jumpPending).toBe(false)
  expect(motion.vy).toBeCloseTo(5 - 12 * step * 8)
  requestJump(motion)
  for (let i = 0; i < 60; i++) run(step)
  expect(motion.y).toBe(0)
  expect(motion.jumps).toBe(1)
  requestJump(motion)
  run(step)
  expect(motion.jumps).toBe(2)
})
function fixture() {
  const canvas = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
    releasePointerCapture: vi.fn(),
    focus: vi.fn(),
    requestPointerLock: vi.fn(),
  })
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as EventTarget | null,
    exitPointerLock: vi.fn(),
  })
  vi.stubGlobal('document', doc)
  const handlers = { rotate: vi.fn(), zoom: vi.fn(), change: vi.fn() }
  const control = bindOrbitInput(canvas as unknown as HTMLCanvasElement, handlers)
  return { canvas, doc, handlers, control }
}
it('포인터 고정이 거부되면 드래그와 휠이 작동하고 해제 이후 이벤트를 받지 않는다', async () => {
  const { canvas, handlers, control } = fixture()
  canvas.requestPointerLock.mockRejectedValue(new Error('denied'))
  control.toggle()
  await Promise.resolve()
  expect(handlers.change).toHaveBeenCalledWith('fallback')
  const pointer = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        pointerId: 7,
        isPrimary: true,
        button: 0,
        clientX: x,
        clientY: y,
      }),
    )
  pointer('pointerdown', 10, 20)
  pointer('pointermove', 32, 8)
  expect(handlers.rotate).toHaveBeenCalledWith(22, -12)
  pointer('pointerup', 32, 8)
  pointer('pointermove', 49, 80)
  expect(handlers.rotate).toHaveBeenCalledTimes(1)
  const wheel = () =>
    canvas.dispatchEvent(
      Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 3, deltaMode: 1 }),
    )
  expect(wheel()).toBe(false)
  expect(handlers.zoom).toHaveBeenCalledWith(48)
  control.dispose()
  expect(wheel()).toBe(true)
  expect(handlers.zoom).toHaveBeenCalledTimes(1)
})
it('고정 중 상대 이동을 읽고 Esc와 장면 이탈 시 해제한다', () => {
  const { canvas, doc, handlers, control } = fixture()
  function lock() {
    control.toggle()
    doc.pointerLockElement = canvas
    doc.dispatchEvent(new Event('pointerlockchange'))
  }
  lock()
  expect(handlers.change).toHaveBeenCalledWith('locked')
  doc.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 3, movementY: 4 }))
  expect(handlers.rotate).toHaveBeenCalledWith(3, 4)
  doc.pointerLockElement = null
  doc.dispatchEvent(new Event('pointerlockchange'))
  expect(handlers.change).toHaveBeenLastCalledWith('drag')
  lock()
  control.dispose()
  expect(doc.exitPointerLock).toHaveBeenCalledTimes(1)
})
