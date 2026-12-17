import { it, expect } from 'vitest'
import { Light, MeshStandardMaterial } from 'three'
import { defaultSettings } from '../src/experiments/04-city/city'
import { preset } from '../src/experiments/04-city/framing'
import {
  defaults,
  daylight,
  periods,
  resolutions,
  readComparison,
  timeText,
} from '../src/experiments/05-environment/daylight'
import { lighting } from '../src/experiments/05-environment/lighting'

it('정오·노을·밤 순으로 해가 낮아지고 전구가 밝아진다', () => {
  const [day, sunset, night] = periods.map((p) => daylight(p.hour))
  expect(day.altitude).toBeCloseTo(72)
  expect(sunset.altitude).toBeCloseTo(16.02, 1)
  expect(night.altitude).toBeLessThan(0)
  expect(sunset.span).toBeGreaterThan(day.span)
  expect(day.lamps).toBe(0)
  expect(sunset.lamps).toBeGreaterThan(0)
  expect(sunset.lamps).toBeLessThan(1)
  expect(night.lamps).toBe(1)
  expect(night.intensity).toBe(0)
  expect(timeText(5.25)).toBe('05:15')
  expect(timeText(24)).toBe('24:00')
})
it('하루를 15분씩 왕복해도 카메라와 광원 6개가 유지된다', () => {
  const world = lighting(defaultSettings)
  const { view } = world
  const ids = () => {
    const result: number[] = []
    view.scene.traverse((o) => {
      if (o instanceof Light) result.push(o.id)
    })
    return result
  }
  const initial = ids()
  const config = defaults(defaultSettings)
  world.update(config)
  const camera = view.camera.matrixWorld.clone()
  const children = view.scene.children.length
  try {
    for (const sign of [1, -1])
      for (let i = 0; i <= 96; i++) {
        const hour = sign === 1 ? i / 4 : 24 - i / 4
        const r = world.update({ ...config, hour })
        expect(r.lights).toBe(6)
        expect(ids()).toEqual(initial)
        expect(view.scene.children).toHaveLength(children)
        expect(view.camera.matrixWorld.equals(camera)).toBe(true)
        expect(view.light.position.length()).toBeCloseTo(425)
        expect(r.brightness).toBeGreaterThanOrEqual(0)
        expect(r.brightness).toBeLessThanOrEqual(1)
      }
  } finally {
    world.dispose()
  }
})
it('조명, 전구, 야경 창문과 그림자가 같은 시간에 되돌아온다', () => {
  const world = lighting(defaultSettings),
    { view, cityLights } = world
  const config = defaults(defaultSettings)
  try {
    const atNoon = world.update({ ...config, hour: 12 })
    expect(atNoon.lit).toBe(0)
    expect(view.light.castShadow).toBe(true)
    expect(cityLights.windows.visible).toBe(false)
    const atNight = world.update({ ...config, hour: 22 })
    expect(atNight.lit).toBe(70)
    expect(cityLights.windows.visible).toBe(true)
    expect(view.light.castShadow).toBe(false)
    expect(cityLights.points.every((l) => l.intensity > 0)).toBe(true)
    expect(view.bulbs.material.emissiveIntensity).toBeGreaterThan(0)
    expect(world.update({ ...config, hour: 12 })).toEqual(atNoon)
    expect(cityLights.points.every((l) => l.intensity === 0)).toBe(true)
  } finally {
    world.dispose()
  }
})
it('그림자 해상도를 바꿀 때 투영 범위와 타워 외 재질을 유지한다', () => {
  const world = lighting(defaultSettings),
    { view } = world
  const config = defaults(defaultSettings)
  try {
    for (const resolution of resolutions) {
      const m = world.update({ ...config, resolution, roughness: 0.61 })
      expect(m.span).toBe(resolution ? daylight(18).span : 0)
      expect(view.light.castShadow).toBe(!!resolution)
      if (resolution) expect(view.light.shadow.mapSize.toArray()).toEqual([resolution, resolution])
      expect(view.tower!.mesh.material.roughness).toBe(0.61)
      expect(view.model.mesh.material.roughness).toBe(0.85)
      expect((view.ground.material as MeshStandardMaterial).roughness).toBe(0.92)
      expect(view.tower!.ids.every((i) => i === 'T-01')).toBe(true)
      expect(view.model.ids).not.toContain('T-01')
    }
  } finally {
    world.dispose()
  }
})
it.each([0, 1, 2, 3])('위치 %i 및 사용자 설정이 저장 후 유지된다', (view) => {
  const city = { ...defaultSettings, seed: 42, heightScale: 2 }
  const config = {
    ...defaults(city),
    view,
    pose: view === 3 ? { position: [1, 10, 50], target: [3, 4, 0], fov: 40 } : preset(view, city),
    roughness: 0.66,
    hour: 18.75,
    resolution: 512,
  }
  expect(readComparison(JSON.stringify(config))).toEqual(config)
})
it('오염된 저장본과 잘못된 값은 복원하지 않는다', () => {
  expect(readComparison('{')).toBeNull()
  for (const change of [
    { hour: 25 },
    { hour: 1.2 },
    { version: 0 },
    { roughness: null },
    { resolution: 4096 },
    { pose: {} },
    { view: 4 },
    { city: {} },
  ])
    expect(readComparison(JSON.stringify({ ...defaults(defaultSettings), ...change }))).toBeNull()
})
it('해가 지평선에 도달한 순간에는 태양 그림자가 없고 하루 양 끝의 색이 같다', () => {
  const w = lighting(defaultSettings),
    config = defaults(defaultSettings)
  try {
    for (const hour of [5, 19]) {
      const sample = w.update({ ...config, hour })
      expect(sample.altitude).toBe(0)
      expect(sample.span).toBe(0)
      expect(w.view.light.castShadow).toBe(false)
    }
    expect(w.update({ ...config, hour: 0 })).toEqual(w.update({ ...config, hour: 24 }))
  } finally {
    w.dispose()
  }
})
it('환경 실험을 떠날 때 타워 환경 맵과 창문·가로등 형상을 돌려준다', () => {
  const w = lighting(defaultSettings)
  const released: string[] = []
  const resources = [
    w.view.tower!.mesh.material.envMap!,
    w.cityLights.windows.geometry,
    w.cityLights.halo.material,
    w.cityLights.pools.geometry,
  ]
  for (const res of resources) res.addEventListener('dispose', () => released.push(res.uuid))
  w.dispose()
  expect(new Set(released).size).toBe(resources.length)
})
