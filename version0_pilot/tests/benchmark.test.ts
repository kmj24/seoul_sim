import { describe, expect, it } from 'vitest'
import { aggregate, conditions, duration, height, lots, repeats, sampler, summarize, warmup, width } from '../src/experiments/08-optimization/benchmark'

describe('L17 고정 조건', () => {
  it('두 수량, 두 배율, 두 방식의 조합이 중복 없이 있다', () => {
    expect(conditions).toHaveLength(8)
    for (const count of [100, 1000]) {
      for (const scale of [1, 0.5]) {
        for (const instanced of [false, true])
          expect(conditions).toContainEqual({ count, scale, instanced })
      }
    }
    expect(width * height / 4).toBe(480 * 270)
  })

  it('고정 시드로 1,000개의 겹치지 않는 필지를 재생성한다', () => {
    const points = lots()
    expect(points).toEqual(lots())
    expect(new Set(points.map(p => [p.x, p.z].join(','))).size).toBe(1000)
    for (const p of points) {
      expect(Math.abs(p.x)).toBeLessThan(200)
      expect(Math.abs(p.z)).toBeLessThan(125)
      expect(p.h).toBeGreaterThan(0)
    }
  })
})

describe('L17 프레임 시간', () => {
  it('원본 순서를 유지하고 가장 가까운 상위 순위로 백분위를 구한다', () => {
    const data = Array.from({ length: 20 }, (_, i) => 20 - i)
    expect(summarize(data)).toEqual({ p50: 10, p95: 19 })
    expect(data[0]).toBe(20)
    expect(summarize([16.7])).toEqual({ p50: 16.7, p95: 16.7 })
    expect(() => summarize([])).toThrow()
  })

  it('준비 10초를 제외한 뒤 30초씩 세 번 독립 표본으로 나눈다', () => {
    expect([warmup, duration, repeats]).toEqual([10000, 30000, 3])
    const tick = sampler()
    expect(tick(500)).toMatchObject({ run: 0, remaining: 10 })
    expect(tick(10499).run).toBe(0)
    expect(tick(10500).sample).toBeUndefined()
    for (let run = 1; run <= 3; run++) {
      const step = 10 * run
      const start = 10500 + (run - 1) * 30000
      for (let t = step; t < 30000; t += step) tick(start + t)
      const result = tick(start + 30000).sample!
      expect(result.run).toBe(run)
      expect(result.frames).toHaveLength(30000 / step)
      expect(result.p50).toBe(step)
      expect(result.p95).toBe(step)
    }
  })

  it('준비 종료 시점을 넘는 긴 프레임은 제외하고 측정 중 지연은 그대로 기록한다', () => {
    const tick = sampler()
    tick(0)
    tick(10121)
    tick(10121)
    tick(10137.667)
    const sample = tick(40130).sample!
    expect(sample.frames).toEqual([16.667, 29992.333])
    expect(tick(40150).run).toBe(2)
  })
})

it('조건별 중앙값은 세 회차가 모두 있을 때만 계산하고 프레임 수를 합산한다', () => {
  const rows = [18, 16, 35].map((p50, i) => ({
    ...conditions[0], run: i + 1, calls: 101, triangles: 1212,
    frames: Array(i + 1).fill(p50), p50, p95: p50 + 2,
  }))
  expect(aggregate(rows.slice(1))).toEqual([])
  expect(aggregate([...rows, { ...rows[0], ...conditions[1] }])).toEqual([
    { ...conditions[0], calls: 101, run: 0, samples: 6, p50: 18, p95: 20 },
  ])
})
