import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  loudest,
  readSettings,
  soundKey,
  steps,
  stepSeconds,
  synthStep,
  synthWater,
  WalkSound,
  waterLevel,
  waterSeconds,
} from '../src/game/sound'
import { contacts, touches } from '../src/systems/animation/motion'
import { bank, shore, spawn } from '../src/world/site'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function memory(value?: string) {
  const data = new Map(value === undefined ? [] : [[soundKey, value]])
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, v: string) => void data.set(key, v)),
  }
}
function mockContext() {
  const sources: ReturnType<typeof source>[] = []
  const gains: ReturnType<typeof gain>[] = []
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() })
  const link = () => ({ connect: vi.fn((to: unknown) => to), disconnect: vi.fn() })
  const source = () => ({
    ...link(),
    start: vi.fn(),
    stop: vi.fn(),
    loop: false,
    playbackRate: param(),
    onended: null as (() => void) | null,
  })
  const gain = () => ({ ...link(), gain: param() })
  const ctx = {
    currentTime: 0,
    state: 'suspended',
    destination: {},
    resume: vi.fn(async () => void (ctx.state = 'running')),
    suspend: vi.fn(async () => void (ctx.state = 'suspended')),
    close: vi.fn(async () => void (ctx.state = 'closed')),
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => sources[sources.push(source()) - 1],
    createGain: () => gains[gains.push(gain()) - 1],
  }
  const create = vi.fn(() => ctx as unknown as AudioContext)
  const master = () => gains[0].gain.setTargetAtTime.mock.lastCall![0]
  return { ctx, create, sources, gains, master }
}

it('물소리는 호안선에 가까울수록 커지고 산책로 어디서나 연속해서 변한다', () => {
  expect(waterLevel({ x: bank[2][0], z: bank[2][1] })).toBeCloseTo(1)
  let last = Infinity
  for (let z = shore(0) + 1; z < 49; z += 0.5) {
    const level = waterLevel({ x: 0, z })
    expect(level).toBeLessThan(last)
    if (last < Infinity) expect(last - level).toBeLessThan(0.04)
    last = level
  }
  expect(waterLevel(spawn)).toBeGreaterThan(0.4)
  expect(last).toBeLessThan(0.05)
})

it('물소리 반복 지점에 이음매가 없고 최대 음량에서도 합이 1을 넘지 않는다', () => {
  const rate = 24000
  const water = new Float32Array(waterSeconds * rate)
  const step = new Float32Array(Math.ceil(stepSeconds * rate))
  synthWater(water, rate)
  synthStep(step, rate)
  const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  let jump = 0
  for (let i = 1; i < water.length; i++) jump = Math.max(jump, Math.abs(water[i] - water[i - 1]))
  expect(Math.abs(water[0] - water[water.length - 1])).toBeLessThanOrEqual(jump)
  const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)
  const edge = rate / 10
  expect(rms(water.subarray(0, edge)) / rms(water.subarray(-edge))).toBeGreaterThan(0.6)
  expect(peak(water)).toBeGreaterThan(0.05)
  expect(Math.abs(step[0]) + Math.abs(step[step.length - 1])).toBeLessThan(0.001)
  // 한 바퀴 길의 평균 물소리(0.75배)보다 발소리가 크고 걷기, 달리기, 착지 순서로 커진다.
  expect(steps.walk * rms(step)).toBeGreaterThan(0.75 * rms(water))
  expect(steps.run).toBeGreaterThan(steps.walk)
  expect(steps.land).toBeGreaterThan(steps.run)
  expect(loudest * (peak(water) + steps.land * peak(step))).toBeLessThan(1)
})

it('한 주기에 두 번, 측정한 접지 위상에서만 발소리를 낸다', () => {
  for (const contact of Object.values(contacts)) {
    const hits: number[] = []
    let phase = 0
    for (let i = 0; i < 1000; i++) {
      if (touches(phase, 0.003, contact)) hits.push(phase)
      phase = (phase + 0.003) % 1
    }
    expect(hits).toHaveLength(6)
    for (const at of hits) {
      const after = (((at + 0.003 - contact) % 0.5) + 0.5) % 0.5
      expect(after).toBeLessThan(0.0031)
    }
    expect(touches(contact + 0.1, 0, contact)).toBe(false)
  }
})

it('입력 전에는 만들지 않고 걷는 동안만 재생하며 종료하면 음원이 남지 않는다', () => {
  const { ctx, create, sources, master } = mockContext()
  const sound = new WalkSound(create, memory())
  sound.play(true)
  sound.step('walk')
  expect(create).not.toHaveBeenCalled()
  sound.unlock()
  sound.unlock()
  expect(create).toHaveBeenCalledOnce()
  expect(sound.sourceCount).toBe(1)
  expect(ctx.state).toBe('running')
  expect(master()).toBeCloseTo(loudest * 0.7 ** 2)

  ctx.currentTime = 1
  sound.step('walk')
  sound.step('run')
  expect(sound.sourceCount).toBe(2)
  sources[1].onended!()
  expect(sound.sourceCount).toBe(1)

  // 짧게 멈췄다 돌아오면 정지 예약을 취소한다.
  sound.play(false)
  expect(master()).toBe(0)
  vi.advanceTimersByTime(100)
  sound.play(true)
  vi.advanceTimersByTime(1000)
  expect(ctx.suspend).not.toHaveBeenCalled()
  sound.play(false)
  vi.advanceTimersByTime(200)
  expect(ctx.suspend).toHaveBeenCalledOnce()
  ctx.currentTime = 2
  sound.step('walk')
  expect(sound.sourceCount).toBe(1)

  sound.play(true)
  sound.step('land')
  sound.dispose()
  sound.dispose()
  sound.unlock()
  expect(sound.sourceCount).toBe(0)
  expect(sources[0].stop).toHaveBeenCalledOnce()
  expect(ctx.close).toHaveBeenCalledOnce()
  expect(create).toHaveBeenCalledOnce()
})

it('음소거와 음량을 저장하고 멈춘 화면에서는 확인음만 들려준다', () => {
  const store = memory()
  const { ctx, create } = mockContext()
  const sound = new WalkSound(create, store)
  sound.unlock()
  sound.toggle()
  expect(create).not.toHaveBeenCalled()
  expect(readSettings(store)).toEqual({ volume: 0.7, muted: true })
  sound.set({ volume: 0.8, muted: false })
  expect(sound.sourceCount).toBe(2)
  vi.advanceTimersByTime(700)
  expect(ctx.state).toBe('suspended')
  expect(new WalkSound(create, store).snapshot()).toEqual({ volume: 0.8, muted: false, failed: false })
  // 음량 0에서 켜면 들리는 크기로 돌아온다.
  sound.set({ volume: 0 })
  expect(sound.silent).toBe(true)
  sound.toggle()
  expect(readSettings(store)).toEqual({ volume: 0.7, muted: false })
  sound.dispose()
  for (const bad of ['{', 'null', '{"volume":2,"muted":false}', '{"volume":0.3}'])
    expect(readSettings(memory(bad))).toEqual({ volume: 0.7, muted: false })
})

it('오디오와 저장소가 막혀도 산책은 계속되고 설정을 바꾸면 다시 시도한다', () => {
  const { create } = mockContext()
  create.mockImplementationOnce(() => {
    throw Error('Denied')
  })
  const denied = () => {
    throw Error('Denied')
  }
  const sound = new WalkSound(create, { getItem: denied, setItem: denied })
  sound.play(true)
  sound.unlock()
  sound.unlock()
  sound.step('run')
  expect(create).toHaveBeenCalledOnce()
  expect(sound.snapshot().failed).toBe(true)
  sound.set({ volume: 0.7 })
  expect(sound.snapshot()).toEqual({ volume: 0.7, muted: false, failed: false, unsaved: true })
  expect(sound.sourceCount).toBe(1)
  sound.dispose()
})

it('음량 저장 실패를 표시하고 설정을 바꾸지 않고도 다시 저장한다', () => {
  const store = memory()
  const sound = new WalkSound(undefined, store)
  store.setItem.mockImplementationOnce(() => { throw Error('Denied') })
  sound.set({ volume: 0, muted: true })
  expect(sound.snapshot().unsaved).toBe(true)
  expect(store.getItem(soundKey)).toBeNull()
  sound.set({})
  expect(sound.snapshot().unsaved).toBe(false)
  expect(readSettings(store)).toEqual({ volume: 0, muted: true })
  sound.dispose()
})
