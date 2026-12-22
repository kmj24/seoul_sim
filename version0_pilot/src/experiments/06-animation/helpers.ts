import * as T from 'three'
import { center, halfSegment, radius } from '../../systems/physics/physics'
import type { Actor } from '../../systems/animation/pivot'

// 반투명 선으로 캡슐의 두 반구와 직선부가 만나는 지점을 표시한다.
export function outline() {
  const group = new T.Group()
  group.position.y = center
  const points: T.Vector3[] = []
  function add(path: T.Vector3[]) {
    for (let i = 1; i < path.length; i++) points.push(path[i - 1], path[i])
  }
  for (const y of [-halfSegment, 0, halfSegment]) {
    add(
      Array.from(
        { length: 65 },
        (_, i) =>
          new T.Vector3(radius * Math.cos((i * Math.PI) / 32), y, radius * Math.sin((i * Math.PI) / 32)),
      ),
    )
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4
    const path: T.Vector3[] = []
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 18; i++) {
        const angle = ((side < 0 ? i - 18 : i) * Math.PI) / 36
        const x = radius * Math.cos(angle)
        path.push(
          new T.Vector3(x * Math.cos(a), side * halfSegment + radius * Math.sin(angle), x * Math.sin(a)),
        )
      }
    }
    add(path)
  }
  const frame = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({
      color: 0x1766ed,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.52,
    }),
  )
  frame.renderOrder = 3
  group.add(frame)
  return group
}
export function rigOverlay(actor: Actor) {
  const group = new T.Group()
  // GLB의 실제 관절 위치를 쓴다. 메시만 숨겨도 뼈대 관찰은 계속 가능하다.
  const nodes = actor.joints
  if (!nodes.length) return { group, update() {} }
  const indices = new Map(nodes.map((node, i) => [node, i]))
  const edges = nodes.flatMap((node, i) => {
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (parent instanceof T.Bone && indices.has(parent)) return [[indices.get(parent)!, i]]
    }
    return []
  })
  const spheres = new T.InstancedMesh(
    new T.SphereGeometry(0.027, 12, 8),
    new T.MeshBasicMaterial({ color: 0xffd24a, depthTest: false, depthWrite: false, transparent: true }),
    nodes.length,
  )
  const links = new T.InstancedMesh(
    new T.CylinderGeometry(0.011, 0.011, 1, 8),
    new T.MeshBasicMaterial({ color: 0xb3430b, depthTest: false, depthWrite: false, transparent: true }),
    edges.length,
  )
  links.renderOrder = 5
  spheres.renderOrder = 6
  links.frustumCulled = spheres.frustumCulled = false
  group.add(spheres, links)
  const up = new T.Vector3(0, 1, 0)
  const marker = new T.Object3D()
  function update() {
    actor.root.updateMatrixWorld(true)
    const local = actor.root.matrixWorld.clone().invert()
    const points = nodes.map((joint, i) => {
      const p = new T.Vector3().setFromMatrixPosition(joint.matrixWorld).applyMatrix4(local)
      spheres.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y, p.z))
      return p
    })
    edges.forEach(([a, b], i) => {
      const delta = points[b].clone().sub(points[a])
      marker.position.lerpVectors(points[a], points[b], 0.5)
      marker.scale.y = delta.length()
      marker.quaternion.setFromUnitVectors(up, delta.normalize())
      marker.updateMatrix()
      links.setMatrixAt(i, marker.matrix)
    })
    links.instanceMatrix.needsUpdate = spheres.instanceMatrix.needsUpdate = true
  }
  return { group, update }
}
