import * as T from 'three'
import { halfSegment, radius } from './physics'

export function makeActor() {
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.47, 48),
    new T.MeshBasicMaterial({ color: 0x364974, transparent: true }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.012
  const actor = new T.Group()
  const shell = new T.Mesh(
    new T.CapsuleGeometry(radius, 2 * halfSegment, 12, 40),
    new T.MeshStandardMaterial({ color: 0xff8221, roughness: 0.38 }),
  )
  const visor = new T.Mesh(
    new T.SphereGeometry(1, 36, 20),
    new T.MeshStandardMaterial({ color: 0x102851, roughness: 0.25 }),
  )
  visor.scale.set(0.332, 0.149, 0.159)
  visor.position.set(0, 0.4, 0.264)
  const belt = new T.Mesh(
    new T.CylinderGeometry(0.365, 0.365, 0.11, 40),
    new T.MeshStandardMaterial({ color: 0x204580 }),
  )
  belt.position.y = -0.22
  actor.add(shell, visor, belt)
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(new T.SphereGeometry(1, 16, 10), new T.MeshBasicMaterial({ color: 0xabffff }))
    eye.position.set(0.115 * side, 0.405, 0.412)
    eye.scale.set(0.027, 0.052, 0.016)
    actor.add(eye)
  }
  actor.rotation.y = 0.25
  // 물리 캡슐과 반지름·직선부를 공유하고 보간한 위치에 선을 겹친다.
  const wire = new T.Mesh(
    new T.CapsuleGeometry(radius, 2 * halfSegment, 4, 12),
    new T.MeshBasicMaterial({
      wireframe: true,
      color: 0x005169,
      transparent: true,
      opacity: 0.76,
      depthTest: false,
    }),
  )
  wire.renderOrder = 2
  actor.add(wire)
  return { actor, wire, shadow }
}
