import { Vector3 } from 'three'
import { Walker, skin } from '../../systems/Walker'
import { dt } from '../03-physics/physics'
import type { Position } from '../02-character/follow'
import { routes, overlook, lake, type District } from './district'
export { routes, land, lengthOf, plaza, lake, overlook, type District } from './district'
export function routePoints(index: number, back: boolean) {
  const pts = routes[index].path.map(([x, z]) => new Vector3(x, skin, z))
  return back ? pts.reverse() : pts
}
export function isSafe(p: Pick<Position, 'x' | 'z'>) {
  return (
    Math.max(Math.abs(p.x), Math.abs(p.z)) < 148 &&
    (p.x < lake.left - 2 || p.x > lake.right + 2 || p.z < lake.near - 2 || p.z > lake.far + 2)
  )
}
export type Result = {
  route: number
  back: boolean
  seconds: number
  distance: number
  contacts: number
  finished: boolean
}
export class Walk extends Walker {
  route = 0
  back = false
  points = routePoints(0, false)
  next = 1
  ticks = 0
  distance = 0
  contacts = 0
  auto = false
  active = false
  arrived = false
  heading = 0
  free = false
  private testing = false
  private wasBlocked = false
  constructor(readonly district: District) {
    super(district.solids, (p, i) => i < district.floor.length && isSafe(p), routePoints(0, false)[0])
    this.start(0, false, false)
  }
  start(route: number, back: boolean, auto: boolean) {
    this.route = route
    this.back = back
    this.points = routePoints(route, back)
    this.place(this.points[0])
    this.ticks = this.distance = this.contacts = 0
    this.next = 1
    this.auto = this.active = auto
    this.free = this.arrived = this.testing = this.wasBlocked = false
    this.heading = this.bearing()
  }
  private bearing() {
    const p = this.points[this.next]
    return (Math.atan2(this.foot.x - p.x, this.foot.z - p.z) * 180) / Math.PI
  }
  resume(x: number, z: number) {
    this.place(new Vector3(x, skin, z))
    this.free = true
  }
  get waterTest() {
    return this.testing
  }
  testWater() {
    this.start(1, false, false)
    this.place(new Vector3(overlook[0], skin, overlook[1]))
    this.free = this.testing = true
    this.heading = 180
  }
  protected override move(input: Position) {
    const aim = this.points[this.next]
    const manual = input.x !== 0 || input.z !== 0
    if (manual) this.auto = this.testing = false
    if (manual && !this.arrived && !this.free) this.active = true
    const dir = this.testing
      ? new Vector3(0, 0, 1)
      : this.auto
        ? new Vector3(aim.x - this.foot.x, 0, aim.z - this.foot.z).normalize()
        : input
    if (this.auto) this.heading = this.bearing()
    const { x, z } = this.foot
    const before = this.recoveries
    super.move(dir)
    if (before !== this.recoveries) {
      this.auto = this.testing = this.active = false
      this.ticks = this.distance = this.contacts = 0
      this.next = 1
      this.free = true
      this.arrived = false
      return
    }
    if (!this.active) return
    this.ticks++
    this.distance += Math.hypot(x - this.foot.x, z - this.foot.z)
    const blocked =
      !!this.face &&
      this.face.index >= this.district.floor.length &&
      this.face.index < this.district.floor.length + this.district.buildings.length &&
      this.face.normal.y < 0.5
    if (blocked && !this.wasBlocked) this.contacts++
    this.wasBlocked = blocked
    // 자동 보행은 매 물리 스텝마다 모서리를 확인한다. 직접 걸을 때는 2m 안에 들면 통과한다.
    if (
      this.grounded &&
      Math.hypot(aim.x - this.foot.x, aim.z - this.foot.z) < (this.auto ? 0.035 : 2)
    ) {
      if (this.next === this.points.length - 1) {
        this.arrived = true
        this.auto = this.active = false
      } else this.next++
    }
    if (this.ticks >= 90 / dt && this.auto) {
      this.auto = this.active = false
      this.free = true
    }
  }
  result(): Result {
    return {
      route: this.route,
      back: this.back,
      seconds: this.ticks * dt,
      distance: this.distance,
      contacts: this.contacts,
      finished: this.arrived,
    }
  }
}

// 별도 월드에서 같은 컨트롤러를 사용한다. 화면에 있는 플레이어의 좌표와 타이머는 건드리지 않는다.
export function measureRoutes(district: District) {
  const w = new Walk(district)
  const results: Result[] = []
  const idle = new Vector3()
  try {
    for (const route of routes.keys())
      for (const back of [false, true]) {
        w.start(route, back, true)
        while (w.auto) w.advance(dt, idle)
        results.push(w.result())
      }
    return results
  } finally {
    w.dispose()
  }
}
