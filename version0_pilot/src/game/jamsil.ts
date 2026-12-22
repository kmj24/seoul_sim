import { map, type Pair, type Rings } from '../engine/geography'
import { dt, radius } from '../systems/physics/physics'
import { speeds } from '../systems/Walker'

// 지도 데이터는 회전된 동일한 XZ 축을 쓴다. 위치와 이동량은 m로 계산한다.
const unit = map.unitMeters
const [west, north, east, south] = map.bounds.map(v => v * unit)
const [tx, tz] = map.places[1].map(v => v * unit)
export const destinations = [
  { name: '석촌호수 남측', x: 100, z: -501, yaw: 2 },
  { name: '석촌역', x: 0, z: 0, yaw: 0 },
  { name: '롯데월드타워 앞', x: -34, z: -825, yaw: -60 },
  { name: '잠실역', x: -66, z: -1072, yaw: 0 },
  { name: '잠실대교 남단', x: -61.8, z: -1680, yaw: 0 },
  { name: '잠실대교 북단', x: -61.8, z: -3210, yaw: 180 },
]

const cell = 50
const key = (x: number, z: number) => Math.floor(x / cell) + Math.floor(z / cell) * 128
type Test = (x: number, z: number) => boolean
// 외곽선과 안쪽 섬을 짝홀 규칙으로 구분하고 벽에서 캡슐 반경만큼 띄운다.
export function touches(rings: Rings, x: number, z: number) {
  let inside = false
  for (const ring of rings) {
    let [a, b] = ring[ring.length - 1]
    for (const [c, d] of ring) {
      const dx = c - a, dz = d - b
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
      if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 <= radius ** 2) return true
      if ((b > z) !== (d > z) && x < a + (z - b) * dx / dz) inside = !inside
      a = c
      b = d
    }
  }
  return inside
}

function obstacles() {
  const cells = new Map<number, Test[]>()
  function add(x: number, z: number, w: number, h: number, test: Test) {
    for (let a = Math.floor(x / cell); a <= Math.floor((x + w) / cell); a++)
      for (let b = Math.floor(z / cell); b <= Math.floor((z + h) / cell); b++) {
        const id = a + b * 128
        if (!cells.has(id)) cells.set(id, [])
        cells.get(id)!.push(test)
      }
  }
  const meters = (rings: Rings) => rings.map(r => r.map(([x, z]): Pair => [x * unit, z * unit]))
  for (const [, footprint] of map.buildings) {
    const rings = meters(footprint)
    const xs = rings[0].map(p => p[0]), zs = rings[0].map(p => p[1])
    const left = Math.min(...xs) - radius, top = Math.min(...zs) - radius
    const right = Math.max(...xs) + radius, bottom = Math.max(...zs) + radius
    add(left, top, right - left, bottom - top, (x, z) =>
      x >= left && x <= right && z >= top && z <= bottom && touches(rings, x, z))
  }
  for (const [a, b] of map.trees) {
    const x = a * unit, z = b * unit, r = radius + 0.24
    add(x - r, z - r, r * 2, r * 2, (u, v) => (u - x) ** 2 + (v - z) ** 2 < r * r)
  }
  return cells
}
const cells = obstacles()
const water = map.water.map(rings => rings.map(r => r.map(([x, z]): Pair => [x * unit, z * unit])))

// 관찰 모형의 상판과 양쪽 112m 경사로에 맞춘다. 난간 옆에서 상판으로 순간이동할 수 없다.
export function deckHeight(x: number, z: number) {
  if (Math.abs(x + 61.8) > 18.5) return 0
  return 26.85 * Math.max(0, Math.min(1, (-1687 - z) / 112, (z + 3205) / 112))
}
export function blocked(x: number, z: number) {
  if (x <= west + radius || z <= north + radius || x >= east - radius || z >= south - radius) return true
  if (z < -1687 && z > -3205 && Math.abs(x + 61.8) <= 22.5) return Math.abs(x + 61.8) > 18.5
  return (x - tx) ** 2 + (z - tz) ** 2 < (66 + radius) ** 2 ||
    !!cells.get(key(x, z))?.some(hit => hit(x, z)) || water.some(rings => touches(rings, x, z))
}

export class JamsilWalk {
  x = 0
  z = 0
  distance = 0
  private remainder = 0
  constructor(index = 0) { this.go(index) }
  go(index: number) {
    const { x, z } = destinations[index]
    this.x = x
    this.z = z
    this.remainder = this.distance = 0
  }
  advance(seconds: number, dir: { x: number; z: number }, step: (distance: number) => void) {
    this.remainder += Math.min(seconds, 8 * dt)
    while (this.remainder + 1e-9 >= dt) {
      this.remainder -= dt
      const x = this.x, z = this.z
      const u = x + dir.x * speeds.run * dt, v = z + dir.z * speeds.run * dt
      if (!blocked(u, v)) { this.x = u; this.z = v }
      else if (u !== x && !blocked(u, z)) this.x = u
      else if (v !== z && !blocked(x, v)) this.z = v
      const moved = Math.hypot(this.x - x, this.z - z)
      this.distance += moved
      step(moved)
    }
  }
}
