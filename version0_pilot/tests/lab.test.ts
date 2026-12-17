import { WebGLRenderer } from 'three'
import { expect, it, vi } from 'vitest'
import { Lab, defaults } from '../src/engine/Lab'
import { FrameLoop } from '../src/engine/FrameLoop'

// 브라우저나 GPU를 띄우지 않고 수명과 카운터만 검증한다. 실제 Three.js 장면은 그대로 생성한다.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    domElement = Object.assign(new EventTarget(), { remove: vi.fn(), setAttribute: vi.fn() })
    setPixelRatio() {}
    setSize() {}
    render() {}
    dispose() {}
  },
}))

it('두 모드의 전환 검사, 드래그 제외, 탭 복귀와 앱 종료를 재현한다', () => {
  let canvas: HTMLCanvasElement
  const host = {
    clientWidth: 800,
    clientHeight: 500,
    append(el: HTMLCanvasElement) {
      canvas = el
    },
    querySelectorAll() {
      return [canvas]
    },
  } as unknown as HTMLElement
  const doc = Object.assign(new EventTarget(), { hidden: false })
  let callback: FrameRequestCallback
  vi.stubGlobal('document', doc)
  vi.stubGlobal('MouseEvent', Event)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callback = fn
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  let stats = defaults
  const lab = new Lab(
    host,
    (s) => {
      stats = s
    },
    new WebGLRenderer(),
  )
  try {
    for (const empty of [false, true]) {
      lab.select('A', empty)
      lab.test()
      for (let i = 1; i <= 10; i++) callback!((i + (empty ? 10 : 0)) * 300)
      expect(stats.result).toBe('pass')
      expect(stats.checks).toBe(10)
      expect(stats.id).toBe('A')
    }
    expect(stats.switches).toBe(20)
    expect(stats.clicks).toBe(0)
    const input = (name: string, x: number) =>
      canvas.dispatchEvent(Object.assign(new Event(name), { clientX: x, buttons: 1 }))
    input('pointerdown', 0)
    input('pointermove', 50)
    input('click', 50)
    input('pointerdown', 0)
    input('click', 0)
    callback!(6400)
    expect([stats.handled, stats.clicks]).toEqual([1, 1])
    doc.hidden = true
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(stats.loops).toBe(0)
    doc.hidden = false
    doc.dispatchEvent(new Event('visibilitychange'))
    callback!(14000)
    expect(stats.loops).toBe(1)
    expect(stats.resumeDelta).toBe(0)
    lab.reset()
    expect(stats.switches).toBe(0)
    expect(stats.empty).toBe(false)
  } finally {
    lab.dispose()
    vi.unstubAllGlobals()
  }
  expect(FrameLoop.count).toBe(0)
})
