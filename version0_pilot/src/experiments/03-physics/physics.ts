import R from '@dimforge/rapier3d-compat'

// StrictMode 재마운트와 빠른 장면 왕복에서도 WASM 초기화는 한 번만 공유한다.
let ready: Promise<void> | undefined
export function initPhysics() {
  return (ready ??= R.init().catch((error) => {
    ready = undefined
    throw error
  }))
}

export const dt = 1 / 60
export const radius = 0.36,
  halfSegment = 0.5,
  center = halfSegment + radius
export const defaults = { gravity: 9.8, speed: 5 }
export type Trial = { gravity: number; speed: number; peak: number; seconds: number }
export function prediction({ gravity, speed }: typeof defaults) {
  return { peak: speed ** 2 / (2 * gravity), seconds: (2 * speed) / gravity }
}

export class JumpWorld {
  private world = new R.World({ x: 0, y: -defaults.gravity, z: 0 })
  private floor = this.world.createCollider(
    R.ColliderDesc.cuboid(20, 0.1, 20).setTranslation(0, -0.1, 0),
  )
  private body = this.world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(0, center, 0)
      .lockRotations()
      .setCanSleep(false)
      // 최대 초속 8m라면 한 스텝에 약 13.3cm다. 15cm 안의 바닥을 미리 고려한다.
      .setSoftCcdPrediction(0.15),
  )
  private capsule = this.world.createCollider(R.ColliderDesc.capsule(halfSegment, radius), this.body)
  private remainder = 0
  private previous = 0
  private pending = false
  private ticks = 0
  private records = new Map<number, Trial>()
  config = { ...defaults }
  height = 0
  velocity = 0
  grounded = false
  jumps = 0
  steps = 0
  dropped = 0
  peak = 0

  constructor() {
    this.world.timestep = dt
    // 첫 입력 전에도 실제 접촉쌍을 읽을 수 있게 한다. 준비 스텝은 기록에서 제외한다.
    this.world.step()
    this.readBody()
  }

  private readBody() {
    const speed = this.body.linvel().y
    this.velocity = Math.abs(speed) < 1e-5 ? 0 : speed
    this.height = Math.max(0, this.body.translation().y - center)
    this.grounded = false
    // 이륙 첫 스텝에 남는 접점과 착지 직전의 예측 접점을 제외한다.
    if (this.velocity !== 0) return
    this.world.contactPair(this.capsule, this.floor, (m, flipped) => {
      // 캡슐에서 바닥으로 향하도록 법선의 부호를 정렬한다.
      if (m.numSolverContacts() > 0 && m.normal().y * (flipped ? -1 : 1) < -0.7) this.grounded = true
    })
  }
  get locked() {
    return this.pending || !this.grounded
  }
  configure(config: typeof defaults) {
    if (this.locked) return
    if (config.speed !== this.config.speed) this.records.clear()
    this.config = { ...config }
    this.world.gravity = { x: 0, y: -config.gravity, z: 0 }
    this.peak = this.records.get(config.gravity)?.peak ?? 0
    this.ticks = 0
  }
  requestJump() {
    if (!this.locked) this.pending = true
  }
  private step() {
    this.previous = this.height
    if (this.pending) {
      this.pending = false
      this.jumps++
      this.ticks = this.peak = 0
      this.body.setLinvel({ x: 0, y: this.config.speed, z: 0 }, true)
    }
    this.world.step()
    this.steps++
    this.readBody()
    if (!this.grounded || this.ticks) {
      this.ticks++
      this.peak = Math.max(this.peak, this.height)
      if (this.grounded) {
        this.records.set(this.config.gravity, {
          ...this.config,
          peak: this.peak,
          seconds: this.ticks * dt,
        })
        this.ticks = 0
      }
    }
  }
  advance(seconds: number) {
    this.remainder += seconds
    const count = Math.floor(this.remainder / dt + 1e-9)
    this.remainder = Math.max(0, this.remainder - count * dt)
    this.dropped += Math.max(0, count - 8) * dt
    for (let i = 0; i < Math.min(8, count); i++) this.step()
  }
  suspend() {
    this.pending = false
    this.remainder = 0
    this.previous = this.height
  }
  get displayHeight() {
    return this.previous + ((this.height - this.previous) * this.remainder) / dt
  }
  // UI를 갱신할 때만 기록을 복사한다.
  snapshot() {
    return {
      config: this.config,
      locked: this.locked,
      grounded: this.grounded,
      velocity: this.velocity,
      height: this.height,
      peak: this.peak,
      seconds: this.ticks ? this.ticks * dt : this.records.get(this.config.gravity)?.seconds,
      jumps: this.jumps,
      steps: this.steps,
      dropped: this.dropped,
      records: new Map(this.records),
    }
  }
  dispose() {
    this.world.free()
  }
}
