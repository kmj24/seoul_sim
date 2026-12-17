import * as T from 'three'
import { generateCity, type CitySettings } from './city'
import type { District } from './district'
import type { streets } from './streets'

export type Vec = [number, number, number]
export type Pose = { position: Vec; target: Vec; fov: number }
export const presets = ['호수 전경', '광장', '산책로'] as const
export const aspect = 1.55
export function preset(index: number, settings: CitySettings): Pose {
  if (index === 1) return { position: [-26, 4.5, 70], target: [-16, 4, 38], fov: 58 }
  if (index === 2) return { position: [-43, 3.4, 89], target: [-4, 2, 88], fov: 62 }
  return settings.heightScale === 2
    ? { position: [-92, 75, 189], target: [0, 71, 32], fov: 92 }
    : { position: [-78, 51, 180], target: [4, 39, 35], fov: 68 }
}
export type Options = { trees: boolean; lamps: boolean; trail: number; back: boolean }
export const initialOptions: Options = { trees: true, lamps: true, trail: -1, back: false }
export const storageKey = 'seoul-sim.pilot.L09.camera.v1'
export type Shot = { version: 1; city: CitySettings; pose: Pose; options: Options }
export function readShot(text: string | null): Shot | null {
  if (!text) return null
  try {
    const { version, city, pose, options } = JSON.parse(text)
    if (version !== 1 || !city || !pose || !options) return null
    const { seed, count, heightScale } = city
    generateCity({ seed, count, heightScale })
    const valid = (p: Vec) =>
      Array.isArray(p) && p.length === 3 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1000)
    const { position, target, fov } = pose
    if (!valid(position) || !valid(target) || !Number.isFinite(fov) || fov < 32 || fov > 100) return null
    const distance = new T.Vector3(...position).distanceTo(new T.Vector3(...target))
    if (target[1] < 1 || position[1] < target[1] - 0.001 || distance < 4.999 || distance > 340.001)
      return null
    const { trees, lamps, trail, back } = options
    if (![trees, lamps, back].every((v) => typeof v === 'boolean') || ![-1, 0, 1].includes(trail))
      return null
    return {
      version,
      city: { seed, count, heightScale },
      pose: { position, target, fov },
      options: { trees, lamps, trail, back },
    }
  } catch {
    return null
  }
}
export function samePose(a: Pose, b: Pose) {
  const close = (p: Vec, q: Vec) => p.every((v, i) => Math.abs(v - q[i]) < 0.00001)
  return close(a.position, b.position) && close(a.target, b.target) && a.fov === b.fov
}
export function applyPose(camera: T.PerspectiveCamera, pose: Pose) {
  camera.aspect = aspect
  camera.fov = pose.fov
  camera.position.fromArray(pose.position)
  camera.lookAt(...pose.target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
export function inspectFrame(view: ReturnType<typeof streets>, district: District) {
  const { camera, model, ground, lamps } = view
  const tower = district.buildings.find((b) => b.use === 'tower')!
  // 식생이나 안내용 화살표는 구도를 판단하는 광선의 후보에 넣지 않는다.
  const blockers: T.Object3D[] = [model.mesh, ground]
  if (lamps.visible) blockers.push(lamps)
  const ray = new T.Raycaster()
  const markers: { x: number; y: number; name: string }[] = []
  function inspect(target: T.Vector3, ownId?: string) {
    const p = target.clone().project(camera)
    if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1) return '화면 밖'
    const delta = target.clone().sub(camera.position)
    if (delta.dot(camera.getWorldDirection(new T.Vector3())) <= 0) return '화면 밖'
    // 표준 장치 좌표 -1~1을 CSS 백분율로 옮긴다. 화면의 Y축은 아래로 증가한다.
    markers.push({ x: 50 * (1 + p.x), y: 50 * (1 - p.y), name: ownId ? '타워 상단' : '수면' })
    ray.far = delta.length() - 0.01
    ray.set(camera.position, delta.normalize())
    const first = ray.intersectObjects(blockers, true)[0]
    if (!first) return '보임'
    if (first.object === model.mesh) {
      const id = model.ids[first.instanceId!]
      return id === ownId ? '보임' : id + ' 가림'
    }
    return first.object === ground ? '지형 가림' : '가로등 가림'
  }
  const top = inspect(new T.Vector3(tower.position.x, tower.height * 0.92, tower.position.z), tower.id)
  const water = inspect(new T.Vector3(-20, -0.355, 108))
  return { top, water, markers, both: top === '보임' && water === '보임' }
}
