import { it, expect, vi } from 'vitest'
import { FogExp2, ShaderMaterial } from 'three'
import {
  ambience,
  listener,
  sourceCount,
  synth,
  walkLength,
} from '../src/experiments/05-environment/ambience'
import { sampler, samples, measure, trials } from '../src/experiments/05-environment/benchmark'
import { makeWater } from '../src/experiments/05-environment/water'
import { daylight } from '../src/experiments/05-environment/daylight'

it('L08 수변 길의 모서리에서 방향을 바꾸고 끝에서는 물가와 7m 떨어진다', () => {
  expect(walkLength).toBe(88)
  expect(listener(-1)).toMatchObject({ x: -25, z: 62, city: 1, shore: 0 })
  expect(listener(16)).toMatchObject({ city: 0.5, shore: 0.5 })
  expect(listener(25)).toMatchObject({ x: -25, z: 87 })
  expect(listener(100)).toMatchObject({ x: 38, z: 87, shoreDistance: 7 })
  expect(listener(88).shore).toBeCloseTo(0.906)
})
it('두 볼륨 비중의 합은 1이며 호수 비중은 연속해서 증가한다', () => {
  for (let d = 1; d <= walkLength; d++) {
    const mix = listener(d)
    expect(mix.city + mix.shore).toBeCloseTo(1)
    expect(mix.shore).toBeGreaterThan(listener(d - 1).shore)
  }
})
it('두 반복 파형은 서로 다르고 양 끝은 무음이며 클리핑되지 않는다', () => {
  const waves = [true, false].map((shore) => {
    const data = new Float32Array(8000 * 8)
    synth(data, 8000, shore)
    expect(data[0]).toBeCloseTo(0)
    expect(data[data.length - 1]).toBeCloseTo(0)
    expect(data.every((v) => Math.abs(v) < 1)).toBe(true)
    expect(data.some((v) => v > 0.05)).toBe(true)
    return data
  })
  expect(waves[0][1024]).not.toEqual(waves[1][1024])
})
function mockContext() {
  const sources = Array.from({ length: 2 }, () => ({
    start: vi.fn(),
    stop: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }))
  const gains = sources.map(() => ({
    gain: { value: 0, setTargetAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  }))
  let i = 0,
    j = 0
  const ctx = {
    currentTime: 2,
    sampleRate: 8000,
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createBuffer: () => ({ getChannelData: () => new Float32Array(1000) }),
    createBufferSource: () => sources[i++],
    createGain: () => gains[j++],
  }
  const create = vi.fn(() => ctx as unknown as AudioContext)
  return { create, sources, gains, ctx }
}
it('입력 뒤 두 음원만 켜고 볼륨을 부드럽게 조절한 뒤 한 번씩 정리한다', async () => {
  const { create, sources, gains, ctx } = mockContext()
  const sound = ambience(create)
  sound.move(16)
  expect(create).not.toHaveBeenCalled()
  await sound.start()
  await sound.start()
  expect(sourceCount()).toBe(2)
  for (const g of gains) expect(g.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.25, 2, 0.065)
  sound.volume(0.8)
  sound.move(0)
  expect(gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0.8, 2, 0.065)
  expect(gains[1].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 2, 0.065)
  sound.stop()
  sound.stop()
  expect(sourceCount()).toBe(0)
  for (const src of sources) {
    expect(src.start).toHaveBeenCalledOnce()
    expect(src.stop).toHaveBeenCalledOnce()
    expect(src.disconnect).toHaveBeenCalledOnce()
  }
  for (const g of gains) expect(g.disconnect).toHaveBeenCalledOnce()
  expect(ctx.close).toHaveBeenCalledOnce()
})
it('장면을 떠난 뒤 늦게 끝나는 resume은 소리를 켜지 않는다', async () => {
  const { create, sources } = mockContext()
  const sound = ambience(create)
  const pending = sound.start()
  sound.stop()
  await pending
  expect(sources[0].start).not.toHaveBeenCalled()
  expect(sourceCount()).toBe(0)
})
it('재생 거부 시 컨텍스트를 닫고 다음 입력으로 다시 시작한다', async () => {
  const { create, ctx } = mockContext()
  ctx.resume.mockRejectedValueOnce(Error('blocked'))
  const sound = ambience(create)
  await expect(sound.start()).rejects.toThrow('blocked')
  expect(ctx.close).toHaveBeenCalledOnce()
  await sound.start()
  expect(sourceCount()).toBe(2)
  sound.stop()
})
it('수면은 반사와 물결을 따로 바꾸고 반사 해제 시 추가 그리기를 건너뛴다', () => {
  const water = makeWater()
  const material = water.mesh.material as ShaderMaterial
  const fog = new FogExp2(0xffffff, 0.003)
  water.set(daylight(18), fog, false, true)
  expect(material.uniforms.waves.value).toBe(false)
  expect(material.uniforms.mirror.value).toBe(true)
  fog.density = 0
  water.set(daylight(12), fog, true, false)
  expect(material.uniforms.mist.value).toBe(0)
  expect(material.uniforms.waves.value).toBe(true)
  expect(() => Reflect.apply(water.mesh.onBeforeRender, water.mesh, [])).not.toThrow()
  const freed = vi.fn()
  for (const item of [material, water.mesh.getRenderTarget(), water.mesh.geometry])
    item.addEventListener('dispose', freed)
  water.dispose()
  expect(freed).toHaveBeenCalledTimes(3)
})
it('그림자와 반사 중 하나씩만 제외하고 매 조건의 초기 8프레임을 버린다', () => {
  expect(trials.map((t) => [t.shadow, t.mirror])).toEqual([
    [true, true],
    [false, true],
    [true, false],
  ])
  const record = sampler()
  for (let i = 1; i <= 8; i++) expect(record(i * 100, 0)).toBeUndefined()
  for (let i = 1; i < samples; i++) expect(record(800 + i * 16, 0)).toBeUndefined()
  expect(record(800 + samples * 16, 23)).toEqual({ mean: 16, p95: 16, draws: 23 })
})
it('95백분위와 평균을 구분한다', () => {
  expect(measure([100, ...Array(19).fill(10)], 18)).toEqual({ mean: 14.5, p95: 10, draws: 18 })
})

import { readScore, storeScore } from '../src/experiments/05-environment/lastScore'
it('탭에는 최근 세 장만 보관하고 잘못된 이미지나 읽기 실패를 무시한다', () => {
  let data: string | null = null
  vi.stubGlobal('sessionStorage', {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value
    },
    removeItem: () => {
      data = null
    },
  })
  try {
    const score = {
      pixels: '868 × 560',
      images: trials.map(() => 'data:image/webp;base64,YQ=='),
      results: trials.map(() => measure([15, 16], 29)),
    }
    expect(storeScore(score)).toBe(true)
    expect(readScore()).toEqual(score)
    storeScore()
    expect(data).toBeNull()
    data = JSON.stringify({ ...score, images: ['https://example.org', ...score.images.slice(1)] })
    expect(readScore()).toBeUndefined()
    data = 'bad'
    expect(readScore()).toBeUndefined()
  } finally {
    vi.unstubAllGlobals()
  }
})
