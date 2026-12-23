import * as T from 'three'
import type { Track } from './course'

// 코스는 평지 전용이다. 충돌 없는 표식은 세션이 끝날 때 장면과 함께 정리한다.
export function createMarker(scene: T.Scene) {
  const group = new T.Group()
  const mint = new T.MeshBasicMaterial({ color: 0x13e9be })
  const white = new T.MeshBasicMaterial({ color: 0xffffe8 })
  const ring = new T.Mesh(new T.TorusGeometry(0.94, 0.045, 8, 40), mint)
  ring.rotation.x = Math.PI / 2
  const inner = new T.Mesh(new T.TorusGeometry(0.84, 0.02, 6, 40), white)
  inner.rotation.x = Math.PI / 2
  const pointer = new T.Mesh(new T.ConeGeometry(0.28, 0.43, 6), mint)
  pointer.rotation.x = Math.PI
  const cap = new T.Mesh(new T.OctahedronGeometry(0.23), white)
  group.add(ring, inner, pointer, cap)
  scene.add(group)
  return (track: Track, next: number, time: number) => {
    const target = track.stops[next]
    group.visible = !!target
    if (!target) return
    const [x, z] = target.point
    group.position.set(x, 0.13, z)
    pointer.position.y = 1.45 + Math.sin(3 * time) * 0.09
    cap.position.y = pointer.position.y + 0.48
    cap.rotation.y = time
  }
}
