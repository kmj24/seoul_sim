import { type Solid, Walker, skin } from '../systems/Walker'
import { radius } from '../systems/physics/physics'
import { ZoneManager, plan, type ZoneId, type Point } from './zones'
import { extent, floor, ground, type Terrain } from './terrain'
import context from './data/context.json'

export type Pair = [number, number]
export type Building = { osm: number; height: number; ring: Pair[] }
export type Tile = { id: ZoneId; land: Pair[]; buildings: Building[] }
export const bank = context.bank as Pair[]
export const tower = context.tower as Pair
export const roads = context.roads as { width: number; line: Pair[] }[]
export const spawn = { x: -29, z: -14.3, yaw: -12 }
// 동호 출발점 왼쪽. 보행로와 겹치지 않도록 중심에서 비켜 세운다.
export const hostPoint = { x: -30.65, z: -16.35 }
export const trialSpawn = { x: -10, z: -14, yaw: 180 }
export function startPoint(mode: Terrain) {
  return mode === 'grade' ? trialSpawn : spawn
}
export const trees: Pair[] = [
  [-41, -15],
  [-36, -18.4],
  [-21, -16.2],
  [-13, -18],
  [-6, -15],
  [4, -18],
  [14, -19],
  [23, -20],
  [34, -23],
  [45, -25],
  [-44, -15],
  [-39, -7],
  [-31, -6],
  [-24, -5],
  [-14, -7],
  [-3, -9],
  [7, -10],
  [18, -10],
  [31, -15],
  [44, -14],
  [-43, 9],
  [-31, 5],
  [-13, 4],
  [5, -0.6],
  [20, -6],
  [33, -5],
  [43, -3],
  [-36, 25],
  [-21, 31],
  [10, 26],
  [26, 29],
]
export const benches: Pair[] = [
  [-34, -17.7],
  [-16, -19.1],
  [-1, -20.8],
  [17, -22.3],
  [37, -24.4],
]
export const lamps: Pair[] = [
  [-42, -18],
  [-24, -19.6],
  [-8, -20.8],
  [10, -22.4],
  [29, -24],
  [46, -27],
]
export function shore(x: number) {
  for (let i = 1; i < bank.length; i++) {
    const [a, b] = bank[i - 1],
      [c, d] = bank[i]
    if (x <= c) return b + ((d - b) * (x - a)) / (c - a)
  }
  return -Infinity
}

const loaders = import.meta.glob<Tile>('./data/tile-*.json', { import: 'default' })

// 네 구역을 가까운 순으로 요청한다. 모두 준비된 시점에만 하나의 물리 월드에 연결한다.
export function loadSite(signal: AbortSignal) {
  return new Promise<{ tiles: Tile[]; dispose(): void }>((resolve, reject) => {
    const tiles = new Map<ZoneId, Tile>()
    const manager = new ZoneManager<Tile, Tile>(
      {
        async fetch(zone) {
          const tile = await loaders['./data/tile-' + zone.replace(',', '-') + '.json']()
          if (tile.id !== zone) throw Error('구역 ID 불일치')
          return tile
        },
        build(zone, _, tile) {
          tiles.set(zone, tile)
          return tile
        },
        release(zone) {
          tiles.delete(zone)
        },
      },
      () => {
        if (signal.aborted) return
        if (manager.counters.failed) {
          dispose()
          reject(Error('호수 구역을 읽을 수 없습니다.'))
        } else if (manager.settled() && tiles.size === 4) {
          resolve({ tiles: [...tiles.values()], dispose })
        }
      },
    )
    function dispose() {
      signal.removeEventListener('abort', abort)
      manager.dispose()
    }
    function abort() {
      dispose()
      reject(new DOMException('장면 종료', 'AbortError'))
    }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort, { once: true })
    manager.update(plan(spawn))
  })
}

export function blocks(tiles: Tile[], mode: Terrain = 'flat') {
  const solids: Solid[] = []
  const box = (x: number, z: number, w: number, d: number, h: number, yaw = 0, ignoreCamera = false) =>
    solids.push({ x, z, w, d, h, y: ground(mode, z) + h / 2, yaw, ignoreCamera })
  // 50m 격자의 내부 경계에는 벽을 만들지 않는다.
  for (const sign of [-1, 1]) {
    box(sign * 50.5, 0, 1, 102, 4, 0, true)
    box(0, sign * 50.5, 102, 1, 4, 0, true)
  }
  for (let i = 1; i < bank.length; i++) {
    const [x, z] = bank[i - 1],
      [a, b] = bank[i]
    if (x > extent || a < -extent) continue
    box((x + a) / 2, (z + b) / 2, Math.hypot(a - x, b - z) + 0.15, 0.25, 3, -Math.atan2(b - z, a - x), true)
  }
  for (const tile of tiles)
    for (const building of tile.buildings)
      solids.push({
        x: 0,
        y: ground(mode, building.ring[0][1]),
        z: 0,
        w: 0,
        d: 0,
        h: building.height,
        hull: building.ring,
      })
  for (const [x, z] of trees) box(x, z, 0.44, 0.44, 4, 0, true)
  for (const [x, z] of benches) box(x, z, 2.6, 0.72, 0.94, 0.084)
  for (const [x, z] of lamps) box(x, z, 0.24, 0.24, 3.5, 0, true)
  if (mode === 'flat') box(hostPoint.x, hostPoint.z, 0.64, 0.64, 1.83)
  return solids
}

function nearHull(p: Point, ring: Pair[]) {
  let inside = false
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i],
      [a, b] = ring[(i + 1) % ring.length]
    const dx = a - x,
      dz = b - z
    const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1)))
    if (Math.hypot(p.x - x - t * dx, p.z - z - t * dz) < radius) return true
    if (z > p.z !== b > p.z && p.x < x + ((p.z - z) * dx) / dz) inside = !inside
  }
  return inside
}
export function safe(p: Point, solids: Solid[]) {
  if (
    ![p.x, p.z].every(Number.isFinite) ||
    Math.max(Math.abs(p.x), Math.abs(p.z)) > 49.4 ||
    p.z < shore(p.x) + 0.8
  )
    return false
  return !solids.some((s) => {
    if (s.hull) return nearHull(p, s.hull)
    const dx = p.x - s.x,
      dz = p.z - s.z,
      a = s.yaw ?? 0
    const u = dx * Math.cos(a) - dz * Math.sin(a),
      v = dx * Math.sin(a) + dz * Math.cos(a)
    return Math.hypot(Math.max(0, Math.abs(u) - s.w / 2), Math.max(0, Math.abs(v) - s.d / 2)) < radius
  })
}

export class ParkWalker extends Walker {
  constructor(
    solids: Solid[],
    at: Point,
    private mode: Terrain = 'flat',
  ) {
    super([floor(mode), ...solids], (p, i) => i === 0 && safe(p, solids), {
      ...at,
      y: ground(mode, at.z) + skin,
    })
  }
  reset() {
    const point = startPoint(this.mode)
    this.place({ ...point, y: ground(this.mode, point.z) + skin })
  }
}
