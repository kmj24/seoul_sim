import { bank } from '../world/site'
import type { Footfall } from '../systems/animation/profile'
import type { Point } from '../world/zones'

// 호안선의 각 선분까지 거리를 재고 가장 가까운 값을 쓴다.
export function bankDistance(p: Point) {
  let best = Infinity
  for (let i = 1; i < bank.length; i++) {
    const [x, z] = bank[i - 1],
      [a, b] = bank[i]
    const dx = a - x,
      dz = b - z
    const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(p.x - x - t * dx, p.z - z - t * dz))
  }
  return best
}
// 물가에서 1, 14m에서 0.5다. 멀어져도 갑자기 끊기지 않는다.
export const waterLevel = (p: Point) => 1 / (1 + (bankDistance(p) / 14) ** 2)

function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
}
const smooth = (hz: number, rate: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate)

// 물결의 주기를 버퍼 길이의 약수로 맞추고 필터를 끝부분에서 미리 돌려 이음매를 없앤다.
export const waterSeconds = 8
const drops = [0.7, 1.9, 2.35, 4.1, 5.6, 6.25]
export function synthWater(samples: Float32Array, rate: number) {
  const next = noise(319)
  const raw = Float32Array.from(samples, next)
  const slow = smooth(245, rate),
    fast = smooth(2300, rate)
  let low = 0,
    soft = 0
  const filter = (v: number) => {
    low += (v - low) * slow
    soft += (v - soft) * fast
  }
  for (const v of raw.subarray(-Math.min(raw.length, Math.ceil(rate / 10)))) filter(v)
  const turn = (2 * Math.PI) / waterSeconds
  for (let i = 0; i < samples.length; i++) {
    filter(raw[i])
    const t = i / rate
    const surf = 0.48 + 0.22 * Math.sin(4 * turn * t) + 0.14 * Math.sin(7 * turn * t)
    samples[i] = (soft - low) * 0.28 * surf + low * 0.16
  }
  drops.forEach((at, n) => {
    for (let i = 0; i < rate * 0.4; i++) {
      const t = i / rate
      const j = Math.floor(at * rate) + i
      if (j < samples.length)
        samples[j] +=
          0.03 * Math.sin(2 * Math.PI * t * (470 + n * 45 + t * 700)) * Math.exp(-t * 14) * Math.min(1, t * 400)
    }
  })
}

// 기기 출력과 무관하게 24kHz로 합성한다. 첫 입력에서 계산할 표본 수를 절반으로 줄인다.
const rate = 24000

// 낮은 울림에 짧은 마찰음을 더한 돌길 발소리.
export const stepSeconds = 0.14
export function synthStep(samples: Float32Array, rate: number) {
  const next = noise(791)
  const slow = smooth(300, rate),
    fast = smooth(1900, rate)
  let low = 0,
    soft = 0
  for (let i = 0; i < samples.length; i++) {
    const v = next()
    low += (v - low) * slow
    soft += (v - soft) * fast
    const t = i / rate
    const edge = Math.min(1, t * 500, (samples.length - 1 - i) / (rate * 0.01))
    samples[i] =
      edge *
      (0.5 * Math.sin(2 * Math.PI * t * (105 - 260 * t)) * Math.exp(-t * 48) +
        (soft - low) * 0.75 * Math.exp(-t * 36))
  }
}

export type SoundSettings = { volume: number; muted: boolean }
export type SoundState = SoundSettings & { failed: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>
export const soundKey = 'seoul-sim.v1.sound'
const initial: SoundSettings = { volume: 0.5, muted: false }

export function readSettings(store?: Store): SoundSettings {
  try {
    const s = JSON.parse((store ?? localStorage).getItem(soundKey) ?? 'null') as SoundSettings | null
    if (s && Number.isFinite(s.volume) && s.volume >= 0 && s.volume <= 1 && typeof s.muted === 'boolean')
      return { volume: s.volume, muted: s.muted }
  } catch {
    // 차단되거나 손상된 설정은 기본값을 쓴다.
  }
  return initial
}

export const steps: Record<Footfall, number> = { walk: 0.3, run: 0.46, land: 0.65 }
// 물소리와 착지음의 최댓값이 겹쳐도 1을 넘지 않는 증폭값. 넘으면 소리가 찢어진다.
export const loudest = 1.4

// 오디오 컨텍스트 하나를 세션 동안 유지한다. 소리가 필요 없으면 정지해 재생 비용을 없앤다.
export class WalkSound {
  private state: SoundState
  private listeners = new Set<() => void>()
  private sources = new Set<AudioScheduledSourceNode>()
  private ctx: AudioContext | null = null
  private master!: GainNode
  private water!: GainNode
  private stepBuffer!: AudioBuffer
  private touched = false
  private walking = false
  private previewing = false
  private disposed = false
  private near = 0
  private lastStep = -Infinity
  private left = false
  private idle?: ReturnType<typeof setTimeout>
  private sample?: ReturnType<typeof setTimeout>

  constructor(
    private create = () => new AudioContext(),
    private store?: Store,
  ) {
    this.state = { ...readSettings(store), failed: false }
  }
  snapshot = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private update(change: Partial<SoundState>) {
    this.state = { ...this.state, ...change }
    this.listeners.forEach((notify) => notify())
  }
  get sourceCount() {
    return this.sources.size
  }
  get silent() {
    return this.state.muted || this.state.volume === 0
  }

  // 브라우저는 사용자 입력 전 재생을 막는다. 입력마다 불러 중단된 재생도 다시 잇는다.
  unlock = () => {
    this.touched = true
    this.apply()
  }
  play(walking: boolean) {
    this.walking = walking
    if (walking) this.previewing = false
    this.apply()
  }
  move(p: Point) {
    this.near = waterLevel(p)
    if (this.ctx) this.water.gain.setTargetAtTime(this.near, this.ctx.currentTime, 0.12)
  }
  step(kind: Footfall) {
    const ctx = this.ctx
    if (!ctx || !this.wanted) return
    // 걷기에서 달리기로 바뀌는 순간 같은 발의 소리가 겹치지 않게 한다.
    if (ctx.currentTime - this.lastStep < 0.12) return
    this.lastStep = ctx.currentTime
    this.left = !this.left
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = this.stepBuffer
    source.playbackRate.value = (kind === 'land' ? 0.82 : 1) * (this.left ? 0.96 : 1.05)
    gain.gain.value = steps[kind]
    source.connect(gain).connect(this.master)
    source.onended = () => {
      this.sources.delete(source)
      gain.disconnect()
    }
    this.sources.add(source)
    source.start()
  }
  set(change: Partial<SoundSettings>) {
    this.update({ ...change, failed: false })
    try {
      const { volume, muted } = this.state
      ;(this.store ?? localStorage).setItem(soundKey, JSON.stringify({ volume, muted }))
    } catch {
      // 저장이 막혀도 현재 탭의 설정은 적용한다.
    }
    // 멈춘 화면에서 음량을 바꾸면 발소리 한 번으로 크기를 들려준다.
    this.previewing = !this.walking && !this.silent
    clearTimeout(this.sample)
    if (this.previewing)
      this.sample = setTimeout(() => {
        this.previewing = false
        this.apply()
      }, 500)
    this.apply()
    if (this.previewing) this.step('walk')
  }
  toggle() {
    if (this.silent) this.set({ muted: false, volume: this.state.volume || initial.volume })
    else this.set({ muted: true })
  }

  private get wanted() {
    return this.touched && !this.disposed && (this.walking || this.previewing) && !this.silent
  }
  private apply() {
    clearTimeout(this.idle)
    if (this.wanted && !this.ctx && !this.state.failed) this.open()
    const ctx = this.ctx
    if (!ctx) return
    const wanted = this.wanted
    // 귀에는 작은 값의 차이가 크게 들리므로 제곱해 슬라이더를 고르게 만든다.
    this.master.gain.setTargetAtTime(wanted ? this.state.volume ** 2 * loudest : 0, ctx.currentTime, 0.04)
    if (wanted) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    } else this.idle = setTimeout(() => void ctx.suspend().catch(() => {}), 200)
  }
  private open() {
    let ctx: AudioContext | undefined
    try {
      ctx = this.create()
      const master = ctx.createGain(),
        water = ctx.createGain()
      master.gain.value = 0
      water.gain.value = this.near
      const loop = ctx.createBuffer(1, waterSeconds * rate, rate)
      synthWater(loop.getChannelData(0), rate)
      const tap = ctx.createBuffer(1, Math.ceil(stepSeconds * rate), rate)
      synthStep(tap.getChannelData(0), rate)
      const source = ctx.createBufferSource()
      source.buffer = loop
      source.loop = true
      source.connect(water).connect(master).connect(ctx.destination)
      source.start()
      this.sources.add(source)
      Object.assign(this, { ctx, master, water, stepBuffer: tap })
    } catch {
      void ctx?.close().catch(() => {})
      this.update({ failed: true })
    }
  }
  dispose() {
    this.disposed = true
    clearTimeout(this.idle)
    clearTimeout(this.sample)
    const ctx = this.ctx
    this.ctx = null
    if (!ctx) return
    for (const source of this.sources) {
      source.onended = null
      source.stop()
      source.disconnect()
    }
    this.sources.clear()
    void ctx.close().catch(() => {})
  }
}
