import { plaza, routes } from '../experiments/04-city/district'
import { atLake } from '../experiments/07-rpg/photo'

// 광장 → 호숫가(갈 때)와 호숫가 → 광장(올 때)에 어느 길을 썼는지 기록한다.
// 0은 타워 길, 1은 수변 길이다. 광장 북쪽(z < 40)을 지났으면 타워 길로 본다.
export type Route = 0 | 1
export type Journey = { from: 'plaza' | 'lake' | null; north: boolean; out: Route | null; back: Route | null }
export const initialJourney: Journey = { from: null, north: false, out: null, back: null }
export const northLine = 40
export const routeName = (r: Route | null) => (r === null ? '기록 없음' : routes[r].name)

export function inPlaza(x: number, z: number) {
  return Math.hypot(x - plaza[0], z - plaza[1]) <= 8
}

export function track(state: Journey, x: number, z: number): Journey {
  if (inPlaza(x, z)) {
    const back = state.from === 'lake' ? (state.north ? 0 : 1) : state.back
    if (state.from === 'plaza' && !state.north && back === state.back) return state
    return { ...state, from: 'plaza', north: false, back }
  }
  if (atLake(x, z)) {
    const out = state.from === 'plaza' ? (state.north ? 0 : 1) : state.out
    if (state.from === 'lake' && !state.north && out === state.out) return state
    return { ...state, from: 'lake', north: false, out }
  }
  return z < northLine && !state.north ? { ...state, north: true } : state
}

// 갈 때와 올 때 서로 다른 길을 쓰면 두 길을 모두 걸은 것이다.
export function bothRoutes(state: Journey) {
  return state.out !== null && state.back !== null && state.out !== state.back
}

// 저장에는 결과만 남긴다. 이동 중이던 구간은 다시 접속하면 처음부터 센다.
export function encodeJourney(state: Journey) {
  return { version: 1, out: state.out, back: state.back }
}
export function decodeJourney(value: unknown): Journey {
  const row = value as { version?: number; out?: unknown; back?: unknown } | undefined
  const valid = (r: unknown): r is Route | null => r === null || r === 0 || r === 1
  if (!row || row.version !== 1 || !valid(row.out) || !valid(row.back)) return initialJourney
  return { ...initialJourney, out: row.out, back: row.back }
}
