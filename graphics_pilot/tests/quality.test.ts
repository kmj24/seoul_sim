import { MaterialLibrary } from '../src/graphics/materials/library'
import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { baseline, presets, nameOf, qualityController, update, sizeOf } from '../src/graphics/renderer/quality'
import { densityFilter, dress } from '../src/world/dressing'

function fixture() {
  const sun = new T.DirectionalLight()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.map = new T.WebGLRenderTarget(2048, 2048)
  const dispose = vi.spyOn(sun.shadow.map, 'dispose')
  const setSize = vi.fn()
  const renderer = { setSize, getContext: () => ({}), shadowMap: { enabled: true } }
  const controller = qualityController(renderer as unknown as T.WebGLRenderer, sun)
  return { controller, sun, renderer, dispose }
}
describe('G02 품질 설정', () => {
  it('원본과 세 프리셋의 해상도가 고정되어 있다', () => {
    expect([baseline, presets.Low, presets.Medium, presets.High].map(sizeOf)).toEqual([
      [1280, 720],
      [1280, 720],
      [1920, 1080],
      [2560, 1440],
    ])
    expect(sizeOf(update(baseline, 'scale', 0.75))).toEqual([960, 540])
  })
  it('개별 변경은 다른 값과 프리셋 원본을 보존한다', () => {
    const custom = update(presets.High, 'density', 70)
    expect(custom).toEqual({ density: 70, scale: 2, shadow: 4096 })
    expect(nameOf(custom)).toBe('사용자 설정')
    expect(nameOf(update(custom, 'density', 100))).toBe('High')
    expect(presets.High.density).toBe(100)
    expect(() => update(custom, 'shadow', 256)).toThrow()
  })
  it('A는 고정되며 B 선택을 기억하고 완전히 초기화한다', () => {
    const { controller: c, sun, renderer } = fixture()
    c.setB(presets.High)
    c.apply('A')
    expect(renderer.setSize).not.toHaveBeenCalled()
    c.apply('B')
    expect(renderer.setSize).toHaveBeenLastCalledWith(2560, 1440, false)
    expect(sun.shadow.mapSize.width).toBe(4096)
    c.apply('A')
    expect(renderer.setSize).toHaveBeenLastCalledWith(1280, 720, false)
    expect(c.get('B')).toEqual(presets.High)
    c.setB(baseline)
    c.apply('B')
    expect(c.get('B')).toEqual(c.get('A'))
    expect(sun.shadow.mapSize.width).toBe(2048)
  })
  it('그림자만 끌 때 기존 타깃을 한 번 해제하고 캔버스를 유지한다', () => {
    const { controller: c, sun, renderer, dispose } = fixture()
    c.setB(update(baseline, 'shadow', 0))
    c.apply('B')
    c.apply('B')
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(sun.shadow.map).toBeNull()
    expect(sun.castShadow).toBe(false)
    expect(renderer.shadowMap.enabled).toBe(false)
    c.apply('A')
    expect(sun.castShadow).toBe(true)
    expect(renderer.setSize).not.toHaveBeenCalled()
  })
  it('새 구역도 현재 설정을 받고 반환한 구역은 갱신하지 않는다', () => {
    const { controller: c } = fixture()
    c.setB(presets.Low)
    c.apply('B')
    const density = vi.fn()
    const remove = c.onDensity(density)
    c.apply('A')
    remove()
    c.apply('B')
    expect(density.mock.calls).toEqual([[40], [100]])
  })
})
describe('장식용 식생', () => {
  it('꽃과 줄기를 함께 남기며 40%는 70%의 부분집합이다', () => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(600 * 3), 3))
    const change = densityFilter(
      g,
      Array.from({ length: 100 }, (_, i) => (i + 1) * 6),
    )
    const indices = (d: number) => {
      change(d)
      return Array.from(g.index!.array.slice(0, g.drawRange.count))
    }
    const low = indices(40),
      medium = indices(70)
    expect(low).toHaveLength(240)
    expect(medium).toHaveLength(420)
    expect(low.every((v, i) => v % 6 === i % 6 && medium.includes(v))).toBe(true)
    expect(indices(40)).toEqual(low)
    expect(indices(100)).toEqual(Array.from({ length: 600 }, (_, i) => i))
    g.dispose()
  })
  it('실제 출발점 구역에서 나무와 시설물을 유지하고 장식만 바꾼다', () => {
    const scene = new T.Scene()
    const { controller: c } = fixture()
    const remove = dress(scene, '2,8', 'flat', new MaterialLibrary(), c.onDensity)
    const [park, plants] = scene.children as T.Mesh[]
    const count = plants.geometry.drawRange.count
    const positions = park.geometry.attributes.position
    c.setB(presets.Low)
    c.apply('B')
    expect(plants.geometry.drawRange.count).toBeLessThan(count)
    expect(park.geometry.attributes.position).toBe(positions)
    c.apply('A')
    expect(plants.geometry.drawRange.count).toBe(count)
    remove()
    expect(scene.children).toHaveLength(0)
  })
})
