import context from './east/context.json'
import routes from './east/routes.json'
import { bridge, inWater, shoreDistance } from './lake'
import { gapTo, inside, type Pair } from './shape'
import { approach, plazaRing } from './tower'
import { bottom, left, right, top, type Point } from './zones'

export type Bench = { x: number; z: number; yaw: number }

// 남측 100m 구역은 M0에서 직접 배치했다. 코스와 전망이 여기에 맞춰져 있어 건드리지 않는다.
const kept = ({ x, z }: Point) => Math.abs(x) < 53 && z > -53
const roads = context.roads.map(({ width, line }) => ({
  line: line as Pair[],
  // 산책로와 자전거도로 포장은 화면에서 1.35배 넓게 그린다.
  half: (width <= 3 ? width * 1.35 : width) / 2,
}))
const buildings = context.buildings.map(({ ring }) => ring as Pair[])

// 같은 자리에는 언제나 같은 값이 나온다. 새로고침해도 나무가 움직이지 않는다.
export function noise(n: number) {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

// 길, 물, 건물, 타워와 지도 끝에서 필요한 만큼 떨어져 있는지
function open(p: Point, radius: number, wall: number) {
  if (kept(p) || Math.min(p.x - left, right - p.x, p.z - top, bottom - p.z) < 3) return false
  if (inWater(p) || shoreDistance(p) < 1.5 + radius) return false
  if (gapTo(p, [bridge.from, bridge.to]) < 5) return false
  // 타워 광장과 동문으로 가는 길은 비워 둔다.
  if (inside(p, plazaRing) || gapTo(p, plazaRing, true) < 1 || gapTo(p, approach) < 4.5) return false
  if (roads.some(({ line, half }) => gapTo(p, line) < half + radius + 0.35)) return false
  return !buildings.some((ring) => inside(p, ring) || gapTo(p, ring, true) < wall)
}

type Spot = Point & { nx: number; nz: number }
// 경로를 일정한 간격으로 지나며 길의 옆 방향을 함께 돌려준다.
function* along(line: Pair[], step: number, start: number): Generator<Spot> {
  let next = start,
    passed = 0
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, d] = line[i]
    const length = Math.hypot(c - a, d - b)
    for (; next <= passed + length; next += step) {
      const t = (next - passed) / length
      yield { x: a + (c - a) * t, z: b + (d - b) * t, nx: (d - b) / length, nz: (a - c) / length }
    }
    passed += length
  }
}

function plant() {
  const benches: Bench[] = [],
    lamps: Pair[] = [],
    trees: Pair[] = []
  const used: (Point & { radius: number })[] = []
  const place = (p: Point, radius: number, wall: number) => {
    if (!open(p, radius, wall)) return false
    if (used.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < radius + q.radius)) return false
    used.push({ ...p, radius })
    return true
  }
  const paths = [routes.loop.line, routes.tower.line] as Pair[][]
  const half = (2.5 * 1.35) / 2
  for (const line of paths) {
    // 벤치는 육지 쪽에 두고 길과 호수를 바라보게 한다.
    for (const { x, z, nx, nz } of along(line, 42, 18)) {
      const near = (s: number) => shoreDistance({ x: x + nx * s * 3, z: z + nz * s * 3 })
      const first = near(1) > near(-1) ? 1 : -1
      for (const side of [first, -first]) {
        const p = { x: x + nx * side * (half + 1.75), z: z + nz * side * (half + 1.75) }
        if (!place(p, 1.36, 2)) continue
        benches.push({ ...p, yaw: Math.atan2(nx * side, nz * side) })
        break
      }
    }
    for (const { x, z, nx, nz } of along(line, 24, 7)) {
      for (const side of [1, -1]) {
        const p = { x: x + nx * side * (half + 0.75), z: z + nz * side * (half + 0.75) }
        if (!place(p, 0.3, 1.5)) continue
        lamps.push([p.x, p.z])
        break
      }
    }
  }
  // 나무끼리는 6m 이상 띄운다. 벤치와 가로등 바로 옆도 비운다.
  const tree = (p: Point) => {
    if (trees.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 6)) return
    if (place(p, 0.7, 4)) trees.push([p.x, p.z])
  }
  let n = 0
  for (const line of paths)
    for (const { x, z, nx, nz } of along(line, 10, 4))
      for (const side of [1, -1]) {
        const away = half + 1.5 + noise(++n) * 3
        const shift = (noise(n + 0.5) - 0.5) * 5
        tree({ x: x + nx * side * away - nz * shift, z: z + nz * side * away + nx * shift })
      }
  // 산책로에서 40m 안쪽의 빈 잔디를 듬성듬성 채운다.
  for (let x = left + 8; x < right; x += 15)
    for (let z = top + 8; z < bottom; z += 15) {
      const p = { x: x + (noise(++n) - 0.5) * 9, z: z + (noise(n + 0.5) - 0.5) * 9 }
      if (noise(n + 0.25) < 0.75 && paths.some((line) => gapTo(p, line) < 40)) tree(p)
    }
  const round = (v: number) => Math.round(v * 100) / 100
  return {
    benches: benches.map(({ x, z, yaw }) => ({ x: round(x), z: round(z), yaw })),
    lamps: lamps.map(([x, z]): Pair => [round(x), round(z)]),
    trees: trees.map(([x, z]): Pair => [round(x), round(z)]),
  }
}
export const planted = plant()
