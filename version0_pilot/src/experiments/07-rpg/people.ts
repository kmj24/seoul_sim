import { Vector3 } from 'three'
import type { Walker } from '../../systems/Walker'
import { plaza } from '../04-city/district'

type Point = readonly [number, number]
export function residents() {
  const [x, z] = plaza
  function person(name: string, color: string, line: string, path: Point[], guide = false) {
    return { name, color, line, guide, path, x: path[0][0], z: path[0][1], next: 1, yaw: 0, distance: 0 }
  }
  return [
    person('안내원 하늘', '#2563d9', '광장에 오신 걸 환영해요! 북쪽으로 걸으면 타워가 보이고, 남쪽으로 가면 호수가 나와요.', [[x + 1, z - 2.5]], true),
    person('시민 봄', '#008574', '저는 타워 쪽으로 산책해요. 지도에서 위쪽이 북쪽이에요.', [[-25, 56], [-25, 38], [-25, 60]]),
    person('시민 유진', '#9247bf', '호숫가를 따라 동쪽으로 걸어 보세요. 물가에 전망점이 있어요.', [[-25, 68], [-25, 87], [12, 87], [-25, 87], [-25, 65]]),
  ]
}
export type Person = ReturnType<typeof residents>[number]

export function advance(p: Person, seconds: number) {
  if (p.path.length === 1) return
  let remaining = seconds * 1.35
  while (remaining > 0) {
    const [x, z] = p.path[p.next]
    const dx = x - p.x, dz = z - p.z
    const length = Math.hypot(dx, dz)
    const moved = Math.min(length, remaining)
    p.yaw = Math.atan2(dx, dz)
    p.distance += moved
    remaining -= moved
    if (moved === length) {
      p.x = x
      p.z = z
      p.next = (p.next + 1) % p.path.length
    } else {
      p.x += dx * moved / length
      p.z += dz * moved / length
    }
  }
}

// 가장 가까운 한 명을 선택한다. 같은 거리에서는 등록 순서를 유지한다.
export function select(world: Pick<Walker, 'foot' | 'sight'>, yaw: number, people: Person[]) {
  const angle = yaw * Math.PI / 180
  const eye = world.foot.clone().add(new Vector3(0, 1.45, 0))
  let best: Person | undefined
  let nearest = 3
  for (const p of people) {
    const ray = new Vector3(p.x, 1.45, p.z).sub(eye)
    const d = ray.length()
    if (d > nearest || (best && d === nearest)) continue
    if (-ray.x * Math.sin(angle) - ray.z * Math.cos(angle) < 0.5 * Math.hypot(ray.x, ray.z)) continue
    if (d && world.sight(eye, ray.normalize(), d, false)) continue
    best = p
    nearest = d
  }
  return best
}
