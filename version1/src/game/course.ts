import { connections } from '../world/connections'
import { roads, spawn, type Pair } from '../world/site'
import type { Point } from '../world/zones'

const distance = (a: Pair, b: Pair) => Math.hypot(a[0] - b[0], a[1] - b[1])

// D02에서 확인한 산책로 합류점부터 호숫가 중심선을 따라 X=40m까지 걷는다.
// 원본이 바뀌어 합류점을 찾지 못하면 코스만 숨긴다.
function makeCourse() {
  const junction = connections.find((c) => c.s.road === 0 && c.t.road === 3 && !c.street)
  if (!junction) return []
  const line = roads[junction.t.road].line
  const turn = line.indexOf(junction.t.b)
  const [x, z] = line[turn],
    end = line[turn + 1]
  if (!end || x >= 40 || end[0] < 40) return []
  const finish: Pair = [40, z + ((end[1] - z) * (40 - x)) / (end[0] - x)]
  const corners: Pair[] = [[spawn.x, spawn.z], junction.point, line[turn], finish]
  const points: Pair[] = [corners[0]]
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1],
      b = corners[i]
    const n = Math.ceil(distance(a, b) / 7)
    for (let j = 1; j <= n; j++) points.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
  }
  return points.map((point, i) => ({
    point,
    name:
      i === 0
        ? '출발점'
        : i === points.length - 1
          ? '도착점'
          : point[0] <= junction.point[0]
            ? '산책로 합류'
            : '동호 호숫길',
    remaining: points.slice(i + 1).reduce((sum, p, k) => sum + distance(points[i + k], p), 0),
  }))
}
export const course = makeCourse()

// next는 아직 통과하지 않은 첫 지점이다. 직선으로 종점에 도착해도 중간 지점을 생략하지 않는다.
export function advanceCourse(next: number, p: Point, grounded: boolean) {
  if (!grounded || !course[next]) return next
  return next + Number(distance([p.x, p.z], course[next].point) <= 1.25)
}
export function guidance(next: number, p: Point & { yaw: number }) {
  const target = course[next]
  if (!target) return null
  const [x, z] = target.point
  const gap = distance([p.x, p.z], target.point)
  return {
    name: target.name,
    meters: next === 0 ? gap : gap + target.remaining,
    // 카메라는 양의 yaw에서 왼쪽으로 돌고 CSS는 양의 각도에서 오른쪽으로 돈다.
    angle: (Math.atan2(x - p.x, p.z - z) * 180) / Math.PI + p.yaw,
  }
}
