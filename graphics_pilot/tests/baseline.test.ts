import { describe, expect, it } from 'vitest'
import { course } from '../src/game/course'
import { preset, route, duration, length, shots, summary } from '../src/experiment'
import { locate, plan } from '../src/world/zones'
import { spawn } from '../src/world/site'
import { spots } from '../src/game/lookout'

describe('G01 기준 시점', () => {
  it('출발 위치와 카메라가 V2와 같다', () => {
    expect(preset('start')).toMatchObject({ ...spawn, pitch: 5, zoom: 5.65, view: false })
  })
  it('타워 감상 전용 카메라는 전망에서만 쓴다', () => {
    expect(preset('lake')).toMatchObject({ x: spots.lake.x, z: spots.lake.z, view: true })
    expect(shots.map((s) => preset(s).view)).toEqual([false, true, false])
  })
  it('세 시점에서 9개 상세 구역과 11개 원거리 구역을 사용한다', () => {
    for (const id of shots) {
      const levels = [...plan(preset(id)).values()]
      expect(levels.filter((l) => l === 'near')).toHaveLength(9)
      expect(levels.filter((l) => l === 'far')).toHaveLength(11)
    }
  })
  it('시점별 복사본이 드래그와 확대 변경을 격리한다', () => {
    for (const id of shots) {
      const source = preset(id),
        copy = preset(id)
      copy.yaw += 10
      copy.zoom = 1.5
      expect(preset(id)).toEqual(source)
    }
  })
})

describe('고정 동선 재생', () => {
  it('71.3m 경로를 30초 동안 따라가며 양끝에서 멈춘다', () => {
    expect(length).toBeCloseTo(71.3, 1)
    expect(duration).toBe(30)
    expect(route(-2)).toEqual(route(0))
    expect(route(32)).toEqual(route(30))
    expect(route(0)).toMatchObject({ x: spawn.x, z: spawn.z })
    expect(route(30)).toMatchObject({ x: 40, z: preset('finish').z })
  })
  it('원본의 모든 코스 표식을 차례대로 지난다', () => {
    for (const { point, remaining } of course) {
      const p = route(duration * (1 - remaining / length))
      expect(p.x).toBeCloseTo(point[0], 6)
      expect(p.z).toBeCloseTo(point[1], 6)
    }
  })
  it('다른 주사율로 재생해도 같은 시각에 같은 좌표를 지나고 한 번만 경계를 넘는다', () => {
    const replay = (hz: number) => Array.from({ length: hz * duration + 1 }, (_, i) => route(i / hz))
    const slow = replay(30),
      fast = replay(60)
    expect(fast.filter((_, i) => i % 2 === 0)).toEqual(slow)
    expect([...new Set(slow.map((p) => JSON.stringify(locate(p))))]).toEqual([
      JSON.stringify({ column: 2, row: 8 }),
      JSON.stringify({ column: 3, row: 8 }),
    ])
    expect(slow.filter((p, i) => i && locate(slow[i - 1]).column !== locate(p).column)).toHaveLength(1)
  })
})
describe('프레임 시간', () => {
  it('짝수 중앙값과 최근접 순위 p95를 구하고 원본을 보존한다', () => {
    const sample = Array.from({ length: 20 }, (_, i) => 20 - i)
    expect(summary(sample)).toEqual({ count: 20, median: 10.5, p95: 19, max: 20 })
    expect(sample[0]).toBe(20)
  })
  it('홀수 중앙값과 소수 둘째 자리까지 기록한다', () => {
    expect(summary([33.336, 16.7, 16.6])).toEqual({ count: 3, median: 16.7, p95: 33.34, max: 33.34 })
  })
  it('빈 프레임을 0ms로 오인하지 않는다', () => {
    expect(() => summary([])).toThrow()
  })
})
