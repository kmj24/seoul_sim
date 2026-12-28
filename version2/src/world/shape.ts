import type { Point } from './zones'

export type Pair = [number, number]
// 선분들까지의 최단 거리. 닫힌 외곽선은 closed로 마지막과 처음을 잇는다.
export function gapTo({ x, z }: Point, line: Pair[], closed = false) {
  let best = Infinity
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const [a, b] = line[(i || line.length) - 1],
      [c, d] = line[i]
    const dx = c - a,
      dz = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
    best = Math.min(best, Math.hypot(x - a - t * dx, z - b - t * dz))
  }
  return best
}
export function inside({ x, z }: Point, ring: Pair[]) {
  let hit = false
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length]
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) hit = !hit
  })
  return hit
}
