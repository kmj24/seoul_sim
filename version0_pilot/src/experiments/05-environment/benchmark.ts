export const trials = [
  { name: '모두 켬', shadow: true, mirror: true },
  { name: '그림자 끔', shadow: false, mirror: true },
  { name: '반사 끔', shadow: true, mirror: false },
]
export const samples = 60
export function measure(times: number[], draws: number) {
  const sorted = [...times].sort((a, b) => a - b)
  const mean = times.reduce((s, t) => s + t, 0) / times.length
  return { mean, p95: sorted[Math.ceil(0.95 * sorted.length) - 1], draws }
}
export type Result = ReturnType<typeof measure>

// 현재 프레임의 시각으로 직전 프레임의 간격을 측정한다. 전환 직후 여덟 프레임은 제외한다.
export function sampler() {
  let previous = 0,
    warmup = 8
  const times: number[] = []
  return (now: number, draws: number) => {
    const elapsed = now - previous
    previous = now
    if (warmup > 0) {
      warmup--
      return
    }
    times.push(elapsed)
    if (times.length === samples) return measure(times, draws)
  }
}
