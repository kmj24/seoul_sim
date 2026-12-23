import R from '@dimforge/rapier3d-compat'
import { Vector3, MathUtils } from 'three'
import { center, dt, halfSegment, radius } from './physics/physics'
import type { Position } from './movement/follow'
import type { Key } from './movement/movement'

export const speeds = { walk: 1.6, run: 4 } as const
export const skin = 0.012
export const cameraRadius = 0.22
const idle = { x: 0, y: 0, z: 0 }
const identity = { x: 0, y: 0, z: 0, w: 1 }
const filter = R.QueryFilterFlags.EXCLUDE_SENSORS
export type Solid = {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  yaw?: number
  hull?: [number, number][]
  ignoreCamera?: boolean
}
type Floor =
  | { plane: true; y: number }
  | { heights: Float32Array; rows: number; columns: number; width: number; depth: number; x: number; z: number }
export type Group = { colliders: R.Collider[]; blocks: Solid[] }
export type GroundTest = (p: Position, index: number) => boolean
export type Face = { point: Position; normal: Position; index: number }
export function direction(keys: ReadonlySet<Key>, yaw: number) {
  const a = MathUtils.degToRad(yaw)
  const x = Number(keys.has('D')) - Number(keys.has('A'))
  const z = Number(keys.has('S')) - Number(keys.has('W'))
  return new Vector3(x, 0, z).normalize().applyAxisAngle(new Vector3(0, 1, 0), a)
}

export class Walker {
  private world = new R.World({ x: 0, y: -9.8, z: 0 })
  private controller = this.world.createCharacterController(skin)
  private body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
  private capsule = this.world.createCollider(R.ColliderDesc.capsule(halfSegment, radius), this.body)
  private solids = new Map<number, R.Collider>()
  private serial = 0
  private indices = new Map<number, number>()
  // 이동과 카메라 검사 대상은 독립적이다. 줄기에 부딪혀도 시점은 유지한다.
  private cameraExcluded = new Set<number>()
  private blocksCamera = (c: R.Collider) => !this.cameraExcluded.has(c.handle)
  private sphere = new R.Ball(cameraRadius)
  private safe = new Vector3()
  get checkpoint() {
    return { x: this.safe.x, z: this.safe.z }
  }
  private vy = 0
  private pending = false
  private remainder = 0
  private previous = new Vector3()
  readonly foot = new Vector3()
  onStep?: (distance: number, grounded: boolean) => void
  grounded = true
  recoveries = 0
  steps = 0
  dropped = 0
  face: Face | null = null
  constructor(
    blocks: (Solid | Floor)[],
    private safeGround: GroundTest,
    start: Position,
    sensor?: R.ColliderDesc,
  ) {
    this.world.timestep = dt
    this.build(blocks)
    if (sensor) this.world.createCollider(sensor.setSensor(true))
    this.controller.setMaxSlopeClimbAngle(Math.PI / 6)
    this.controller.setMinSlopeSlideAngle(Math.PI / 5)
    this.controller.enableSnapToGround(0.12)
    this.setStep(0.45)
    this.place(start)
  }
  private build(blocks: (Solid | Floor)[]) {
    const colliders: R.Collider[] = []
    for (const block of blocks) {
      // 지면은 평면 또는 격자 하나로 등록한다.
      const description =
        'plane' in block
          ? new R.ColliderDesc(new R.HalfSpace({ x: 0, y: 1, z: 0 })).setTranslation(0, block.y, 0)
          : 'heights' in block
            ? R.ColliderDesc.heightfield(
                block.rows,
                block.columns,
                block.heights,
                { x: block.width, y: 1, z: block.depth },
                R.HeightFieldFlags.FIX_INTERNAL_EDGES,
              ).setTranslation(block.x, 0, block.z)
            : block.hull
              ? R.ColliderDesc.convexHull(
                  new Float32Array(block.hull.flatMap(([x, z]) => [x, block.y, z, x, block.y + block.h, z])),
                )
              : R.ColliderDesc.cuboid(block.w / 2, block.h / 2, block.d / 2)
                  .setTranslation(block.x, block.y, block.z)
                  .setRotation({
                    x: 0,
                    y: Math.sin((block.yaw ?? 0) / 2),
                    z: 0,
                    w: Math.cos((block.yaw ?? 0) / 2),
                  })
      const i = this.serial++
      // 구역 경계에 잘려 두께가 사라진 조각은 덩어리를 만들 수 없다. 이웃 칸이 나머지를 막는다.
      if (!description) continue
      const collider = this.world.createCollider(description)
      if ('ignoreCamera' in block && block.ignoreCamera) this.cameraExcluded.add(collider.handle)
      this.indices.set(collider.handle, i)
      this.solids.set(i, collider)
      colliders.push(collider)
    }
    return colliders
  }
  // 걷는 중에 충돌체를 더하고 뺀다. 자리를 옮기지 않은 채 한 번 갱신해 바로 다음 이동부터 반영한다.
  attach(blocks: Solid[]): Group {
    const colliders = this.build(blocks)
    if (colliders.length) this.world.step()
    return { colliders, blocks }
  }
  detach({ colliders }: Group) {
    for (const collider of colliders) {
      const i = this.indices.get(collider.handle)!
      if (this.face?.index === i) this.face = null
      this.indices.delete(collider.handle)
      this.cameraExcluded.delete(collider.handle)
      this.solids.delete(i)
      this.world.removeCollider(collider, false)
    }
    if (colliders.length) this.world.step()
  }
  get size() {
    return this.solids.size
  }
  setStep(height: number) {
    if (height > 0) this.controller.enableAutostep(height, 0.35, false)
    else this.controller.disableAutostep()
  }
  protected place(point: Position) {
    this.safe.copy(point)
    this.put(this.safe, true)
  }
  protected put(p: Position, grounded: boolean) {
    this.foot.copy(p)
    this.body.setTranslation({ x: p.x, y: p.y + center, z: p.z }, true)
    this.world.step()
    this.vy = 0
    this.grounded = grounded
    this.face = null
    this.suspend()
  }
  suspend() {
    this.remainder = 0
    this.previous.copy(this.foot)
    this.pending = false
  }
  jump() {
    if (this.grounded) this.pending = true
  }
  protected move(dir: Position) {
    const c = this.controller
    this.previous.copy(this.foot)
    if (this.pending) {
      this.vy = 4.5
      this.pending = false
    }
    this.vy = Math.max(-20, this.vy - 9.8 * dt)
    // 지면에서는 작은 하향 입력으로 발밑을 계속 검사한다. 오르막의 양의 Y 이동도 접지일 수 있다.
    c.computeColliderMovement(
      this.capsule,
      {
        x: dir.x * speeds.run * dt,
        y: this.grounded && this.vy < 0 ? -0.018 : this.vy * dt,
        z: dir.z * speeds.run * dt,
      },
      filter,
    )
    const delta = c.computedMovement()
    this.grounded = c.computedGrounded() && this.vy <= 0
    if (this.grounded) this.vy = 0
    const prior = this.face
    this.face = null
    for (let i = 0; i < c.numComputedCollisions(); i++) {
      const hit = c.computedCollision(i)
      if (!hit?.collider) continue
      const index = this.indices.get(hit.collider.handle)
      if (index === undefined) continue
      if (!this.face || hit.normal1.y < this.face.normal.y)
        this.face = { point: hit.witness1, normal: hit.normal1, index }
    }
    this.body.setNextKinematicTranslation({
      x: this.foot.x + delta.x,
      y: this.foot.y + center + delta.y,
      z: this.foot.z + delta.z,
    })
    this.world.step()
    // 정지하면 컨트롤러는 아래 방향만 검사한다. 이전 측면이 아직 가까운지 재확인한다.
    if (prior && prior.normal.y < 0.5 && (!this.face || this.face.normal.y > 0.7)) {
      const near = this.solids.get(prior.index)?.contactCollider(this.capsule, skin + 0.005)
      if (near && near.normal1.y < 0.5)
        this.face = { index: prior.index, point: near.point1, normal: near.normal1 }
    }
    this.steps++
    this.foot.copy(this.body.translation())
    this.foot.y -= center
    const { y } = this.foot
    // 절벽 끝과 장애물 모서리는 저장하지 않는다. 낙하하면 보간의 시작점도 되돌린다.
    if (
      this.grounded &&
      this.face &&
      this.safeGround(this.foot, this.face.index) &&
      this.face.normal.y > 0.99
    )
      this.safe.copy(this.foot)
    if (y < -3) {
      this.recoveries++
      this.put(this.safe, true)
    }
  }
  advance(seconds: number, dir: Position, movingSteps = Infinity) {
    this.remainder += seconds
    const n = Math.floor(this.remainder / dt + 1e-9)
    this.remainder = Math.max(0, this.remainder - n * dt)
    this.dropped += Math.max(0, n - 8) * dt
    // 한 프레임에 여러 스텝을 계산해도 자동 걷기는 정확히 지정된 횟수만 이동한다.
    for (let i = 0; i < Math.min(n, 8); i++) {
      const before = this.recoveries
      this.move(i < movingSteps ? dir : idle)
      // 복귀 순간의 순간이동을 보폭에 포함하지 않는다.
      this.onStep?.(
        before === this.recoveries
          ? Math.hypot(this.foot.x - this.previous.x, this.foot.z - this.previous.z)
          : 0,
        this.grounded,
      )
      if (this.recoveries !== before) break
    }
  }
  display() {
    return this.previous.clone().lerp(this.foot, this.remainder / dt)
  }
  // 카메라가 캐릭터 내부에서 출발한다. 본인과 센서는 두 검사 모두에서 제외한다.
  sight(origin: Position, dir: Position, limit: number, ball: boolean) {
    if (ball) {
      const hit = this.world.castShape(
        origin,
        identity,
        dir,
        this.sphere,
        0,
        limit,
        true,
        filter,
        undefined,
        this.capsule,
        undefined,
        this.blocksCamera,
      )
      if (hit) return { distance: hit.time_of_impact, index: this.indices.get(hit.collider.handle)! }
    } else {
      const hit = this.world.castRay(
        new R.Ray(origin, dir),
        limit,
        true,
        filter,
        undefined,
        this.capsule,
        undefined,
        this.blocksCamera,
      )
      if (hit) return { distance: hit.timeOfImpact, index: this.indices.get(hit.collider.handle)! }
    }
    return null
  }
  dispose() {
    this.world.free()
  }
}

// 각도만 부드럽게 따라가고 시선의 원점은 매번 캡슐 내부에 고정한다.
export function constrainCamera(
  world: Walker,
  foot: Position,
  yaw: number,
  pitch: number,
  limit: number,
  ball: boolean,
  last: number,
  seconds: number,
) {
  const a = MathUtils.degToRad(yaw),
    b = MathUtils.degToRad(pitch)
  const dir = new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b))
  const origin = new Vector3(foot.x, foot.y + 1.24, foot.z)
  const hit = world.sight(origin, dir, limit, ball)
  const allowed = hit ? Math.max(0, hit.distance - 0.035) : limit
  // 접근 시 즉시 당기고 장애물이 사라질 때만 감쇠한다.
  const distance = Math.min(allowed, last + (limit - last) * -Math.expm1(-9 * seconds))
  return { origin, dir, hit, distance, position: origin.clone().addScaledVector(dir, distance) }
}
