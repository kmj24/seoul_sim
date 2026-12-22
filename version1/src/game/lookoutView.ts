import * as T from 'three'
import { tower } from '../world/site'
import { overlook } from './lookout'

// 카메라와 캐릭터의 충돌 판정에는 참여하지 않는 게임용 표식.
export function createLookout(scene: T.Scene) {
  const base = new T.Group()
  base.position.set(overlook.x, 0.12, overlook.z)
  scene.add(base)
  const gold = new T.MeshBasicMaterial({ color: 0xffbd42 })
  const ivory = new T.MeshBasicMaterial({ color: 0xfff5cc })
  const ring = new T.Mesh(new T.TorusGeometry(1.26, 0.042, 6, 48), gold)
  ring.rotation.x = Math.PI / 2
  base.add(ring)
  const badge = new T.Group()
  base.add(badge)
  const disc = new T.Mesh(new T.CircleGeometry(0.38, 32), new T.MeshBasicMaterial({ color: 0x173d41 }))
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
    base.visible = !viewing
    badge.visible = !near
    badge.quaternion.copy(camera.quaternion)
    badge.position.y = 2.25 + 0.08 * Math.sin(time * 2)
  }
}

// 감상용 카메라는 보행 카메라와 독립적이다. 렌더러와 장면은 그대로 공유한다.
export function frameTower(camera: T.PerspectiveCamera, aspect: number) {
  camera.aspect = aspect
  camera.fov = aspect < 1 ? 48 : 40
  camera.position.set(overlook.x, 1.64, overlook.z)
  camera.lookAt(tower[0], 68, tower[1])
  camera.updateProjectionMatrix()
}
