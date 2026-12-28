import * as T from 'three'
import { drape } from './drape'
import { ground, type Terrain } from './terrain'

// 모든 구역이 함께 쓰는 원형. 정점을 복사할 때만 읽으므로 GPU에는 올라가지 않는다.
const cube = new T.BoxGeometry()
export const leaf = new T.DodecahedronGeometry(1, 0)
export const round = new T.IcosahedronGeometry(1, 1)
export const pole = new T.CylinderGeometry(0.38, 0.5, 1, 8)

export function random(seed: number) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return { next, pick: (colors: number[]) => colors[Math.floor(next() * colors.length)] }
}

// 정적 소품을 재질별로 모아 한 번에 그린다. 정점 색상은 선형 공간에서 계산한다.
export class Batch {
  constructor(private mode: Terrain = 'flat') {}
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    this.add(cube, c, x, y, z, w, h, d, yaw)
  }
  positions: number[] = []
  colors: number[] = []
  add(
    shape: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    tilt = 0,
  ) {
    y += ground(this.mode, z)
    const v = new T.Vector3(),
      c = new T.Color(color)
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'))
    const p = shape.getAttribute('position')
    for (let i = 0; i < (shape.index?.count ?? p.count); i++) {
      v.fromBufferAttribute(p, shape.index?.getX(i) ?? i)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(q)
      this.positions.push(v.x + x, v.y + y, v.z + z)
      this.colors.push(c.r, c.g, c.b)
    }
  }
  finish(scene: T.Object3D, shadow: boolean, surface: Terrain = 'flat') {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const obj = new T.Mesh(
      drape(geo, surface),
      new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    )
    obj.castShadow = shadow
    obj.receiveShadow = true
    scene.add(obj)
    this.positions = []
    this.colors = []
    return obj
  }
}
