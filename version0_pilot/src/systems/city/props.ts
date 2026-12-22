import * as T from 'three'
import type { Building } from './city'

export type Prop = { kind: 'tree' | 'lamp'; x: number; z: number; size: number }
export function layoutProps(buildings: Building[]) {
  const props: Prop[] = []
  // 보행로 양옆의 띠에 같은 간격으로 놓고 건물 외벽과 겹치는 후보를 거른다.
  function place(kind: Prop['kind'], x: number, z: number) {
    const clearance = kind === 'tree' ? 2.1 : 1.1
    if (
      buildings.some(
        (b) =>
          Math.abs(b.position.x - x) < b.width / 2 + clearance &&
          Math.abs(b.position.z - z) < b.depth / 2 + clearance,
      )
    )
      return
    if (props.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) return
    const size = kind === 'tree' ? 0.87 + (Math.abs(3 * x + 7 * z) % 13) * 0.022 : 1
    props.push({ kind, x, z, size })
  }
  for (let x = -80; x <= 80; x += 10) {
    place('tree', x, 82)
    place('lamp', x + 3, 91)
    place('tree', x, 147)
    if (Math.abs(x) > 37 || Math.abs(x) < 19) {
      place('tree', x, 21)
      place('lamp', x, 36)
    }
  }
  for (let z = 38; z < 80; z += 9) {
    place('tree', -32, z)
    place('lamp', -28, z + 4)
    place('tree', 36, z)
    place('lamp', 22, z + 2)
  }
  for (const x of [-84, -36, -24, 24, 36, 84]) {
    for (let z = -136; z <= 16; z += 12) {
      if (Math.abs(z + 30) < 7 || Math.abs(z + 90) < 7) continue
      place('tree', x, z)
      if (z % 24 === -16) place('lamp', x, z + 5)
    }
  }
  return props
}

// 나무 한 그루의 여러 잎 덩어리를 포함해 같은 형상을 한 번의 인스턴스 그리기로 묶는다.
export function makeProps(props: Prop[]) {
  const trees = new T.Group(),
    lamps = new T.Group()
  function batch(
    parent: T.Group,
    geometry: T.BufferGeometry,
    build: (
      add: (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void,
    ) => void,
  ) {
    const matrices: T.Matrix4[] = [],
      colors: T.Color[] = []
    build((x, y, z, w, h, d, c) => {
      matrices.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
      colors.push(new T.Color(c))
    })
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshStandardMaterial({ flatShading: true }),
      matrices.length,
    )
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, colors[i])
    })
    mesh.receiveShadow = mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  const green = props.filter((p) => p.kind === 'tree'),
    light = props.filter((p) => p.kind === 'lamp')
  batch(trees, new T.CylinderGeometry(0.7, 1, 1, 8), (add) => {
    for (const { x, z, size: s } of green) add(x, 1.75 * s, z, 0.22, 3.5 * s, 0.22, 0x835d42)
  })
  batch(trees, new T.DodecahedronGeometry(1, 0), (add) => {
    green.forEach(({ x, z, size: s }, i) => {
      const colors = [0x399766, 0x3aa772, 0x229980, 0x60a852]
      add(x, 3.85 * s, z, 1.73 * s, 1.98 * s, 1.73 * s, colors[i % 4])
      add(x - 0.86 * s, 3.25 * s, z + 0.32 * s, 1.04 * s, 1.19 * s, 1.15 * s, 0x218362)
      add(x + 0.48 * s, 4.88 * s, z - 0.26 * s, 1.25 * s, 1.5 * s, 1.19 * s, i % 3 ? 0x82c95a : 0xa6cf5b)
    })
  })
  batch(lamps, new T.BoxGeometry(), (add) => {
    for (const { x, z } of light) {
      add(x, 0.25, z, 0.34, 0.5, 0.34, 0x324961)
      add(x, 2.32, z, 0.14, 4.64, 0.14, 0x244057)
      add(x, 4.68, z, 0.74, 0.16, 0.74, 0x19314a)
      add(x, 5.27, z, 0.9, 0.14, 0.9, 0x244057)
      add(x, 5.38, z, 0.54, 0.12, 0.54, 0x25445b)
    }
  })
  const bulbs = batch(lamps, new T.BoxGeometry(), (add) => {
    for (const { x, z } of light) add(x, 4.98, z, 0.55, 0.49, 0.55, 0xffe4a2)
  })
  return { trees, lamps, bulbs }
}
