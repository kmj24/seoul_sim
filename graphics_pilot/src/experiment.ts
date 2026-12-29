import { course } from './game/course'
import { spots } from './game/lookout'
import { spawn } from './world/site'

export const duration = 30
export const length = course[0].remaining
const end = course.at(-1)!.point
export type Shot = 'start' | 'lake' | 'finish'
export const shots: Shot[] = ['start', 'lake', 'finish']
export type Variant = 'A' | 'B'
export type Pose = {
  x: number
  z: number
  yaw: number
  pitch: number
  zoom: number
  time: number
  facing: number
  view: boolean
}

export function preset(id: Shot): Pose {
  const base = { time: 0, zoom: 5.65, pitch: 5, view: false }
  if (id === 'lake') return { ...base, x: spots.lake.x, z: spots.lake.z, view: true, yaw: 0, facing: 0 }
  if (id === 'finish') return { ...base, x: end[0], z: end[1], yaw: 100, pitch: 12, facing: 100 }
  return { ...base, ...spawn, facing: spawn.yaw }
}

// 경로 길이에 맞춰 이동한다. 프레임 수가 달라도 같은 시각의 발 위치가 같다.
export function route(seconds: number): Pose {
  const time = Math.min(duration, Math.max(0, seconds))
  const remaining = length * (1 - time / duration)
  const i = course.findIndex((s, i) => i > 0 && s.remaining <= remaining)
  const a = course[i - 1],
    b = course[i]
  const u = (a.remaining - remaining) / (a.remaining - b.remaining)
  const dx = b.point[0] - a.point[0],
    dz = b.point[1] - a.point[1]
  return {
    x: a.point[0] + u * dx,
    z: a.point[1] + u * dz,
    yaw: -74,
    pitch: 8,
    zoom: 5.65,
    time,
    view: false,
    facing: (Math.atan2(-dx, -dz) * 180) / Math.PI,
  }
}

export function summary(samples: number[]) {
  if (!samples.length) throw Error('빈 측정 구간')
  const sorted = samples.slice().sort((a, b) => a - b)
  const n = sorted.length
  const round = (x: number) => Math.round(x * 100) / 100
  return {
    count: n,
    median: round((sorted[(n - 1) >> 1] + sorted[n >> 1]) / 2),
    p95: round(sorted[Math.ceil(n * 0.95) - 1]),
    max: round(sorted[n - 1]),
  }
}
