import * as T from 'three'
import { describe, it, expect, vi } from 'vitest'
import {
  Daylight,
  alignDaylight,
  daylightSource,
  off,
  added,
  balanced,
  sunOffset,
  type EnvironmentMap,
} from '../src/graphics/lighting/daylight'

function fixture(load: (signal: AbortSignal) => Promise<EnvironmentMap>) {
  const scene = new T.Scene()
  const hemi = new T.HemisphereLight(0xffffff, 0xcccccc, 1.74)
  const light = new Daylight(scene, hemi, load)
  light.apply('B')
  return { scene, light, hemi }
}
const map = () => ({ texture: new T.Texture(), source: new T.Vector3(0.6, 0.8, 0), dispose: vi.fn() })

describe('G06 HDR 환경광', () => {
  it('HDR 첫 행과 반정밀도 선형 색상, 태양 방향과 180도 대조군을 확인한다', () => {
    const header = new TextEncoder().encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 4\n')
    const data = new Uint8Array(header.length + 4 * 2 * 4)
    data.set(header)
    data.set([255, 128, 64, 137], header.length + 4)
    const { texture, source } = daylightSource(data.buffer)
    expect(texture.flipY).toBe(true)
    expect(texture.colorSpace).toBe(T.LinearSRGBColorSpace)
    expect(texture.type).toBe(T.HalfFloatType)
    expect(T.DataUtils.fromHalfFloat(texture.image.data![4])).toBe(12)
    expect(source.y).toBeCloseTo(Math.SQRT1_2)
    expect(source.z).toBeLessThan(0)
    const aligned = source.clone().applyQuaternion(alignDaylight(source, 0))
    expect(aligned.distanceTo(sunOffset.clone().normalize())).toBeLessThan(1e-6)
    const opposite = source.clone().applyQuaternion(alignDaylight(source, 180))
    expect(opposite.x).toBeCloseTo(-aligned.x)
    expect(opposite.y).toBeCloseTo(aligned.y)
    expect(opposite.z).toBeCloseTo(-aligned.z)
    texture.dispose()
  })
  it('로딩 중 설정을 바꿔도 한 번만 준비하고 가장 최근 강도를 사용한다', async () => {
    const env = map(),
      load = vi.fn(async () => env)
    const { scene, light, hemi } = fixture(load)
    const first = light.setB(added)
    const second = light.setB({ ...balanced, intensity: 0.5 })
    expect(light.snapshot().pending).toBe(true)
    expect(hemi.intensity).toBe(1.74)
    await Promise.all([first, second])
    expect(load).toHaveBeenCalledTimes(1)
    expect(scene.environmentIntensity).toBe(0.5)
    expect(hemi.intensity).toBe(0.85)
    expect(scene.environment).toBe(env.texture)
  })
  it('A 복귀 시 기본 조명을 복원하고 B 재적용 후 초기화하면 한 번만 반납한다', async () => {
    const env = map()
    const { scene, light, hemi } = fixture(async () => env)
    await light.setB(balanced)
    const rotation = scene.environmentRotation.clone()
    light.apply('A')
    expect(scene.environment).toBeNull()
    expect(scene.environmentRotation).toEqual(new T.Euler())
    expect(hemi.intensity).toBe(1.74)
    expect(env.dispose).not.toHaveBeenCalled()
    light.apply('B')
    expect(scene.environmentRotation.equals(rotation)).toBe(true)
    expect(scene.environment).toBe(env.texture)
    await light.setB(off)
    light.dispose()
    expect(env.dispose).toHaveBeenCalledTimes(1)
    expect(scene.environment).toBeNull()
    expect(hemi.intensity).toBe(1.74)
  })
  it('로드 실패 시 복구하고 다시 시도할 수 있다', async () => {
    const load = vi.fn().mockRejectedValueOnce(Error('없음')).mockResolvedValue(map())
    const { scene, light, hemi } = fixture(load)
    await light.setB(balanced)
    expect(light.snapshot()).toMatchObject({ ...off, failed: true, resident: false, pending: false })
    expect(hemi.intensity).toBe(1.74)
    expect(scene.environment).toBeNull()
    await light.setB(balanced)
    expect(light.snapshot()).toMatchObject({ ...balanced, failed: false, resident: true, pending: false })
  })
  it('중지한 요청이 뒤늦게 도착하면 새 조명을 유지하고 이전 자원만 해제한다', async () => {
    let finish!: (env: EnvironmentMap) => void
    const first = map(),
      second = map()
    const load = vi
      .fn((_signal: AbortSignal) => Promise.resolve<EnvironmentMap>(second))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
    const { scene, light } = fixture(load)
    const old = light.setB(added)
    await light.setB(off)
    expect(load.mock.calls[0][0].aborted).toBe(true)
    await light.setB(balanced)
    finish(first)
    await old
    expect(first.dispose).toHaveBeenCalledTimes(1)
    expect(second.dispose).not.toHaveBeenCalled()
    expect(scene.environment).toBe(second.texture)
  })
})
