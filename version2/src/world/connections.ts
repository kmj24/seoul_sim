import { roads, type Pair } from './site'
import { extent } from './terrain'

// 이 추출본을 만든 변환기의 너비 코드. 도로 폭을 현장에서 측정한 값은 아니다.
function kind(width: number) {
  if (width === 2.5) return 'foot'
  if (width === 3) return 'cycle'
  return 'street'
}

type Segment = { a: Pair; b: Pair; road: number; kind: ReturnType<typeof kind> }
const segments: Segment[] = roads.flatMap(({ line, width }, road) =>
  line.slice(1).map<Segment>((b, i) => ({ a: line[i], b, road, kind: kind(width) })),
)
const inside = ([x, z]: Pair) => Math.max(Math.abs(x), Math.abs(z)) <= extent
const sub = (a: Pair, b: Pair): Pair => [a[0] - b[0], a[1] - b[1]]
const cross = (a: Pair, b: Pair) => a[0] * b[1] - a[1] * b[0]
const at = ({ a, b }: Segment, t: number): Pair => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]

// 단순화한 중심선의 교차와, 다른 선분 바로 앞에서 끝나는 T자 접점을 찾는다.
function contact(s: Segment, t: Segment) {
  const u = sub(s.b, s.a),
    v = sub(t.b, t.a),
    delta = sub(t.a, s.a)
  const det = cross(u, v)
  if (det !== 0) {
    const i = cross(delta, v) / det,
      j = cross(delta, u) / det
    if (i >= 0 && i <= 1 && j >= 0 && j <= 1) return { point: at(s, i), gap: 0 }
  }
  for (const [first, second] of [
    [s, t],
    [t, s],
  ]) {
    const [dx, dz] = sub(second.b, second.a)
    for (const p of [first.a, first.b]) {
      if (!inside(p)) continue
      const [x, z] = sub(p, second.a)
      const k = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz)))
      const point = at(second, k)
      const gap = Math.hypot(...sub(p, point))
      if (gap <= 0.1) return { point, gap }
    }
  }
}

// 중앙선이 만나도 횡단보도, 통행 권한이나 실제 단차는 판정할 수 없다.
export const connections = segments.flatMap((s, i) =>
  segments.slice(i + 1).flatMap((t) => {
    if (s.road === t.road || (s.kind === 'street' && t.kind === 'street')) return []
    const hit = contact(s, t)
    if (!hit || !inside(hit.point)) return []
    return [{ ...hit, s, t, street: s.kind === 'street' || t.kind === 'street' }]
  }),
)
