import { connections } from '../world/connections'
import routes from '../world/east/routes.json'
import { roads, spawn, type Pair } from '../world/site'
import type { Point } from '../world/zones'
import { approach } from '../world/tower'
import { spots } from './lookout'
import { place } from './place'
import { wayTo } from './way'

export type Stop = { point: Pair; name: string; remaining: number }
// reach는 표식을 통과했다고 보는 거리다. 긴 코스는 길옆 잔디로 걸어도 놓치지 않게 넓게 잡는다.
export type Track = { id: 'south' | 'loop' | 'tower'; title: string; reach: number; stops: Stop[] }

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
  return stops(points, ([x]) => (x <= junction.point[0] ? '산책로 합류' : '동호 호숫길'))
}
function stops(points: Pair[], name: (p: Pair) => string): Stop[] {
  return points.map((point, i) => ({
    point,
    name: i === 0 ? '출발점' : i === points.length - 1 ? '도착점' : name(point),
    remaining: points.slice(i + 1).reduce((sum, p, k) => sum + distance(points[i + k], p), 0),
  }))
}
export const course = makeCourse()
export const south: Track = { id: 'south', title: '호숫길', reach: 1.25, stops: course }

export type Turn = 'clockwise' | 'counter'
// 원본은 지도에서 시계 반대 방향으로 이어진 닫힌 길이다.
export const lap = routes.loop.line as Pair[]
export const lapLength = routes.loop.length

// 꺾이는 곳은 모두 남기고 곧은 길은 20m마다 나눈다. 화살표가 물 위를 가로지르지 않는다.
function split(corners: Pair[]) {
  const points: Pair[] = [corners[0]]
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1],
      b = corners[i]
    const n = Math.ceil(distance(a, b) / 20)
    for (let j = 1; j <= n; j++) points.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
  }
  return points
}

// 갈림길에서 동문 앞 전망 지점에 들렀다가 산책로를 따라 호숫가까지 내려간다.
export const downhill: Track = {
  id: 'tower',
  title: '타워길',
  reach: 6,
  stops: stops(
    split([
      approach[0],
      [spots.gate.x, spots.gate.z],
      approach[0],
      ...([...routes.tower.line].reverse() as Pair[]),
    ]),
    () => '타워길',
  ),
}

// 지금 있는 곳에서 가장 가까운 호숫길에서 출발해 같은 자리로 돌아온다.
export function makeLap(p: Point, turn: Turn): Track {
  const line = turn === 'counter' ? lap : [...lap].reverse()
  let start: Pair = line[0],
    at = 1,
    best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, d] = line[i]
    const t = ((p.x - a) * (c - a) + (p.z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)
    const u = Math.max(0, Math.min(1, t))
    const spot: Pair = [a + (c - a) * u, b + (d - b) * u]
    const gap = distance([p.x, p.z], spot)
    if (gap < best) [best, at, start] = [gap, i, spot]
  }
  // 닫힌 길의 마지막 점은 첫 점과 같으므로 한 번만 넣는다.
  const corners = [start, ...line.slice(at), ...line.slice(1, at), start]
  return {
    id: 'loop',
    title: '동호 한 바퀴',
    reach: 6,
    stops: stops(split(corners), ([x, z]) => '한 바퀴 · ' + place({ x, z }).replace('동호 ', '')),
  }
}

// next는 아직 통과하지 않은 첫 지점이다. 직선으로 종점에 도착해도 중간 지점을 생략하지 않는다.
export function advanceCourse(next: number, p: Point, grounded: boolean, { stops, reach }: Track = south) {
  if (!grounded || !stops[next]) return next
  return next + Number(distance([p.x, p.z], stops[next].point) <= reach)
}
// 다음 표식이 멀면 산책로를 따라가는 경로를 돌려준다. 곧장 가리키면 호수나 건물에 막힌다.
export function detour(next: number, p: Point, { stops }: Track) {
  const target = stops[next]?.point
  return target && distance([p.x, p.z], target) > 40 ? wayTo(p, target) : null
}
// 길 위에서는 6m 앞을 가리킨다. 길에서 떨어져 있으면 그만큼 가까운 곳을 가리켜 먼저 길에 올라서게 한다.
// 곧장 앞을 가리키면 길옆의 다온이나 벤치에 막힌다. 첫 점은 지금 위치, 둘째 점은 길에 들어서는 곳이다.
function ahead([here, ...path]: Pair[]): Pair {
  let left = Math.max(0, 6 - distance(here, path[0]))
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1],
      [c, d] = path[i]
    const n = distance(path[i - 1], path[i])
    if (n >= left && n > 0) return [a + ((c - a) * left) / n, b + ((d - b) * left) / n]
    left -= n
  }
  return path.at(-1)!
}
export function guidance(next: number, p: Point & { yaw: number }, track: Track = south) {
  const target = track.stops[next]
  if (!target) return null
  const way = detour(next, p, track)
  const [x, z] = way ? ahead(way.points) : target.point
  const gap = way?.meters ?? distance([p.x, p.z], target.point)
  return {
    name: target.name,
    meters: next === 0 ? gap : gap + target.remaining,
    // 카메라는 양의 yaw에서 왼쪽으로 돌고 CSS는 양의 각도에서 오른쪽으로 돈다.
    angle: (Math.atan2(x - p.x, p.z - z) * 180) / Math.PI + p.yaw,
  }
}
// 표식 간격이 달라도 걸은 거리에 맞게 채운다.
export function progress(next: number, { stops }: Track) {
  return next > 0 ? 1 - stops[next - 1].remaining / stops[0].remaining : 0
}
