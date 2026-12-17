import { MathUtils, PerspectiveCamera, Vector3, type Object3D } from 'three'

export const defaults = {
  rotation: 0,
  fov: 45,
  scale: 1,
  axes: true,
  wire: false,
  behind: false,
  yaw: 36,
  pitch: 30,
}
export type Settings = typeof defaults
export type Size = { width: number; height: number }

export function aim(camera: PerspectiveCamera, { yaw, pitch, behind, fov }: Settings, size: Size) {
  const a = MathUtils.degToRad(yaw),
    b = MathUtils.degToRad(pitch)
  // 세로로 긴 창에서도 35°에서 큐브가 화면에 들어오도록 거리를 확보한다.
  const radius = 8.4 * Math.max(1, (1.12 * size.height) / size.width)
  camera.position.set(
    radius * Math.sin(a) * Math.cos(b),
    0.6 + radius * Math.sin(b),
    radius * Math.cos(a) * Math.cos(b),
  )
  camera.lookAt(0, 0.6, 0)
  // 위치를 그대로 두고 시선만 정반대로 바꾼다.
  if (behind) camera.rotateY(Math.PI)
  camera.fov = fov
  camera.aspect = size.width / size.height
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

// WebGL은 카메라 앞쪽을 -Z로 본다. 투영 전에 등 뒤의 점을 걸러야 좌우가 뒤집힌 라벨이 생기지 않는다.
export function projectPoint(world: Vector3, camera: PerspectiveCamera, { width, height }: Size) {
  const view = world.clone().applyMatrix4(camera.matrixWorldInverse)
  if (view.z >= 0) return { view, ndc: null, css: null }
  const ndc = view.clone().applyMatrix4(camera.projectionMatrix)
  const visible = [ndc.x, ndc.y, ndc.z].every((value) => Math.abs(value) <= 1)
  // CSS 좌상단은 (0,0)이다. Y를 뒤집고, 렌더 버퍼 배율을 곱하지 않는다.
  const css = visible ? { x: ((ndc.x + 1) * width) / 2, y: ((1 - ndc.y) * height) / 2 } : null
  return { view, ndc, css }
}

export function measure(child: Object3D, camera: PerspectiveCamera, size: Size) {
  // 큐브의 중심은 모델 공간에서 원점이다. child.position은 부모 기준 위치다.
  const local = child.position.clone()
  const world = child.getWorldPosition(new Vector3())
  return { local, world, ...projectPoint(world, camera, size) }
}
export function coordinates(point: Vector3) {
  return point
    .toArray()
    .map((v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2)))
    .join(', ')
}
