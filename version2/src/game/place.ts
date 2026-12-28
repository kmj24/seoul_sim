import { rings } from '../world/lake'
import { tower } from '../world/site'
import { bottom, left, right, top, type Point } from '../world/zones'

// 서호로 이어지는 수로 동쪽만 동호로 본다.
const east = rings[0].filter(([x]) => x > -110)
const xs = east.map(([x]) => x),
  zs = east.map(([, z]) => z)
const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }
const reach = { x: Math.max(...xs) - middle.x, z: Math.max(...zs) - middle.z }

// 동서남북은 지도의 방향이다. 실제 방위와는 약 31.5° 차이가 나므로 지도에 북쪽 화살표를 함께 그린다.
export function place({ x, z }: Point) {
  if (Math.hypot(x - tower[0], z - tower[1]) < 80) return '롯데월드타워 앞'
  const u = (x - middle.x) / reach.x,
    v = (z - middle.z) / reach.z
  if (Math.abs(u) > Math.abs(v)) return u > 0 ? '동호 동측' : '동호 서측'
  return v > 0 ? '동호 남측' : '동호 북측'
}

// 전체 지도에는 바깥 경계가 보이도록 20m 여백을 둔다. 두 지도의 가로세로 비율은 같다.
export const margin = 20
export const whole = {
  x: left - margin,
  z: top - margin,
  width: right - left + margin * 2,
  height: bottom - top + margin * 2,
}
export type View = 'whole' | 'near'
export function frame(view: View, p: Point) {
  if (view === 'whole') return whole
  const width = 130,
    height = (width * whole.height) / whole.width
  // 끝에 다가가면 지도를 멈추고 위치 표시만 움직인다.
  const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
  return {
    x: clamp(p.x - width / 2, whole.x, whole.x + whole.width - width),
    z: clamp(p.z - height / 2, whole.z, whole.z + whole.height - height),
    width,
    height,
  }
}
