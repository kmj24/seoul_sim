import { describe, expect, it } from 'vitest'
import { routePoints } from '../src/experiments/04-city/routes'
import { bothRoutes, decodeJourney, encodeJourney, initialJourney, track, type Journey } from '../src/game/journey'
import { prefix, resetExperiments } from '../src/game/settings'
import { currentSettings, defaultSettings, rememberCity } from '../src/experiments/04-city/city'

// 경로의 꼭짓점 사이를 0.5m 간격으로 걷는다.
function walk(state: Journey, route: number, back: boolean) {
  const pts = routePoints(route, back)
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    const n = Math.ceil(a.distanceTo(b) / 0.5)
    for (let k = 0; k <= n; k++) state = track(state, a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)
  }
  return state
}

describe('L19 두 길 기록', () => {
  it('수변 길로 가고 타워 길로 돌아오면 두 길을 모두 걸은 것이다', () => {
    let s = walk(initialJourney, 1, false)
    expect(s).toMatchObject({ from: 'lake', out: 1, back: null })
    s = walk(s, 0, true)
    expect(s).toMatchObject({ from: 'plaza', out: 1, back: 0 })
    expect(bothRoutes(s)).toBe(true)
  })

  it('같은 길로 왕복하면 두 길이 아니다', () => {
    const s = walk(walk(initialJourney, 0, false), 0, true)
    expect([s.out, s.back]).toEqual([0, 0])
    expect(bothRoutes(s)).toBe(false)
  })

  it('출발 구역을 모르면 도착만으로 길을 기록하지 않는다', () => {
    const s = track(initialJourney, 38, 87)
    expect(s).toMatchObject({ from: 'lake', out: null })
    expect(track(s, 38, 87)).toBe(s)
  })

  it('저장에는 결과만 남기고 손상된 값은 처음 상태로 읽는다', () => {
    const s = walk(walk(initialJourney, 1, false), 0, true)
    expect(decodeJourney(encodeJourney(s))).toEqual({ ...initialJourney, out: 1, back: 0 })
    for (const bad of [undefined, null, { version: 2, out: 1, back: 0 }, { version: 1, out: 2, back: null }])
      expect(decodeJourney(bad)).toEqual(initialJourney)
  })
})

describe('L19 실험 설정 초기화', () => {
  it('실험 접두사 키만 지우고 도시 설정을 기본값으로 돌린다', () => {
    const make = (keys: string[]) => {
      const map = new Map(keys.map(k => [k, '1']))
      return {
        get length() { return map.size },
        key: (i: number) => [...map.keys()][i] ?? null,
        removeItem: (k: string) => void map.delete(k),
        map,
      }
    }
    const local = make([prefix + 'L09.camera.v1', 'other', prefix + 'L12.5.abc'])
    const session = make([prefix + 'L11.last.v1'])
    rememberCity({ seed: 7, count: 12, heightScale: 1.5 })
    expect(resetExperiments(local, session)).toHaveLength(3)
    expect([...local.map.keys()]).toEqual(['other'])
    expect(session.map.size).toBe(0)
    expect(currentSettings).toEqual(defaultSettings)
  })
})
