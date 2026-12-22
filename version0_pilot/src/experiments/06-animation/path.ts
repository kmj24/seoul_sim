import { Walker, skin, type Solid } from '../../systems/Walker'
import { dt } from '../../systems/physics/physics'

// -Z로 10m 평지 → 세 단 → 벽. 각 발판의 가운데에서 발 정렬을 검사한다.
export const steps = [
  { start: 10.8, end: 12.15, top: 0.2 },
  { start: 12.15, end: 13.5, top: 0.4 },
  { start: 13.5, end: 17, top: 0.6 },
]
export const wall = 16.2
export const blocks: Solid[] = [
  { x: 0, y: -0.15, z: -6, w: 14, h: 0.3, d: 30 },
  ...steps.map(({ start, end, top }) => ({
    x: 0,
    y: top / 2,
    z: -(start + end) / 2,
    w: 3.6,
    h: top,
    d: end - start,
  })),
  { x: 0, y: 1.52, z: -wall - 0.1, w: 3.6, h: 1.84, d: 0.2 },
]
export const landing = (steps[1].start + steps[1].end) / 2
export function floorAt(distance: number) {
  let height = 0
  for (const { start, end, top } of steps) if (distance >= start && distance < end) height = top
  return height
}
export function course(atStairs = false) {
  const distance = atStairs ? landing : 0
  return new Walker(blocks, (_, i) => i === 0, { x: 0, y: floorAt(distance) + skin, z: -distance })
}
const forward = { x: 0, y: 0, z: -1 }
export const duration = 270
export function tick(world: Walker) {
  world.advance(dt, forward)
  const { foot, face, grounded } = world
  return { point: foot.clone(), surface: face?.index ?? -1, grounded }
}
type Entry = ReturnType<typeof tick>
export type Track = Entry[]
export function stats(track: Track) {
  const last = track[track.length - 1]
  return {
    ten: track.findIndex((s) => -s.point.z >= 10) + 1,
    distance: -last.point.z,
    rise: last.point.y - skin,
    hit: track.findIndex((s) => s.surface === blocks.length - 1) + 1,
  }
}
export function compare(visible: Track, hidden: Track) {
  const a = stats(visible),
    b = stats(hidden)
  let delta = 0,
    different = 0
  visible.forEach(({ point, surface, grounded }, i) => {
    const next = hidden[i]
    delta = Math.max(delta, point.distanceTo(next.point))
    if (surface !== next.surface || grounded !== next.grounded) different++
  })
  const complete =
    visible.length === duration &&
    hidden.length === duration &&
    [a, b].every((s) => s.ten > 0 && s.ten < s.hit && s.hit > 0 && Math.abs(s.rise - 0.6) < 0.005)
  return { a, b, delta, different, pass: complete && delta < 0.00001 && different === 0 }
}
