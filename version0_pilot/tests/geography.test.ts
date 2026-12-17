import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { MapView } from '../src/engine/MapView'
import { map, spanMeters, stops, widthKm, depthKm, center } from '../src/engine/geography'

describe('석촌역에서 잠실대교 북단까지', () => {
  it('석촌역과 북단 교차로 사이의 다리 외곽 전체를 담는다', () => {
    expect(spanMeters).toBeGreaterThan(3500)
    expect(spanMeters).toBeLessThan(3650)
    expect(map.bridge[0]).toEqual(map.bridge.at(-1))
    const zs = map.bridge.map((p) => p[1])
    expect(Math.min(...zs)).toBeLessThan(-30.8)
    expect(Math.max(...zs)).toBeGreaterThan(-18)
    const [x0, z0, x1, z1] = map.bounds
    for (const [x, z] of [...map.places, ...map.bridge, ...map.railBridge, ...map.olympicBridge]) {
      expect(x).toBeGreaterThan(x0)
      expect(x).toBeLessThan(x1)
      expect(z).toBeGreaterThan(z0)
      expect(z).toBeLessThan(z1)
    }
  })
  it('기존 중심과 종축을 보존하고 양쪽에 도로와 건물이 포함된다', () => {
    expect(center).toEqual({ x: 0, z: -17.75 })
    expect(widthKm).toBe(3.85)
    expect(depthKm).toBe(widthKm)
    for (const sign of [-1, 1]) {
      expect(map.buildings.some(([, rings]) => rings[0].every(([x]) => sign * x > 6.2))).toBe(true)
      expect(map.roads.some(([, path]) => path.every(([x]) => sign * x > 6.2))).toBe(true)
    }
    expect(
      map.buildings.every(([, rings]) =>
        rings.flat().every(([x, z]) => Math.abs(x) <= 19.25 && z >= -37 && z <= 1.5),
      ),
    ).toBe(true)
  })
  it.each([0.65, 0.85, 1.55, 2.4])('화면비 %i에서 전 구역과 지점별 시점이 보인다', (aspect) => {
    const view = new MapView({} as HTMLElement)
    view.resize(aspect)
    const [x0, z0, x1, z1] = map.bounds
    function visible(x: number, y: number, z: number) {
      const ndc = new Vector3(x, y, z).project(view.camera)
      expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z))).toBeLessThan(1)
    }
    for (const x of [x0, x1]) for (const z of [z0, z1]) visible(x, 0, z)
    view.toggleProjection()
    for (const x of [x0, x1]) for (const z of [z0, z1]) visible(x, 0, z)
    const v = new Vector3(x1, 0, z1).project(view.camera)
    expect(v.x * aspect).toBeCloseTo(-v.y)
    view.drag({ ...view.value }, 95, 0, 400, true)
    for (const x of [x0, x1]) for (const z of [z0, z1]) visible(x, 0, z)
    view.toggleProjection()
    stops.forEach(({ x, z, height }, index) => {
      view.jump(index)
      visible(x, 0, z)
      visible(x, height, z)
      if (index === 9) for (const [bx, bz] of map.railBridge) visible(bx, 0.19, bz)
      if (index === 10) for (const [bx, bz] of map.olympicBridge) visible(bx, 0.23, bz)
      if (index === 5) for (const [bx, bz] of map.bridge) visible(bx, 0.26, bz)
    })
  })
  it('확대와 이동을 제한하고 시점을 원래대로 되돌린다', () => {
    const view = new MapView({} as HTMLElement)
    const start = { ...view.value }
    view.zoom(80)
    expect(view.value.zoom).toBe(12)
    view.drag({ ...view.value }, 1e5, 1e5, 400, false)
    expect(Math.abs(view.value.x)).toBeLessThanOrEqual(map.bounds[2])
    view.jump(-1)
    expect(view.value).toEqual(start)
  })
})
