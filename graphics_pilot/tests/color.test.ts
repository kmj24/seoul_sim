import { describe, it, expect } from 'vitest'
import * as T from 'three'
import { colorController, exposures, pixelPosition, withOriginalTone } from '../src/graphics/renderer/color'
import { comparePixels, regionStats } from '../src/graphics/renderer/colorProbe'
import { createLookout } from '../src/game/lookoutView'
import { spots } from '../src/game/lookout'
import { createHost } from '../src/game/hostView'

function renderer(): Pick<T.WebGLRenderer, 'toneMapping' | 'toneMappingExposure' | 'outputColorSpace'> {
  return { toneMapping: T.LinearToneMapping, toneMappingExposure: 2, outputColorSpace: T.LinearSRGBColorSpace }
}
describe('G07 출력과 색 확인', () => {
  it('노출 1의 ACES와 기존 출력을 구분하고 A를 거쳐도 설정을 유지한다', () => {
    const r = renderer(),
      color = colorController(r)
    const base = { mapping: 'None', exposure: 1, output: 'srgb' }
    expect(color.snapshot()).toEqual(base)
    for (const value of exposures) {
      color.setB(value)
      color.apply('B')
      expect(r.toneMapping).toBe(T.ACESFilmicToneMapping)
      expect(color.snapshot()).toEqual({ mapping: 'ACES', exposure: value, output: 'srgb' })
      color.apply('A')
      expect(r.toneMapping).toBe(T.NoToneMapping)
      expect(color.snapshot()).toEqual(base)
      color.apply('B')
      expect(r.toneMappingExposure).toBe(value)
    }
    color.setB(null)
    color.apply('B')
    expect(color.snapshot()).toEqual(base)
  })
  it('검사대에서 오류가 발생해도 원래 톤과 노출을 복구한다', () => {
    const r = renderer(),
      color = colorController(r)
    color.setB(1.2)
    color.apply('B')
    expect(() =>
      withOriginalTone(r, () => {
        expect(r.toneMapping).toBe(T.NoToneMapping)
        expect(r.toneMappingExposure).toBe(1)
        throw Error('중단')
      }),
    ).toThrow('중단')
    expect(color.snapshot()).toEqual({ mapping: 'ACES', exposure: 1.2, output: 'srgb' })
  })
  it('전망 표식과 안내원 말풍선만 노출 변화에서 제외한다', () => {
    const scene = new T.Scene()
    createLookout(scene, spots.lake)
    createHost(scene, 'daon')
    const markers: T.Material[] = [],
      body: T.Material[] = []
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      if (o.material instanceof T.MeshBasicMaterial && !o.material.transparent) markers.push(o.material)
      if (o.material instanceof T.MeshStandardMaterial) body.push(o.material)
    })
    expect(markers.length).toBeGreaterThan(4)
    expect(markers.every((m) => !m.toneMapped)).toBe(true)
    expect(body.length).toBeGreaterThan(0)
    expect(body.every((m) => m.toneMapped)).toBe(true)
  })
  it('화면 클릭을 해상도에 맞춰 왼쪽 아래 원점으로 바꾼다', () => {
    expect(pixelPosition(0, 0, 1280, 720)).toEqual({ x: 0, y: 719 })
    expect(pixelPosition(1, 1, 1280, 720)).toEqual({ x: 1279, y: 0 })
    expect(pixelPosition(0.25, 0.5, 1920, 1080)).toEqual({ x: 480, y: 539 })
  })
  it('반대 방향으로 저장한 두 행을 맞추고 변한 채널을 검출한다', () => {
    const buffer = new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255])
    const decoded = new Uint8ClampedArray([4, 5, 6, 255, 1, 2, 3, 255])
    expect(comparePixels(buffer, decoded, 1, 2)).toEqual({ differences: 0, maxError: 0 })
    decoded[0] = 8
    expect(comparePixels(buffer, decoded, 1, 2)).toEqual({ differences: 1, maxError: 4 })
    expect(() => comparePixels(buffer, decoded, 2, 2)).toThrow()
  })
  it('관찰 영역의 밝기 분포와 255에 닿은 픽셀을 집계한다', () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255])
    expect(regionStats(pixels, 2, [0, 0, 2, 1])).toEqual({
      rgb: [127.5, 127.5, 127.5],
      mean: 127.5,
      p05: 0,
      p95: 255,
      clipped: 1,
    })
  })
})
