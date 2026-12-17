import type { WebGLRenderer } from 'three'
import { FrameLoop } from '../src/engine/FrameLoop'
import { config, startMotion, type Status } from '../src/experiments/06-animation/motionStage'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import nuri from '../public/models/nuri-motion.glb?url&inline'
import moa from '../public/models/moa.glb?url&inline'
import { initPhysics } from '../src/experiments/03-physics/physics'
import { Runner, standard, autoMap, type Trial } from '../src/experiments/06-animation/motion'
import { decodeCharacter, discard } from '../src/experiments/06-animation/character'
import { slotKeys } from '../src/experiments/06-animation/profile'
const load = (url = nuri) =>
  decodeCharacter(
    Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)).buffer,
    'test.glb',
  )
beforeAll(initPhysics)
it('새 GLB는 다섯 제자리 동작을 포함한다', async () => {
  const file = await load()
  expect(file.info.joints).toHaveLength(18)
  expect(autoMap(file)).toEqual({ idle: 0, walk: 1, run: 2, jump: 3, land: 4 })
  for (const clip of file.animations) {
    const moves = clip.tracks.filter((t) => t.name.endsWith('.position'))
    expect(moves).toHaveLength(1)
    expect(moves[0].name).toBe('Hips.position')
    expect(moves[0].values.every((v, i) => i % 3 === 1 || v === 0)).toBe(true)
  }
  discard(file.model)
})
function measure(r: Runner, kind: Trial, rate = 1, fade = 0.2) {
  r.reset()
  for (let i = 0; i < 650; i++) {
    const sample = r.trial(kind, { rate, fade })
    if (sample) return sample
  }
  throw Error('표본 시간 초과')
}
for (const kind of ['walk', 'run'] as const)
  it(kind + ' 10m에서 보폭 동기화는 물리 경로를 유지하고 미끄러짐을 줄인다', async () => {
    const file = await load(),
      r = new Runner(file, true)
    const normal = measure(r, kind),
      slow = measure(r, kind, 0.5),
      cut = measure(r, kind, 1, 0)
    expect(normal.steps).toBe(kind === 'walk' ? 375 : 150)
    expect(cut.slip!).toBeLessThan(1)
    expect(normal.distance).toBeCloseTo(10, 3)
    expect(normal.steps).toBe(slow.steps)
    expect(normal.distance).toBe(cut.distance)
    expect(r.animation.state).toBe(kind)
    expect(normal.contacts).toBeGreaterThan(25)
    expect(normal.slip!).toBeLessThan(slow.slip! * 0.3)
    r.dispose()
    discard(file.model)
  })
it('점프는 물리 위치에 따라 상승·하강 후 한 번 착지하고 대기로 복귀한다', async () => {
  const file = await load(),
    r = new Runner(file, true)
  const states: string[] = []
  for (let i = 0; i < 100; i++) {
    r.step('idle', i === 0 || i === 12, standard)
    if (states.at(-1) !== r.animation.state) states.push(r.animation.state)
  }
  expect(states).toEqual(['jump', 'land', 'idle'])
  const sample = measure(r, 'jump')
  expect(sample.touch).toBe(54)
  expect(sample.peak).toBeCloseTo(1, 1)
  expect(sample.touch).toBeGreaterThan(50)
  expect(sample.touch).toBeLessThan(60)
  expect(measure(r, 'jump', 0.5, 0)).toMatchObject({ touch: sample.touch, peak: sample.peak })
  r.dispose()
  discard(file.model)
})
it('도중에 전환을 바꿔도 합이 1이고 0.2초 후 한 동작만 남는다', async () => {
  const file = await load(),
    r = new Runner(file, true)
  for (let i = 0; i < 6; i++) r.step('walk', false, standard)
  expect(r.animation.weights.walk).toBeCloseTo(0.5)
  for (let i = 0; i < 12; i++) {
    r.step('run', false, standard)
    expect(slotKeys.reduce((n, k) => n + r.animation.weights[k], 0)).toBeCloseTo(1)
  }
  expect(r.animation.weights.run).toBeCloseTo(1)
  r.step('idle', false, { ...standard, fade: 0 })
  expect(r.animation.weights.idle).toBe(1)
  r.dispose()
  discard(file.model)
})
it('벽을 누르고 있어도 실제 속도가 0이면 대기한다. 반대 방향으로 다시 출발할 수 있다', async () => {
  const file = await load(),
    r = new Runner(file, true)
  for (let i = 0; i < 460; i++) r.step('run', false, standard)
  expect(r.animation.state).toBe('idle')
  expect(r.point.z).toBeCloseTo(-23.628, 2)
  r.step('walk', false, standard, true)
  expect(r.animation.state).toBe('walk')
  expect(r.facing).toBe(-1)
  r.dispose()
  discard(file.model)
})
it('외부 GLB에서 같은 클립을 공유해도 시계가 분리되며 누락 동작은 기준 자세로 돌아간다', async () => {
  const file = await load(moa),
    r = new Runner(file, false, undefined, { idle: 1, walk: 1 })
  expect(r.animation.clip).toBe('LookAround')
  r.step('walk', false, standard)
  expect(r.animation.clip).toBe('LookAround')
  r.step('run', false, standard)
  expect(r.animation.clip).toBe('기준 자세')
  expect(r.slip).toBeNull()
  r.dispose()
  discard(file.model)
})
afterEach(() => vi.unstubAllGlobals())
it('재진입과 일시 정지, 60/120Hz에서 한 번씩만 시뮬레이션한다', async () => {
  const events = new EventTarget()
  vi.stubGlobal('window', events)
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  let tick: FrameRequestCallback = () => {}
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    tick = cb
    return 7
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const canvas = Object.assign(new EventTarget(), {
    remove: vi.fn(),
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
  })
  const renderer = {
    domElement: canvas,
    shadowMap: { enabled: false },
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    render: vi.fn(),
  } as unknown as WebGLRenderer
  const host = { clientWidth: 600, clientHeight: 420, append: vi.fn() } as unknown as HTMLElement
  for (const hz of [60, 120]) {
    const file = await load()
    let data: Status | undefined
    const stage = startMotion(
      renderer,
      host,
      { file, nuri: true },
      config,
      (s) => (data = s),
      vi.fn(),
    )
    try {
      expect(FrameLoop.count).toBe(1)
      stage.choose('run')
      for (let i = 0; i <= hz; i++) tick((i * 1000) / hz)
      stage.pause()
      expect(FrameLoop.count).toBe(0)
      expect(data?.steps).toBe(60)
      expect(data?.distance).toBeCloseTo(4, 3)
      expect(data?.phase).toBeCloseTo((4 / 1.9) % 1, 3)
      stage.frame()
      expect(data?.steps).toBe(61)
      stage.reset()
      expect(FrameLoop.count).toBe(1)
      stage.block(true)
      expect(FrameLoop.count).toBe(0)
      stage.block(false)
      expect(FrameLoop.count).toBe(1)
    } finally {
      stage.dispose()
    }
    expect(FrameLoop.count).toBe(0)
    expect(renderer.shadowMap.enabled).toBe(false)
  }
  expect(canvas.remove).toHaveBeenCalledTimes(2)
})
