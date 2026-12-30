import * as T from 'three'
import type { MaterialLibrary, MaterialSpec } from './library'
import type { Batch } from '../../world/batch'
import type { Bench } from '../../world/planting'

export type BenchMode = 'original' | 'split' | 'checker'

// 한 장에 4 × 4칸. 흰 화살표는 U가 커지는 방향을 가리킨다.
export function checker(meters: number) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x % 64,
        v = y % 64
      const arrow =
        (u >= 14 && u < 35 && Math.abs(v - 32) < 4) || (u >= 34 && u < 51 && Math.abs(v - 32) <= 50 - u)
      const light = (Math.floor(x / 64) + Math.floor(y / 64)) % 2
      const c = arrow ? (light ? 82 : 255) : light ? 246 : 146
      const i = (y * size + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = c
      pixels[i + 3] = 255
    }
  const texture = new T.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.setScalar(1 / meters)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

const benchMap = () => checker(0.4)
function spec(color?: number): MaterialSpec {
  return {
    create: () =>
      new T.MeshLambertMaterial({
        side: T.DoubleSide,
        flatShading: true,
        vertexColors: color === undefined,
        color: color ?? 0xffffff,
      }),
    map: color === undefined ? undefined : benchMap,
  }
}
const surfaces = {
  split: [spec(), spec()],
  checker: [spec(0x65cbe8), spec(0xffaf58)],
}

// 구역 안의 벤치를 모두 모아 철재 → 목재 → 다른 소품 순서로 저장한다.
export function addBenches(batch: Batch, benches: Bench[]) {
  function part(
    { x, z, yaw }: Bench,
    c: number,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
  ) {
    batch.box(
      c,
      x + u * Math.cos(yaw) + v * Math.sin(yaw),
      y,
      z - u * Math.sin(yaw) + v * Math.cos(yaw),
      w,
      h,
      d,
      yaw,
    )
  }
  for (const bench of benches)
    for (const side of [-1, 1]) {
      part(bench, 0x243f4b, side, 0.32, 0, 0.085, 0.62, 0.52)
      part(bench, 0x243f4b, side, 0.63, 0.25, 0.07, 0.84, 0.07)
    }
  const ironEnd = batch.count
  for (const bench of benches) {
    for (let k = 0; k < 4; k++) part(bench, 0xad6544, 0, 0.54, -0.26 + k * 0.15, 2.6, 0.09, 0.13)
    for (let k = 0; k < 3; k++) part(bench, 0xbe744d, 0, 0.74 + k * 0.15, 0.25, 2.6, 0.12, 0.08)
  }
  return { ironEnd, woodEnd: batch.count }
}

// 단일 재질일 때 Three는 그룹을 무시한다. 배열을 연결할 때만 그룹별로 그린다.
export class BenchDisplay {
  private changes = new Set<(mode: BenchMode) => void>()
  private current: BenchMode = 'original'
  constructor(private library: MaterialLibrary) {}
  get mode() {
    return this.current
  }
  set(mode: BenchMode) {
    if (mode === this.current) return
    this.current = mode
    for (const change of this.changes) change(mode)
  }
  attach(mesh: T.Mesh, { ironEnd, woodEnd }: ReturnType<typeof addBenches>) {
    const geo = mesh.geometry,
      original = mesh.material
    if (Array.isArray(original)) throw Error('기본 재질 하나가 필요합니다.')
    geo.addGroup(0, ironEnd, 0)
    geo.addGroup(ironEnd, woodEnd - ironEnd, 1)
    const rest = geo.getAttribute('position').count - woodEnd
    if (rest) geo.addGroup(woodEnd, rest, 2)
    let leases: ReturnType<MaterialLibrary['acquire']>[] = []
    const change = (mode: BenchMode) => {
      mesh.material = original
      for (const lease of leases) lease.release()
      leases = []
      if (mode === 'original') return
      leases = surfaces[mode].map((def) => this.library.acquire(def))
      mesh.material = [...leases.map((l) => l.material), original]
    }
    change(this.current)
    this.changes.add(change)
    return () => {
      this.changes.delete(change)
      change('original')
    }
  }
}
