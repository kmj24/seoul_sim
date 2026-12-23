import data from './east/water.json'
import type { Point } from './zones'

type Pair = [number, number]
// 첫 고리는 동호와 서호를 잇는 외곽선이고 나머지는 서호의 섬이다.
export const rings = data.lake as Pair[][]
type Edge = { a: Pair; b: Pair }
const edges: Edge[] = rings.flatMap((ring) => ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] })))

// 서쪽 수로의 다리. 위치는 산책로 중심선이고 폭은 추정값이다.
const { from, to, width } = data.bridge
export const bridge = {
  from: from as Pair,
  to: to as Pair,
  width,
  length: Math.hypot(to[0] - from[0], to[1] - from[1]),
}
const ux = (bridge.to[0] - bridge.from[0]) / bridge.length,
  uz = (bridge.to[1] - bridge.from[1]) / bridge.length
// 다리를 따라간 거리와 중심선에서 벗어난 거리
function along(x: number, z: number): Pair {
  const dx = x - bridge.from[0],
    dz = z - bridge.from[1]
  return [dx * ux + dz * uz, dz * ux - dx * uz]
}

export function inWater({ x, z }: Point) {
  let hit = false
  for (const {
    a: [ax, az],
    b: [bx, bz],
  } of edges)
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) hit = !hit
  return hit
}
// 물가까지의 최단 거리. 방향과 관계없이 모든 호안에 쓴다.
export function shoreDistance({ x, z }: Point) {
  let best = Infinity
  for (const {
    a: [ax, az],
    b: [bx, bz],
  } of edges) {
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return best
}

const rail = 0.2
// 물가에서 0.77m 안쪽이나 다리의 난간 옆은 다시 시작할 위치로 저장하지 않는다.
export function dry(p: Point) {
  const [u, v] = along(p.x, p.z)
  if (u >= 0 && u <= bridge.length && Math.abs(v) <= width / 2) return Math.abs(v) <= width / 2 - rail / 2 - 0.4
  return !inWater(p) && shoreDistance(p) >= 0.77
}

export type Wall = { x: number; z: number; length: number; depth: number; yaw: number }
function wall([x, z]: Pair, [a, b]: Pair, depth: number): Wall {
  return {
    x: (x + a) / 2,
    z: (z + b) / 2,
    length: Math.hypot(a - x, b - z) + 0.15,
    depth,
    yaw: -Math.atan2(b - z, a - x),
  }
}

// 선분에서 다리 상판과 겹치는 구간의 비율을 구한다.
function opening({ a, b }: Edge): Pair | null {
  const p = along(...a),
    q = along(...b)
  let start = 0,
    end = 1
  for (const [s, e, low, high] of [
    [p[0], q[0], 0, bridge.length],
    [p[1], q[1], -width / 2, width / 2],
  ]) {
    if (s === e) {
      if (s < low || s > high) return null
      continue
    }
    const t = [(low - s) / (e - s), (high - s) / (e - s)].sort((m, n) => m - n)
    start = Math.max(start, t[0])
    end = Math.min(end, t[1])
  }
  return start < end ? [start, end] : null
}

// 호안을 따라 벽을 세우고 다리 입구만 연다. 다리 양옆은 난간으로 막는다.
export function shoreWalls(area?: { left: number; top: number; right: number; bottom: number }) {
  const lines: [Pair, Pair, number][] = []
  for (const edge of edges) {
    const { a, b } = edge
    const at = (t: number): Pair => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const gap = opening(edge)
    if (!gap) lines.push([a, b, 0.25])
    else {
      if (gap[0] > 0) lines.push([a, at(gap[0]), 0.25])
      if (gap[1] < 1) lines.push([at(gap[1]), b, 0.25])
    }
  }
  for (const side of [-1, 1]) {
    const shift = ([x, z]: Pair): Pair => [x - (uz * side * width) / 2, z + (ux * side * width) / 2]
    lines.push([shift(bridge.from), shift(bridge.to), rail])
  }
  return lines
    .filter(
      ([a, b]) =>
        !area ||
        (Math.min(a[0], b[0]) <= area.right &&
          Math.max(a[0], b[0]) >= area.left &&
          Math.min(a[1], b[1]) <= area.bottom &&
          Math.max(a[1], b[1]) >= area.top),
    )
    .map((line) => wall(...line))
}
