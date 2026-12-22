import * as T from 'three'
import { makeActor } from '../../systems/physics/actor'
import { blocks, lanes, type CourseWorld } from './course'
import { center } from '../../systems/physics/physics'
import type { Position } from '../../systems/movement/follow'

export function makeView() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.035, 125)
  scene.background = new T.Color(0xcce7ff)
  scene.fog = new T.Fog(0xcce7ff, 16, 56)
  const sun = new T.DirectionalLight(0xfff8e5, 2.05)
  sun.position.set(-5, 9, 5)
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xb9cffc, 1.9))
  const { actor, wire, shadow } = makeActor()
  actor.rotation.y = Math.PI
  shadow.material.opacity = 0.24
  scene.add(actor, shadow)
  const cube = new T.BoxGeometry()
  const materials = new Map<number, T.MeshStandardMaterial>()
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    tilt = 0,
  ) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color }))
    const mesh = new T.Mesh(cube, materials.get(color))
    mesh.position.set(x, y, z)
    mesh.rotation.x = tilt
    mesh.scale.set(w, h, d)
    scene.add(mesh)
    return mesh
  }
  // 멀리 보이는 건물은 실험대 바깥의 배경이다.
  for (let i = 0; i < 46; i++) {
    const a = (i * Math.PI * 2) / 46,
      r = 30 + Math.sin(i * 27) * 5,
      h = 8 + Math.cos(i * 41) * 5
    box(Math.cos(a) * r, h / 2 - 7, Math.sin(a) * r, 3, h, 3, i % 2 ? 0x94b6d5 : 0xb9d0df)
  }
  const grid = new T.GridHelper(24, 24, 0xb3c7dc, 0xc7d7e6)
  grid.position.y = 0.003
  grid.scale.z = 22 / 24
  scene.add(grid)
  const meshes = blocks.map(({ x, y, z, w, h, d, lane, tilt }) =>
    box(x, y, z, w, h, d, lanes[lane]?.color ?? 0xd8e2ed, tilt),
  )
  // 각 주행선의 중앙과 양쪽 출발선을 같은 색으로 연결한다.
  for (const [idx, l] of lanes.entries()) {
    for (const s of [-1, 1]) {
      box(l.x, 0.01, s * 6, 3, 0.016, 0.1, l.color)
      for (let j = 0; j < 3; j++) {
        for (const dx of [-1, 1]) {
          const arrow = box(l.x + dx * 0.18, 0.013, s * (4.15 + j * 0.54), 0.43, 0.01, 0.095, 0xffffff)
          arrow.rotation.y = -s * dx * 0.49
        }
      }
      for (const x of [-1, 1]) box(l.x + 1.92 * x, 0.013, s * 4.2, 0.065, 0.018, 7.8, l.color)
    }
    if (idx === 3) continue
    for (const b of blocks.filter((v) => v.lane === idx)) {
      // 상단 가장자리만 밝게 표시한다. 경사와 같은 좌표계에서 선을 놓는다.
      for (const s of [-1, 1]) {
        const strip = box(b.x + s * 1.86, b.y, b.z, 0.065, 0.012, b.d, 0xe3f5fc, b.tilt)
        strip.translateY(b.h / 2 + 0.004)
      }
    }
  }
  for (const s of [-1, 1]) {
    box(0, 0.01, 10.65 * s, 23.6, 0.012, 0.13, 0xf6b34c)
    box(11.65 * s, 0.01, 0, 0.13, 0.012, 21.4, 0xf6b34c)
    for (let i = -1; i <= 1; i++) box(-7.5 + i * 1.25, 1.6, 0.202 * s, 0.024, 3.16, 0.01, 0x80a7ed)
    box(-7.5, 2.82, 0.21 * s, 4, 0.09, 0.02, 0xcde5ff)
  }
  const lines = new T.EdgesGeometry(cube)
  const edgeMat = new T.LineBasicMaterial({ color: 0x153561 })
  const outlines = meshes.map((m) => {
    const edges = new T.LineSegments(lines, edgeMat)
    edges.position.copy(m.position)
    edges.rotation.copy(m.rotation)
    edges.scale.copy(m.scale).multiplyScalar(1.002)
    scene.add(edges)
    return edges
  })
  const normal = new T.ArrowHelper(new T.Vector3(0, 1, 0), new T.Vector3(), 0.8, 0xff355a, 0.22, 0.13)
  // 접촉점이 캐릭터 뒤에 있어도 디버그 화살표가 보이게 한다.
  for (const o of [normal.line, normal.cone]) {
    o.renderOrder = 4
    ;(o.material as T.Material).depthTest = false
  }
  scene.add(normal)
  const ring = new T.Mesh(
    new T.RingGeometry(0.12, 0.18, 28),
    new T.MeshBasicMaterial({ color: 0xff355a, depthTest: false, side: T.DoubleSide }),
  )
  ring.renderOrder = 4
  scene.add(ring)
  const up = new T.Vector3(0, 0, 1)
  const highlight = new T.MeshBasicMaterial({ color: 0xffba46 })
  function update(
    world: CourseWorld,
    pos: Position,
    contact: number | undefined,
    distance: number,
    debug: boolean,
  ) {
    actor.position.set(pos.x, pos.y + center, pos.z)
    actor.visible = distance > 0.78
    wire.visible = debug
    shadow.visible = world.grounded
    shadow.position.set(pos.x, pos.y + 0.018, pos.z)
    const face = world.face
    shadow.quaternion.setFromUnitVectors(
      up,
      face && face.normal.y > 0.7 ? new T.Vector3().copy(face.normal) : new T.Vector3(0, 1, 0),
    )
    normal.visible = ring.visible = debug && !!face
    if (face && debug) {
      const n = new T.Vector3().copy(face.normal).normalize()
      normal.position.copy(face.point)
      normal.setDirection(n)
      ring.position.copy(face.point)
      ring.quaternion.setFromUnitVectors(up, n)
    }
    outlines.forEach((o, i) => {
      o.visible = debug
      const color = lanes[blocks[i].lane]?.color ?? 0xd8e2ed
      ;(meshes[i] as T.Mesh).material = debug && contact === i ? highlight : materials.get(color)!
    })
  }
  return {
    camera,
    scene,
    actor,
    update,
    dispose() {
      normal.dispose()
      scene.remove(normal)
      const geometries = new Set<T.BufferGeometry>(),
        mats = new Set<T.Material>(materials.values())
      mats.add(highlight)
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          geometries.add(o.geometry)
          mats.add(o.material)
        }
      })
      geometries.forEach((g) => g.dispose())
      mats.forEach((m) => m.dispose())
      scene.clear()
    },
  }
}
