import * as T from 'three'
import { tower } from '../world/site'
import { spots, type Spot, type SpotId } from './lookout'

// 카메라와 캐릭터의 충돌 판정에는 참여하지 않는 게임용 표식.
export function createLookout(scene: T.Scene, spot: Spot) {
  const base = new T.Group()
  base.position.set(spot.x, 0.12, spot.z)
  scene.add(base)
  const gold = new T.MeshBasicMaterial({ toneMapped: false, color: 0xffbd42 })
  const ivory = new T.MeshBasicMaterial({ toneMapped: false, color: 0xfff5cc })
  const ring = new T.Mesh(new T.TorusGeometry(1.26, 0.042, 6, 48), gold)
  ring.rotation.x = Math.PI / 2
  base.add(ring)
  const badge = new T.Group()
  base.add(badge)
  const disc = new T.Mesh(new T.CircleGeometry(0.38, 32), new T.MeshBasicMaterial({ toneMapped: false, color: 0x173d41 }))
  badge.add(disc, new T.Mesh(new T.TorusGeometry(0.38, 0.04, 8, 32), gold))
  const star = new T.Shape()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      r = i % 2 === 0 ? 0.28 : 0.095
    if (!i) star.moveTo(r, 0)
    else star.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const sparkle = new T.Mesh(new T.ShapeGeometry(star), ivory)
  sparkle.position.z = 0.01
  badge.add(sparkle)
  return (camera: T.Camera, time: number, near: boolean, viewing: boolean) => {
    base.visible = !viewing && camera.position.distanceTo(base.position) < 160
    badge.visible = !near
    badge.quaternion.copy(camera.quaternion)
    badge.position.y = 2.25 + 0.08 * Math.sin(time * 2)
  }
}

// up은 올려다보는 각도, left는 타워에서 왼쪽으로 돌리는 각도다.
const shots: Record<SpotId, { fov: number; up: number; left: number }> = {
  // 호수 건너 353m에서 555m 꼭대기까지 담으려면 57°를 올려다봐야 한다. 물가도 아래에 남긴다.
  lake: { fov: 70, up: 26, left: 0 },
  // 동문 앞에서는 입구부터 꼭대기까지 넓게 올려다본다.
  gate: { fov: 88, up: 46, left: 0 },
  // 타워를 오른쪽에 두고 길게 뻗은 호수를 함께 담는다.
  east: { fov: 72, up: 20, left: 11 },
}
// 감상용 카메라는 보행 카메라와 독립적이다. 렌더러와 장면은 그대로 공유한다.
export function frameTower(camera: T.PerspectiveCamera, aspect: number, id: SpotId = 'lake') {
  const { x, z } = spots[id]
  const { fov, up, left } = shots[id]
  camera.aspect = aspect
  camera.fov = fov
  camera.position.set(x, 1.64, z)
  const eye = new T.Vector3(tower[0] - x, 0, tower[1] - z).applyAxisAngle(T.Object3D.DEFAULT_UP, T.MathUtils.degToRad(left))
  eye.y = Math.tan(T.MathUtils.degToRad(up)) * eye.length()
  camera.lookAt(eye.add(camera.position))
  camera.updateProjectionMatrix()
}
