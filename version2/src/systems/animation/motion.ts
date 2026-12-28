import * as T from 'three'
import { dt } from '../physics/physics'
import type { Character } from './character'
import { slotKeys, type Footfall, type Mapping, type Motion } from './profile'

export const standard = { rate: 1, fade: 0.2 }
export type Tuning = typeof standard
export const strides = { walk: 1.04, run: 1.9 }
// 누리 클립에서 발바닥이 가장 낮아지는 첫 위상. 반대쪽 발은 반 주기 뒤에 닿는다.
export const contacts = { walk: 0.25, run: 0.35 }
export function touches(phase: number, advance: number, contact: number) {
  return Math.floor((phase - contact) * 2) !== Math.floor((phase + advance - contact) * 2)
}
export function autoMap(character: Character) {
  const mapping: Mapping = {}
  for (const key of slotKeys) {
    const i = character.animations.findIndex((clip) => clip.name.toLowerCase() === key)
    if (i >= 0) mapping[key] = i
  }
  return mapping
}

const weights = () => ({ idle: 1, walk: 0, run: 0, jump: 0, land: 0 })
// 모든 클립은 물리 스텝에서만 시간을 받는다. 이전 전환이 끝나기 전에 다시 바뀌면
// 그 순간의 다섯 가중치를 새 시작점으로 쓴다. 누락된 동작의 몫은 기준 자세로 남는다.
export class Animator {
  private mixer: T.AnimationMixer
  private actions: Partial<Record<Motion, T.AnimationAction>> = {}
  private from = weights()
  weights = weights()
  state: Motion = 'idle'
  phase = 0
  private transition = 1
  private air = false
  private landing = 0
  constructor(file: Character, mapping: Mapping) {
    this.mixer = new T.AnimationMixer(file.model)
    for (const key of slotKeys) {
      const index = mapping[key]
      if (index == null) continue
      const clip = file.animations[index]
      if (!clip || !(clip.duration > 0)) continue
      // 같은 클립을 두 상태에 연결해도 각자의 시계와 가중치를 쓴다.
      const action = this.mixer.clipAction(clip.clone())
      action.paused = true
      this.actions[key] = action.play()
    }
    this.reset()
  }
  reset() {
    this.state = 'idle'
    this.air = false
    this.landing = this.phase = 0
    this.transition = 1
    this.from = this.weights = weights()
    for (const key of slotKeys) {
      const a = this.actions[key]
      if (a) {
        a.time = 0
        a.setEffectiveWeight(this.weights[key])
      }
    }
    this.mixer.update(0)
  }
  get clip() {
    return this.actions[this.state]?.getClip().name || '기준 자세'
  }
  step(distance: number, grounded: boolean, { rate, fade }: Tuning): Footfall | null {
    let footfall: Footfall | null = null
    if (this.air && grounded) {
      this.landing = 0.35
      footfall = 'land'
    }
    if (!grounded) this.landing = 0
    this.air = !grounded
    const speed = distance / dt
    const next: Motion = !grounded
      ? 'jump'
      : this.landing > 1e-6
        ? 'land'
        : speed < 0.08
          ? 'idle'
          : speed > (this.state === 'run' ? 2.1 : 2.45)
            ? 'run'
            : 'walk'
    this.landing = Math.max(0, this.landing - dt)
    if (next !== this.state) {
      this.from = { ...this.weights }
      this.state = next
      this.transition = 0
      const a = this.actions[next]
      if (a && (next === 'jump' || next === 'land')) a.time = 0
    }
    const alpha = fade > 0 ? Math.min(1, this.transition + dt / fade) : 1
    this.transition = alpha
    const blend = alpha * alpha * (3 - 2 * alpha)
    if (next === 'walk' || next === 'run') {
      const advance = (distance * rate) / strides[next]
      if (touches(this.phase, advance, contacts[next])) footfall = next
      this.phase = (this.phase + advance) % 1
    }
    for (const key of slotKeys) {
      const w = (this.weights[key] = T.MathUtils.lerp(this.from[key], Number(key === next), blend))
      const a = this.actions[key]
      if (!a) continue
      a.setEffectiveWeight(w)
      if (w <= 0) continue
      const duration = a.getClip().duration
      if (key === 'walk' || key === 'run') a.time = this.phase * duration
      else if (key === 'idle') a.time = (a.time + dt * rate) % duration
      else a.time = Math.min(duration - 1e-7, a.time + (dt * rate * duration) / (key === 'jump' ? 0.9 : 0.35))
    }
    this.mixer.update(0)
    return footfall
  }
  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
  }
}
