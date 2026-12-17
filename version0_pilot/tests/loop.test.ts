import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FrameLoop } from '../src/engine/FrameLoop'
import { makeScene } from '../src/engine/scene'

describe('앱 소유 프레임 루프', () => {
  const queue = new Map<number, FrameRequestCallback>()
  const times: number[] = []
  const loop = new FrameLoop((dt) => times.push(dt))
  let id = 0
  function advance(t: number) {
    const callbacks = [...queue.values()]
    queue.clear()
    callbacks.forEach((fn) => fn(t))
  }
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
      queue.set(++id, fn)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (key: number) => queue.delete(key))
  })
  afterEach(() => {
    loop.stop()
    times.length = 0
    queue.clear()
    vi.unstubAllGlobals()
  })
  it('반복 start도 다음 콜백을 하나만 예약한다', () => {
    for (let i = 0; i < 10; i++) {
      loop.start()
      advance(i * 16)
      expect(queue.size).toBe(1)
    }
    expect(times).toHaveLength(10)
    expect(FrameLoop.count).toBe(1)
  })
  it('재개할 때 탭이 숨겨진 시간을 건너뛰고 이후 프레임은 초 단위로 계산한다', () => {
    loop.start()
    advance(10)
    advance(26)
    loop.stop()
    advance(8000)
    loop.start()
    advance(10000)
    advance(10020)
    expect(times).toEqual([0, 0.016, 0, 0.02])
  })
  it('종료와 재마운트 사이에 예약된 콜백을 남기지 않는다', () => {
    loop.start()
    loop.stop()
    loop.stop()
    expect(FrameLoop.count).toBe(0)
    expect(queue.size).toBe(0)
    loop.start()
    advance(20)
    expect(times).toEqual([0])
  })
})
it('빈 장면을 10번 교체해도 클릭 한 번당 현재 장면만 한 번 응답한다', () => {
  const canvas = new EventTarget() as HTMLCanvasElement
  const count = vi.fn()
  let scene = makeScene('A', true, canvas, count)
  for (let i = 0; i < 10; i++) {
    scene.dispose()
    scene = makeScene(i % 2 ? 'A' : 'B', true, canvas, count)
    canvas.dispatchEvent(new Event('click'))
    expect(count).toHaveBeenCalledTimes(i + 1)
  }
  scene.dispose()
  canvas.dispatchEvent(new Event('click'))
  expect(count).toHaveBeenCalledTimes(10)
})
