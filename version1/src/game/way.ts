import routes from '../world/east/routes.json'
import { approach } from '../world/tower'
import type { Pair } from '../world/shape'
import type { Point } from '../world/zones'

// 한 바퀴 산책로, 타워 쪽 길과 동문 앞 포장을 이은 길 그래프. 멀리서 출발점을 찾아갈 때만 쓴다.
const nodes: Pair[] = []
const edges: [number, number][] = []
const node = ([x, z]: Pair) => {
  const found = nodes.findIndex(([a, b]) => a === x && b === z)
  return found < 0 ? nodes.push([x, z]) - 1 : found
}
for (const line of [routes.loop.line, [...routes.tower.line, ...approach]] as Pair[][])
  for (let i = 1; i < line.length; i++) edges.push([node(line[i - 1]), node(line[i])])

const gap = (a: Pair, b: Pair) => Math.hypot(a[0] - b[0], a[1] - b[1])
// 모든 꼭짓점 사이의 거리와 처음 들를 꼭짓점을 한 번만 구한다. 꼭짓점은 40개가 안 된다.
const far = nodes.map((_, i) => nodes.map((_, j) => (i === j ? 0 : Infinity)))
const first = nodes.map(() => nodes.map((_, j) => j))
for (const [a, b] of edges) far[a][b] = far[b][a] = gap(nodes[a], nodes[b])
for (const k of nodes.keys())
  for (const i of nodes.keys())
    for (const j of nodes.keys())
      if (far[i][k] + far[k][j] < far[i][j]) {
        far[i][j] = far[i][k] + far[k][j]
        first[i][j] = first[i][k]
      }

// 가장 가까운 길 위의 점
function foot([x, z]: Pair) {
  let best = { at: nodes[0], edge: edges[0], d: Infinity }
  for (const edge of edges) {
    const [[a, b], [c, d]] = edge.map((i) => nodes[i])
    const t = ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)
    const u = Math.max(0, Math.min(1, t))
    const at: Pair = [a + (c - a) * u, b + (d - b) * u]
    if (gap(at, [x, z]) < best.d) best = { at, edge, d: gap(at, [x, z]) }
  }
  return best
}

// p에서 길로 들어가 target까지 가는 가장 짧은 경로. 첫 점은 p다.
export function wayTo(p: Point, target: Pair) {
  const here: Pair = [p.x, p.z]
  const a = foot(here),
    b = foot(target)
  let middle: Pair[] = [],
    best = a.edge === b.edge ? gap(a.at, b.at) : Infinity
  if (a.edge !== b.edge)
    for (const i of a.edge)
      for (const j of b.edge) {
        const length = gap(a.at, nodes[i]) + far[i][j] + gap(nodes[j], b.at)
        if (length >= best) continue
        best = length
        middle = [nodes[i]]
        for (let k = i; k !== j; ) middle.push(nodes[(k = first[k][j])])
      }
  return { points: [here, a.at, ...middle, b.at, target], meters: a.d + best + b.d }
}
