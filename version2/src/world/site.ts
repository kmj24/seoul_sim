import { ShapeUtils, Vector2 } from 'three'
import { type Group, type Solid, Walker, skin } from '../systems/Walker'
import { radius } from '../systems/physics/physics'
import { dry, shoreWalls } from './lake'
import { planted, type Bench } from './planting'
import { gapTo, inside, type Pair } from './shape'
import { tower, towerHeight, towerRing } from './tower'
import { bottom, bounds, id, left, locate, right, top, type ZoneId, type Point } from './zones'
import { floor, ground, type Terrain } from './terrain'
import context from './data/context.json'
import east from './east/context.json'

export type { Pair }
export type Building = { osm: number; height: number; ring: Pair[] }
export type Tile = { id: ZoneId; buildings: Building[] }
// 남측 산책로의 코스와 접점은 이 번호를 기준으로 저장돼 있어 따로 둔다.
export const bank = context.bank as Pair[]
export { tower, towerRing }
export const roads = context.roads as { width: number; line: Pair[] }[]
export const streets = east.roads as { id: number; width: number; line: Pair[] }[]
export const buildings = east.buildings as Building[]
export const spawn = { x: -29, z: -14.3, yaw: -12 }
// 안내원의 자리. 보행로와 겹치지 않도록 중심에서 비켜 세운다.
export const hostPoints = {
  // 동호 출발점 왼쪽
  daon: { x: -30.65, z: -16.35 },
  // 산책로에서 타워 동문으로 갈라지는 곳
  maru: { x: 31.1, z: -372.3 },
}
export type HostId = keyof typeof hostPoints
export const trialSpawn = { x: -10, z: -14, yaw: 180 }
export function startPoint(mode: Terrain) {
  return mode === 'grade' ? trialSpawn : spawn
}
// 앞의 목록은 남측에 직접 배치한 것이고 나머지는 planting.ts가 산책로를 따라 놓는다.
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
  ...planted.trees,
]
export const benches: Bench[] = [
  ...[
    [-34, -17.7],
    [-16, -19.1],
    [-1, -20.8],
    [17, -22.3],
    [37, -24.4],
  ].map(([x, z]) => ({ x, z, yaw: 0.084 })),
  ...planted.benches,
]
export const lamps: Pair[] = [
  [-42, -18],
  [-24, -19.6],
  [-8, -20.8],
  [10, -22.4],
  [29, -24],
  [46, -27],
  ...planted.lamps,
]
// 남측 물가의 Z 좌표. 전망과 소품 위치를 검사할 때 쓴다. 보행 판정은 lake.ts가 맡는다.
export function shore(x: number) {
  for (let i = 1; i < bank.length; i++) {
    const [a, b] = bank[i - 1],
      [c, d] = bank[i]
    if (x <= c) return b + ((d - b) * (x - a)) / (c - a)
  }
  return -Infinity
}

const box = (
  mode: Terrain,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  yaw = 0,
  ignoreCamera = false,
): Solid => ({ x, z, w, d, h, y: ground(mode, z) + h / 2, yaw, ignoreCamera })

// 오목한 건물은 볼록 껍질로 감싸면 바깥 길까지 막는다. 삼각기둥으로 나눈다.
function hulls(ring: Pair[]) {
  let turn = 0
  const convex = ring.every(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length],
      [c, d] = ring[(i + 2) % ring.length]
    const side = (a - x) * (d - b) - (b - z) * (c - a)
    if (Math.abs(side) < 1e-6) return true
    turn ||= Math.sign(side)
    return Math.sign(side) === turn
  })
  if (convex) return [ring]
  return ShapeUtils.triangulateShape(
    ring.map(([x, z]) => new Vector2(x, z)),
    [],
  ).map((face) => face.map((i) => ring[i]))
}

// 걷는 위치와 관계없이 유지하는 바깥 경계, 물가, 다리 난간과 타워
export function fixedSolids(mode: Terrain): Solid[] {
  const x = (left + right) / 2,
    z = (top + bottom) / 2,
    width = right - left + 2,
    depth = bottom - top + 2
  const wall = (x: number, z: number, w: number, d: number) => box(mode, x, z, w, d, 4, 0, true)
  return [
    wall(left - 0.5, z, 1, depth),
    wall(right + 0.5, z, 1, depth),
    wall(x, top - 0.5, width, 1),
    wall(x, bottom + 0.5, width, 1),
    ...shoreWalls({ left, top, right, bottom }).map((w) =>
      box(mode, w.x, w.z, w.length, w.depth, 3, w.yaw, true),
    ),
    { x: 0, y: ground(mode, tower[1]), z: 0, w: 0, d: 0, h: towerHeight, hull: towerRing },
  ]
}

function props(mode: Terrain): [Pair, Solid][] {
  const list: [Pair, Solid][] = []
  const add = ([x, z]: Pair, ...rest: [number, number, number, number?, boolean?]) =>
    list.push([[x, z], box(mode, x, z, ...rest)])
  for (const p of trees) add(p, 0.44, 0.44, 4, 0, true)
  for (const { x, z, yaw } of benches) add([x, z], 2.6, 0.72, 0.94, yaw)
  for (const p of lamps) add(p, 0.24, 0.24, 3.5, 0, true)
  if (mode === 'flat') for (const { x, z } of Object.values(hostPoints)) add([x, z], 0.64, 0.64, 1.83)
  return list
}
// 칸마다 전체 소품을 다시 훑지 않도록 한 번만 나눠 둔다.
const sorted = new Map<Terrain, Map<ZoneId, Solid[]>>()
function propsIn(zone: ZoneId, mode: Terrain) {
  if (!sorted.has(mode)) {
    const zones = new Map<ZoneId, Solid[]>()
    for (const [p, solid] of props(mode)) {
      const key = zoneOf(p)
      if (!zones.has(key)) zones.set(key, [])
      zones.get(key)!.push(solid)
    }
    sorted.set(mode, zones)
  }
  return sorted.get(mode)!.get(zone) ?? []
}
export function zoneOf([x, z]: Pair) {
  const { column, row } = locate({ x, z })
  return id(column, row)
}
const walls = (tile: Tile, mode: Terrain): Solid[] =>
  tile.buildings.flatMap(({ ring, height }) =>
    hulls(ring).map((hull) => ({ x: 0, y: ground(mode, ring[0][1]), z: 0, w: 0, d: 0, h: height, hull })),
  )
// 한 칸에 속한 건물과 소품. 칸 경계에는 벽을 만들지 않는다.
export function zoneSolids(zone: ZoneId, tile: Tile, mode: Terrain) {
  return [...walls(tile, mode), ...propsIn(zone, mode)]
}
// 준비되지 않은 칸을 채우는 벽
export function gateSolid(zone: ZoneId): Solid {
  const { x, z, size } = bounds(zone)
  return { x, y: 0, z, w: size, d: size, h: 12, ignoreCamera: true }
}
export function edgeGap(p: Point, zone: ZoneId) {
  const { x, z, size } = bounds(zone)
  return Math.hypot(Math.max(0, Math.abs(p.x - x) - size / 2), Math.max(0, Math.abs(p.z - z) - size / 2))
}
// 구역을 나누지 않고 한 번에 만든다. 불러오기와 무관한 검사에서 쓴다.
export function blocks(tiles: Tile[], mode: Terrain = 'flat') {
  return [...fixedSolids(mode), ...props(mode).map(([, solid]) => solid), ...tiles.flatMap((t) => walls(t, mode))]
}

const nearHull = (p: Point, ring: Pair[]) => inside(p, ring) || gapTo(p, ring, true) < radius
// 전체 보행 범위의 바깥 경계까지 남은 거리
export const outerGap = ({ x, z }: Point) => Math.min(x - left, right - x, z - top, bottom - z)
export function safe(p: Point, solids: readonly Solid[]) {
  if (
    ![p.x, p.z].every(Number.isFinite) ||
    outerGap(p) < 0.6 ||
    !dry(p)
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
  // 지금 물리 월드에 있는 장애물. 저장 위치도 같은 목록으로 검사한다.
  readonly live: Solid[]
  constructor(
    solids: Solid[],
    at: Point,
    readonly mode: Terrain = 'flat',
  ) {
    const live = [...solids]
    super([floor(mode), ...solids], (p, i) => i === 0 && safe(p, live), {
      ...at,
      y: ground(mode, at.z) + skin,
    })
    this.live = live
  }
  attach(blocks: Solid[]) {
    this.live.push(...blocks)
    return super.attach(blocks)
  }
  detach(group: Group) {
    for (const block of group.blocks) this.live.splice(this.live.indexOf(block), 1)
    super.detach(group)
  }
  start(point: Point) {
    this.place({ x: point.x, y: ground(this.mode, point.z) + skin, z: point.z })
  }
  reset() {
    this.start(startPoint(this.mode))
  }
}
