import { vertexColors, type MaterialLibrary } from '../graphics/materials/library'
import * as T from 'three'
import { Batch, leaf, pole, random } from './batch'
import { noise, planted } from './planting'
import { inWater, shoreWalls } from './lake'
import { benches, lamps, trees, zoneOf, type Pair } from './site'
import type { Terrain } from './terrain'
import { bottom, coords, left, right, top, type ZoneId } from './zones'

type Rail = { x: number; z: number; length: number; yaw: number; nx: number; nz: number; bridge: boolean }
// 물가 벽을 따라 2.5m마다 난간을 세운다. 벽이 끊긴 다리 입구에는 난간도 없다.
const rails = new Map<ZoneId, Rail[]>()
for (const w of shoreWalls({ left, top, right, bottom })) {
  const ux = Math.cos(w.yaw),
    uz = -Math.sin(w.yaw)
  // 호안은 땅 쪽으로 0.45m 들여 세운다. 다리 난간은 제자리에 둔다.
  const bridge = w.depth < 0.25
  const side = inWater({ x: w.x - uz * 0.5, z: w.z + ux * 0.5 }) ? -1 : 1
  const nx = bridge ? 0 : -uz * side,
    nz = bridge ? 0 : ux * side
  const n = Math.max(1, Math.round(w.length / 2.5))
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n - 0.5) * w.length
    const x = w.x + ux * t + nx * 0.45,
      z = w.z + uz * t + nz * 0.45
    if (x < left || x > right || z < top || z > bottom) continue
    const zone = zoneOf([x, z])
    if (!rails.has(zone)) rails.set(zone, [])
    rails.get(zone)!.push({ x, z, length: w.length / n, yaw: w.yaw, nx, nz, bridge })
  }
}

const south = trees.length - planted.trees.length
const blossom = (i: number) => i % 4 === 1 || i % 7 === 2
const tall = (i: number) => 4.5 + noise(i + 0.3) * 2

// 멀리 있는 칸의 나무는 줄기와 잎 세 덩이로 줄여 그린다. 가까워지면 자세한 나무로 바꾼다.
export function distantTrees(scene: T.Scene, mode: Terrain, materials: MaterialLibrary) {
  const zones = new Map<ZoneId, Batch>()
  trees.forEach(([x, z], i) => {
    const zone = zoneOf([x, z])
    if (!zones.has(zone)) zones.set(zone, new Batch(mode))
    const batch = zones.get(zone)!
    const height = tall(i)
    const colors = blossom(i) ? [0xf08ba7, 0xffc0cb, 0xff9fb2] : [0x61a744, 0x33875a, 0x7bbb4d]
    batch.add(pole, 0x704936, x, height * 0.4, z, 0.5, height * 0.8, 0.5)
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + i
      batch.add(leaf, colors[k], x + Math.sin(a) * 1.1, height + k * 0.35, z + Math.cos(a) * 1.1, 2.1, 1.5, 2.1, a)
    }
  })
  const material = materials.permanent(vertexColors)
  return new Map([...zones].map(([zone, batch]) => [zone, batch.finish(scene, false, material)]))
}

// 한 칸의 나무, 벤치, 가로등, 난간과 풀을 만들고 반환 함수를 돌려준다.
export function dress(
  scene: T.Scene,
  zone: ZoneId,
  mode: Terrain,
  materials: MaterialLibrary,
  onDensity: (change: (density: number) => void) => () => void,
) {
  const ends: number[] = []
  const here = (p: Pair) => zoneOf(p) === zone
  const { column, row } = coords(zone)
  const { next, pick } = random(20261221 + column * 97 + row * 7919)
  const park = new Batch(mode),
    details = new Batch(mode)
  const iron = 0x243f4b
  for (const { x, z, yaw } of benches) {
    if (!here([x, z])) continue
    // 벤치 기준의 위치를 바라보는 방향으로 돌린다.
    const part = (c: number, u: number, y: number, v: number, w: number, h: number, d: number) =>
      park.box(
        c,
        x + u * Math.cos(yaw) + v * Math.sin(yaw),
        y,
        z - u * Math.sin(yaw) + v * Math.cos(yaw),
        w,
        h,
        d,
        yaw,
      )
    for (const side of [-1, 1]) {
      part(iron, side, 0.32, 0, 0.085, 0.62, 0.52)
      part(iron, side, 0.63, 0.25, 0.07, 0.84, 0.07)
    }
    for (let k = 0; k < 4; k++) part(0xad6544, 0, 0.54, -0.26 + k * 0.15, 2.6, 0.09, 0.13)
    for (let k = 0; k < 3; k++) part(0xbe744d, 0, 0.74 + k * 0.15, 0.25, 2.6, 0.12, 0.08)
  }
  for (const [x, z] of lamps.filter(here)) {
    park.add(pole, iron, x, 1.75, z, 0.13, 3.5, 0.13)
    park.add(pole, iron, x, 0.24, z, 0.33, 0.48, 0.33)
    park.add(pole, 0xfff4c9, x, 3.53, z, 0.48, 0.52, 0.48)
    park.add(pole, iron, x, 3.86, z, 0.66, 0.16, 0.66)
    park.add(pole, iron, x, 4, z, 0.1, 0.26, 0.1)
  }
  for (const { x, z, length, yaw, nx, nz, bridge } of rails.get(zone) ?? []) {
    const ux = Math.cos(yaw),
      uz = -Math.sin(yaw)
    park.box(iron, x - (ux * length) / 2, 0.5, z - (uz * length) / 2, 0.09, 1, 0.09)
    for (const h of [0.42, 0.96]) park.box(h === 0.96 ? 0x83503a : iron, x, h, z, length + 0.04, 0.077, 0.08, yaw)
    if (bridge) continue
    for (let j = 0; j < length * 12; j++) {
      const along = (next() - 0.5) * length,
        inland = 0.55 + next() * 1.5
      const u = x + ux * along + nx * inland,
        v = z + uz * along + nz * inland
      details.add(leaf, pick([0x86b846, 0x4a9958, 0x63b064]), u, 0.13, v, 0.28, 0.13 + next() * 0.38, 0.22)
      if (j % 3 === 0) details.add(leaf, 0xffcf64, u, 0.45, v, 0.06, 0.06, 0.06)
      ends.push(details.positions.length / 3)
    }
  }
  trees.forEach(([x, z], i) => {
    if (!here([x, z])) return
    const pink = blossom(i)
    const height = tall(i)
    park.add(pole, 0x704936, x, height * 0.32, z, 0.53, height * 0.66, 0.53)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4
      const u = Math.sin(a),
        v = Math.cos(a)
      park.add(pole, 0x754936, x + u * 0.55, height * 0.56, z + v * 0.55, 0.23, 2.35, 0.21, a - Math.PI / 2, -0.62)
      for (let k = 0; k < 3; k++) {
        const r = 1.05 + next() * 0.85
        const c = pink
          ? pick([0xf08ba7, 0xffc0cb, 0xff9fb2, 0xffd3d5])
          : pick([0x61a744, 0x7bbb4d, 0x33875a, 0x9acd53, 0x5aa95d])
        park.add(
          leaf,
          c,
          x + u * (k === 2 ? 0.4 : 1.65) + next() - 0.5,
          height + (k === 2 ? 1 : 0) + next() - 0.6,
          z + v * 1.56 + next() - 0.5,
          r,
          r * 0.79,
          r,
          a,
        )
      }
    }
    // 남측은 나무마다, 나머지는 세 그루마다 덤불을 둔다.
    const bushes = i < south ? (z < -3 ? 50 : 0) : i % 3 ? 0 : 26
    if (bushes)
      for (let j = 0; j < bushes; j++) {
        const u = x + (next() - 0.5) * 3,
          v = z + (next() - 0.5) * 2
        details.add(leaf, pick([0x428349, 0x6ba845, 0x96bd43]), u, 0.1, v, 0.22, 0.18 + next() * 0.2, 0.2)
        details.add(leaf, pick([0xffc657, 0xfff6d6, 0xff83ab]), u, 0.35, v, 0.073, 0.05, 0.073)
        ends.push(details.positions.length / 3)
      }
  })
  if (here([-20, -20]))
    for (let j = 0; j < 560; j++) {
      const x = next() * 50 - 45,
        z = -14 + next() * 20 - 10
      details.add(leaf, pick([0xff92a8, 0xffd3cd, 0xffe8de]), x, 0.061, z, 0.038, 0.006, 0.023, next() * 6)
      ends.push(details.positions.length / 3)
    }
  if (!park.positions.length && !details.positions.length) return () => {}
  const lease = materials.acquire(vertexColors)
  const meshes: T.Mesh[] = []
  let unsubscribe: (() => void) | undefined
  let removed = false
  function remove() {
    if (removed) return
    removed = true
    unsubscribe?.()
    for (const mesh of meshes) {
      scene.remove(mesh)
      mesh.geometry.dispose()
    }
    lease.release()
  }
  try {
    if (park.positions.length) meshes.push(park.finish(scene, true, lease.material))
    if (details.positions.length) {
      const detailMesh = details.finish(scene, false, lease.material)
      meshes.push(detailMesh)
      unsubscribe = onDensity(densityFilter(detailMesh.geometry, ends))
    }
    return remove
  } catch (error) {
    remove()
    throw error
  }
}

// 풀과 붙어 있는 꽃은 같은 묶음이다. 기존 난수 순서를 보존하고
// 고정된 순위에 따라 그리는 인덱스만 바꿔 구역 출입 시에도 같은 꽃이 남게 한다.
export function densityFilter(geometry: T.BufferGeometry, ends: number[]) {
  const count = geometry.getAttribute('position').count
  const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
  const buffer = new T.BufferAttribute(indices, 1).setUsage(T.DynamicDrawUsage)
  geometry.setIndex(buffer)
  return (percent: number) => {
    let n = 0,
      first = 0
    for (let group = 0; group < ends.length; group++) {
      const end = ends[group]
      if ((group * 37 + 17) % 100 < percent) {
        for (let i = first; i < end; i++) indices[n++] = i
      }
      first = end
    }
    buffer.needsUpdate = true
    geometry.setDrawRange(0, n)
  }
}
