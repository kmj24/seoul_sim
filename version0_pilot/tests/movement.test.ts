import { expect, it, vi } from 'vitest'
import {
  advance,
  initialMotion,
  step,
  compare,
  displayPosition,
  type Key,
} from '../src/experiments/02-character/movement'
import { startField, emptyReading } from '../src/experiments/02-character/field'
import { FrameLoop } from '../src/engine/FrameLoop'
import type { WebGLRenderer } from 'three'

it.each([1, 4, 10])(
  '초속 %i m에서 직진·대각선 10초 입력의 30·60·120Hz 거리 오차가 2% 이내다',
  (speed) => {
    for (const yaw of [0, 37, 90, 270]) {
      const rows = compare(speed, yaw)
      expect(rows.map((v) => v.hz)).toEqual([30, 60, 120])
      for (const row of rows) {
        expect(row.straight).toBeCloseTo(speed * 10)
        expect(row.diagonal).toBeCloseTo(speed * 10)
        expect(row.steps).toBe(600)
        expect(row.error).toBeLessThanOrEqual(2)
      }
    }
  },
)
it('W는 카메라 수평 전방으로 이동하고 반대 방향 키는 상쇄된다', () => {
  const m = initialMotion()
  advance(m, step, new Set(['W']), 6, 90)
  expect(m.x).toBeCloseTo(-0.1)
  expect(m.z).toBeCloseTo(0)
  advance(m, step, new Set(['W', 'S', 'A', 'D']), 6, 0)
  expect(m.distance).toBeCloseTo(0.1)
  advance(m, step, new Set(['D']), 6, 0)
  expect(m.distance).toBeCloseTo(0.2)
  expect(m.x).toBeCloseTo(0)
})
it('보간은 확정 위치를 변경하지 않고 긴 프레임은 8회로 제한한다', () => {
  const m = initialMotion()
  const keys = new Set<Key>(['W'])
  advance(m, 1.5 * step, keys, 6, 0)
  expect(displayPosition(m).z).toBeCloseTo(-0.05)
  expect(m.z).toBeCloseTo(-0.1)
  advance(m, 1, keys, 6, 0)
  expect(m.steps).toBe(9)
  expect(m.dropped).toBeCloseTo(52 / 60)
  expect(m.distance).toBeCloseTo(0.9)
})
it('탭 복귀·버튼 해제·창 포커스 상실·장면 해제 시 이전 입력을 남기지 않는다', () => {
  let tick: FrameRequestCallback
  const win = new EventTarget(),
    doc = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    tick = cb
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const renderer = {
    domElement: Object.assign(new EventTarget(), {
      remove: vi.fn(),
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
    }),
    render: vi.fn(),
  } as unknown as WebGLRenderer
  let reading = emptyReading()
  const field = startField(renderer, { append() {} } as unknown as HTMLElement, (r) => (reading = r))
  const key = (type: string) => win.dispatchEvent(Object.assign(new Event(type), { code: 'KeyW' }))
  try {
    tick!(0)
    field.jump()
    win.dispatchEvent(new Event('blur'))
    key('keydown')
    tick!(100)
    key('keyup')
    expect(reading.distance).toBeCloseTo(0.4)
    expect(reading.jumps).toBe(0)
    field.press(1, 'D')
    field.press(1)
    expect(reading.keys).toEqual([])
    key('keydown')
    win.dispatchEvent(new Event('blur'))
    expect(reading.keys).toEqual([])
    key('keydown')
    doc.hidden = true
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(FrameLoop.count).toBe(0)
    doc.hidden = false
    doc.dispatchEvent(new Event('visibilitychange'))
    tick!(5000)
    expect(reading.distance).toBeCloseTo(0.4)
    expect(reading.dropped).toBe(0)
    // 30Hz로 표시할 때도 60Hz 입력 두 번의 시간이 모두 반영된다.
    field.configure({ yaw: 90, limit: 30 })
    tick!(5016.67)
    tick!(5033.33)
    tick!(5050)
    key('keyup')
    expect(reading.yaw).toBeCloseTo(90 * (1 - Math.exp(-12 * 0.05)), 4)
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space' }))
    tick!(5100)
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space', repeat: true }))
    key('keyup')
    expect(reading.jumps).toBe(1)
    field.reset()
    expect(reading.yaw).toBe(0)
    expect(reading.jumps).toBe(0)
    expect(reading.keys).toEqual([])
  } finally {
    field.dispose()
    vi.unstubAllGlobals()
  }
  key('keydown')
  expect(reading.keys).toEqual([])
  expect(FrameLoop.count).toBe(0)
})
