import { MathUtils, type PerspectiveCamera } from 'three'

export const orbitDefaults = {
  yaw: 0,
  pitch: 19,
  radius: 4.5,
  fov: 52,
  rate: 12,
  timed: true,
}
export type Orbit = typeof orbitDefaults
export type Position = { x: number; y: number; z: number }
export const wrap = (angle: number) => MathUtils.euclideanModulo(angle, 360)
// 359° → 1°는 시계 한 바퀴가 아니라 2°만 회전한다.
export const angleDelta = (from: number, to: number) => wrap(to - from + 180) - 180
export const initialRig = () => ({
  x: 0,
  y: 0,
  z: 0,
  yaw: orbitDefaults.yaw,
  pitch: orbitDefaults.pitch,
  radius: orbitDefaults.radius,
})
type Rig = ReturnType<typeof initialRig>

export function follow(rig: Rig, player: Position, target: Orbit, dt: number) {
  if (dt <= 0) return
  // 두 방식의 반응을 60Hz에서 일치시킨다. 고정 비율 모드는 비교 실험 전용이다.
  const alpha = -Math.expm1(-target.rate * (target.timed ? dt : 1 / 60))
  rig.yaw = wrap(rig.yaw + angleDelta(rig.yaw, target.yaw) * alpha)
  rig.pitch += (target.pitch - rig.pitch) * alpha
  rig.radius += (target.radius - rig.radius) * alpha
  for (const axis of ['x', 'y', 'z'] as const) rig[axis] += (player[axis] - rig[axis]) * alpha

  // 가까이서 빠르게 움직여도 카메라가 캐릭터를 추월하지 않게 피벗의 지연 거리를 제한한다.
  const lag = Math.hypot(rig.x - player.x, rig.y - player.y, rig.z - player.z)
  const maxLag = Math.min(0.85, rig.radius * 0.13)
  if (lag > maxLag) {
    for (const axis of ['x', 'y', 'z'] as const)
      rig[axis] = player[axis] + ((rig[axis] - player[axis]) * maxLag) / lag
  }
}

export function placeCamera(camera: PerspectiveCamera, rig: Rig, fov: number) {
  const yaw = MathUtils.degToRad(rig.yaw),
    pitch = MathUtils.degToRad(rig.pitch)
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  // 오른쪽 어깨를 피벗으로 둔다. 화면이 좁거나 줌이 가까우면 옆으로 미는 양을 줄인다.
  // 화각 실험 중에는 카메라 위치가 변하지 않도록 렌즈 설정과 분리한다.
  const right = Math.min(0.46, rig.radius * 0.14 * Math.min(1, camera.aspect))
  const x = rig.x + right * cos,
    y = rig.y + 1.24,
    z = rig.z - right * sin
  const horizontal = rig.radius * Math.cos(pitch)
  camera.position.set(x + horizontal * sin, y + rig.radius * Math.sin(pitch), z + horizontal * cos)
  camera.lookAt(x, y, z)
  if (camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}

// 정지한 캐릭터의 목표 방위를 0°에서 90°로 바꾸고 첫 오차 1° 이하인 프레임까지 잰다.
export function compareTracking(rate: number) {
  function measure(hz: number, timed: boolean) {
    const rig = initialRig(),
      target = { ...orbitDefaults, yaw: 90, rate, timed }
    const origin = { x: 0, y: 0, z: 0 }
    for (let frame = 1; frame <= hz * 10; frame++) {
      follow(rig, origin, target, 1 / hz)
      if (Math.abs(angleDelta(rig.yaw, target.yaw)) <= 1) return Math.round((1000 * frame) / hz)
    }
    throw new Error('10초 이내에 카메라가 안정되지 않았습니다.')
  }
  return [30, 60, 120].map((hz) => ({ hz, timed: measure(hz, true), fixed: measure(hz, false) }))
}
