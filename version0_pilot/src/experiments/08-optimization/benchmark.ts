export type Condition = { count: 100 | 1000; instanced: boolean; scale: 1 | 0.5 }
export const conditions: Condition[] = []
for (const count of [100, 1000] as const)
  for (const scale of [1, 0.5] as const)
    for (const instanced of [false, true]) conditions.push({ count, instanced, scale })

export const seed = 2026
export const warmup = 10000, duration = 30000, repeats = 3
export const width = 960, height = 540

export function lots() {
  let s = seed
  function random() {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const points = Array.from({ length: 1000 }, (_, i) => ({
    x: ((i % 40) - 19.5) * 10,
    z: (Math.floor(i / 40) - 12) * 10,
    h: 6 + Math.floor(random() * 22),
  }))
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = points[i]
    points[i] = points[j]
    points[j] = tmp
  }
  return points
}

export function summarize(times: number[]) {
  if (!times.length) throw new Error('빈 표본')
  const sorted = [...times].sort((a, b) => a - b)
  const percentile = (q: number) => sorted[Math.ceil(sorted.length * q) - 1]
  return { p50: percentile(0.5), p95: percentile(0.95) }
}

export type Result = Condition & ReturnType<typeof summarize> & {
  run: number; calls: number; triangles: number; frames: number[]
}

// 첫 측정 시각을 기준으로 구간을 시작해 준비 시간과 조건 교체 비용을 제외한다.
export function sampler() {
  let start: number | undefined, previous = 0, run = 0
  let frames: number[] = []
  return (now: number) => {
    if (start === undefined) start = now
    const elapsed = now - start
    const target = run === 0 ? warmup : duration
    const remaining = Math.max(0, Math.ceil((target - elapsed) / 1000))
    if (run && now > previous) frames.push(+(now - previous).toFixed(3))
    previous = now
    const status = { run, remaining }
    if (elapsed < target) return { ...status, sample: undefined }
    const sample = run ? { run, frames, ...summarize(frames) } : undefined
    frames = []
    start = now
    run++
    return { ...status, sample }
  }
}

// 각 회차에 같은 가중치를 준다. 표본 수가 많은 빠른 회차에 치우치지 않게 한다.
export function aggregate(rows: Result[]) {
  return conditions.flatMap(condition => {
    const runs = rows.filter(r => r.count === condition.count && r.scale === condition.scale &&
      r.instanced === condition.instanced)
    if (runs.length !== repeats) return []
    return [{
      ...condition,
      calls: runs[0].calls,
      run: 0,
      samples: runs.reduce((n, r) => n + r.frames.length, 0),
      p50: summarize(runs.map(r => r.p50)).p50,
      p95: summarize(runs.map(r => r.p95)).p50,
    }]
  })
}
