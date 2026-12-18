import * as T from 'three'
import { land } from '../04-city/district'
import { streets } from '../04-city/streets'
import { applyPose } from '../04-city/framing'
import type { CitySettings } from '../04-city/city'
import { daylight, type Comparison } from './daylight'
import { facadeMap } from './reflection'
import { makeSky } from './sky'
import { makeCityLights } from './cityLights'

export function countLights(scene: T.Scene) {
  let n = 0
  scene.traverse((obj) => {
    if (obj instanceof T.Light) n++
  })
  return n
}
// 자유 플레이는 보행 월드와 같은 district를 넘겨 충돌체와 화면이 같은 도시를 쓰게 한다.
export function lighting(city: CitySettings, dynamicWater = false, district = land(city)) {
  const view = streets(district, true, dynamicWater)
  const { scene, camera, light, ambient, ground, trails } = view
  const glass = view.tower!.mesh.material
  const sky = makeSky()
  const cityLights = makeCityLights(view, district)
  scene.add(sky.mesh)
  scene.background = null
  scene.fog = new T.FogExp2(0xffffff, 0.003)
  camera.far = 800
  trails.forEach((t) => (t.group.visible = false))
  glass.color.set(0xafdaff)
  const facade = facadeMap()
  glass.envMap = facade
  glass.metalness = 0.58
  glass.emissive.set(0x2075d9)
  const pavement = ground.material as T.MeshStandardMaterial
  pavement.color.set(0xfff7eb)
  pavement.roughness = 0.92
  light.shadow.camera.far = 900
  light.shadow.normalBias = 0.17
  function update(options: Comparison) {
    const { pose, hour, resolution, roughness } = options
    const s = daylight(hour)
    applyPose(camera, pose)
    sky.mesh.position.copy(camera.position)
    sky.update(s)
    const fog = scene.fog as T.FogExp2
    fog.color.copy(s.fog)
    fog.density = 0.00245 + 0.0011 * s.dusk + 0.00075 * s.night
    ambient.color.copy(s.sky)
    ambient.groundColor.copy(s.bounce)
    ambient.intensity = s.ambient
    light.position.copy(s.direction).multiplyScalar(425)
    light.intensity = s.intensity
    light.color.copy(s.direct)
    light.castShadow = resolution > 0 && s.intensity > 0
    if (resolution > 0) light.shadow.mapSize.set(resolution, resolution)
    const half = s.span / 2
    Object.assign(light.shadow.camera, {
      left: -half,
      right: half,
      top: Math.max(half, city.heightScale * 132),
      bottom: -half,
    })
    light.shadow.camera.updateProjectionMatrix()
    glass.roughness = roughness
    glass.envMapIntensity = 0.2 + 2.2 * s.day
    glass.emissiveIntensity = s.lamps * 0.16
    cityLights.update(s.lamps)
    return {
      altitude: s.altitude,
      ambient: s.ambient,
      brightness: s.lamps,
      lit: s.lamps > 0 ? view.bulbs.count : 0,
      span: light.castShadow ? s.span : 0,
      lights: countLights(scene),
    }
  }
  return {
    view,
    cityLights,
    update,
    // 고정 구도가 아닌 추적 카메라에서는 매 프레임 하늘 구를 카메라 위치로 옮긴다.
    follow() {
      sky.mesh.position.copy(camera.position)
    },
    dispose() {
      for (const point of cityLights.points) point.dispose()
      facade.dispose()
      view.dispose()
    },
  }
}
