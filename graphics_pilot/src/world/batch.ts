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
  constructor(
    private mode: Terrain = 'flat',
    private uvMode: 'source' | 'meters' | 'none' = 'source',
  ) {}
  private uvs: number[] = []
  private normals: number[] = []
  get count() {
    return this.positions.length / 3
  }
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
    const uv = shape.getAttribute('uv'),
      tint = shape.getAttribute('color'),
      normal = shape.getAttribute('normal')
    const n = new T.Vector3()
    const textured = this.uvMode !== 'none'
    const metric = this.uvMode === 'meters' && shape === cube
    for (let i = 0; i < (shape.index?.count ?? p.count); i++) {
      const index = shape.index?.getX(i) ?? i
      if (textured) {
        // BoxGeometry의 앞뒤·좌우·위아래 면에 맞춰 회전 전의 실제 변 길이를 곱한다.
        n.set(0, 0, 0)
        if (normal) n.fromBufferAttribute(normal, index)
        const u = metric ? (n.x ? d : w) : 1
        const t = metric ? (n.y ? d : h) : 1
        this.uvs.push(uv ? uv.getX(index) * u : 0, uv ? uv.getY(index) * t : 0)
        // 미터 단위의 구역 배치는 G03과 같은 면 법선을 유지한다.
        // 부드러운 원본 법선까지 적용하면 주변 나무의 그림자 바이어스가 달라진다.
        if (normal && this.uvMode === 'source') {
          n.set(n.x / w, n.y / h, n.z / d)
            .normalize()
            .applyQuaternion(q)
          this.normals.push(n.x, n.y, n.z)
        }
      }
      v.fromBufferAttribute(p, index)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(q)
      this.positions.push(v.x + x, v.y + y, v.z + z)
      if (tint) this.colors.push(c.r * tint.getX(index), c.g * tint.getY(index), c.b * tint.getZ(index))
      else this.colors.push(c.r, c.g, c.b)
    }
  }
  finish(scene: T.Object3D, shadow: boolean, material: T.Material, surface: Terrain = 'flat') {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    if (this.uvs.length) geo.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    if (this.normals.length === this.positions.length)
      geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    else geo.computeVertexNormals()
    const obj = new T.Mesh(drape(geo, surface), material)
    obj.castShadow = shadow
    obj.receiveShadow = true
    scene.add(obj)
    this.normals = []
    this.uvs = []
    this.positions = []
    this.colors = []
    return obj
  }
}
