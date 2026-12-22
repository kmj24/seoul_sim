import * as T from 'three'
import { Walker, skin, speeds } from '../Walker'
import { dt } from '../physics/physics'
import type { Character } from './character'
import { bindActor, defaults, type Options } from './pivot'
import { slotKeys, type Mapping, type Motion } from './profile'

export const standard = { rate: 1, fade: 0.2 }
export type Tuning = typeof standard
export type Gait = 'idle' | 'walk' | 'run'
export type Trial = 'walk' | 'run' | 'jump'
export const strides = { walk: 1.04, run: 1.9 }
export const end = 24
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
  step(distance: number, grounded: boolean, { rate, fade }: Tuning) {
    if (this.air && grounded) this.landing = 0.35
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
    if (next === 'walk' || next === 'run')
      this.phase = (this.phase + (distance * rate) / strides[next]) % 1
    for (const key of slotKeys) {
      const w = (this.weights[key] = T.MathUtils.lerp(this.from[key], Number(key === next), blend))
      const a = this.actions[key]
      if (!a) continue
      a.setEffectiveWeight(w)
      if (w <= 0) continue
      const duration = a.getClip().duration
      if (key === 'walk' || key === 'run') a.time = this.phase * duration
      else if (key === 'idle') a.time = (a.time + dt * rate) % duration
      else
        a.time = Math.min(
          duration - 1e-7,
          a.time + (dt * rate * duration) / (key === 'jump' ? 0.9 : 0.35),
        )
    }
    this.mixer.update(0)
  }
  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.mixer.getRoot())
  }
}
export type Sample = Tuning & {
  kind: Trial
  steps: number
  distance: number
  peak: number
  touch: number
  slip: number | null
  contacts: number
}
function track() {
  return new Walker(
    [
      { plane: true, y: 0 },
      { x: 0, y: 1, z: -end - 0.5, w: 6, h: 2, d: 1 },
      { x: 0, y: 1, z: 4.5, w: 6, h: 2, d: 1 },
    ],
    (_, i) => i === 0,
    { x: 0, y: skin, z: 0 },
  )
}
export class Runner {
  readonly actor
  readonly animation: Animator
  private feet: T.Bone[] = []
  private soles = [new T.Vector3(), new T.Vector3()]
  private lastSole: (number | null)[] = []
  private baseOffset: number
  private world: Walker
  private totalSlip = 0
  contacts = 0
  distance = 0
  speed = 0
  peak = 0
  touch = 0
  rising = false
  facing = 1
  get grounded() {
    return this.world.grounded
  }
  get point() {
    return this.world.foot
  }
  get steps() {
    return this.world.steps
  }
  get gap() {
    return Math.max(0, this.point.y - skin)
  }
  get slip() {
    return this.contacts ? (this.totalSlip * 1000) / this.contacts : null
  }
  constructor(
    file: Character,
    nuri: boolean,
    options: Options = defaults,
    mapping = autoMap(file),
  ) {
    this.actor = bindActor(file.model)
    this.actor.apply({ ...options, model: true })
    this.baseOffset = this.actor.pivot.position.y
    this.animation = new Animator(file, mapping)
    this.world = track()
    if (nuri)
      this.feet = this.actor.joints.filter((b) => ['LeftFoot', 'RightFoot'].includes(b.name))
    this.actor.root.position.copy(this.point)
  }
  reset() {
    this.world.dispose()
    this.world = track()
    this.facing = 1
    this.actor.root.rotation.y = 0
    this.actor.root.position.copy(this.point)
    this.actor.pivot.position.y = this.baseOffset
    this.animation.reset()
    this.lastSole = []
    this.rising = false
    this.speed = this.distance = this.peak = this.touch = this.contacts = this.totalSlip = 0
  }
  step(gait: Gait, jump: boolean, tune: Tuning, back = false) {
    const { z, y } = this.point,
      ground = this.grounded
    if (jump) this.world.jump()
    this.world.advance(dt, {
      x: 0,
      y: 0,
      z: (back ? 1 : -1) * (gait === 'walk' ? speeds.walk / speeds.run : gait === 'run' ? 1 : 0),
    })
    const moved = Math.abs(this.point.z - z)
    this.speed = moved / dt
    this.distance += moved
    this.peak = Math.max(this.peak, this.gap)
    this.rising = this.point.y > y
    if (!ground && this.grounded) this.touch = this.steps
    if (this.speed > 0.08) this.facing = this.point.z < z ? 1 : -1
    this.actor.root.position.copy(this.point)
    // 이 코스의 접지면은 항상 y=0이다. Rapier의 접촉 여유 오차가 밑창으로 전달되지 않게 한다.
    if (this.grounded) this.actor.root.position.y = skin
    this.actor.root.rotation.y = this.facing === 1 ? 0 : Math.PI
    this.animation.step(moved, this.grounded, tune)
    // 누리의 발목 아래 134 mm 지점을 추적한다. 같은 쪽 발이 연속으로 지면에 있는 경우만 센다.
    if (!this.feet.length) return
    this.actor.pivot.position.y = this.baseOffset
    let correction = 0
    this.feet.forEach((foot, i) => {
      const p = foot.localToWorld(this.soles[i].set(0, -0.134, 0))
      correction = Math.max(correction, -p.y)
    })
    // 회전 보간으로 밑창이 지면 아래에 들어갈 때 시각 모델만 위로 옮긴다.
    this.actor.pivot.position.y += correction
    this.soles.forEach((sole, i) => {
      const contact = this.grounded && sole.y + correction < 0.008
      const previous = this.lastSole[i]
      if (contact && previous != null && this.speed > 0.08) {
        this.totalSlip += Math.abs(sole.z - previous)
        this.contacts++
      }
      this.lastSole[i] = contact ? sole.z : null
    })
  }
  trial(kind: Trial, tune: Tuning): Sample | null {
    this.step(kind === 'jump' ? 'idle' : kind, kind === 'jump' && this.steps === 0, tune)
    // f32 누적 오차가 10m 경계에서 한 스텝을 추가하지 않도록 0.1mm까지 허용한다.
    if (
      kind === 'jump' ? !this.touch || this.animation.state !== 'idle' : this.distance < 10 - 0.0001
    )
      return null
    return {
      fade: tune.fade,
      rate: tune.rate,
      kind,
      steps: this.steps,
      distance: this.distance,
      peak: this.peak,
      touch: this.touch,
      slip: this.slip,
      contacts: this.contacts,
    }
  }
  dispose() {
    this.animation.dispose()
    this.world.dispose()
  }
}
