import { advanceCourse, course } from './course'
import { overlook } from './lookout'
import type { Point } from '../world/zones'

// 목표가 지도에서 사라지면 도달할 수 없는 의뢰를 제시하지 않는다.
export const viewIndex = course.findIndex(
  ({ point: [x, z] }) => Math.hypot(x - overlook.x, z - overlook.z) < 0.1,
)
export const questAvailable = viewIndex > 0 && viewIndex < course.length - 1

export type Quest = { phase: 'offered' | 'complete' } | { phase: 'view' | 'walk'; next: number }
export const newQuest: Quest = { phase: 'offered' }
export function active(q: Quest): q is Extract<Quest, { next: number }> {
  return 'next' in q
}

// 자유 산책의 코스 인덱스는 변경하지 않는다. 수락 위치에 가까운 길부터 안내한다.
export function accept(q: Quest, p: Point): Quest {
  if (q.phase !== 'offered' || !questAvailable) return q
  let next = 0,
    best = Infinity
  for (let i = 0; i <= viewIndex; i++) {
    const [x, z] = course[i].point
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < best) {
      best = d
      next = i
    }
  }
  return { phase: 'view', next }
}

export function cancel(q: Quest): Quest {
  return active(q) ? newQuest : q
}

// 실제 타워 감상에 성공했을 때만 호출한다. 이전 방문 기록은 사용하지 않는다.
export function observed(q: Quest): Quest {
  return q.phase === 'view' ? { phase: 'walk', next: viewIndex + 1 } : q
}
export function stepQuest(q: Quest, p: Point, grounded: boolean): Quest {
  if (!active(q)) return q
  // 전망 지점을 그냥 지나치면 감상할 때까지 그 위치를 계속 가리킨다.
  if (q.phase === 'view' && q.next === viewIndex) return q
  const next = advanceCourse(q.next, p, grounded)
  if (next === q.next) return q
  if (next === course.length) return { phase: 'complete' }
  return { ...q, next }
}
