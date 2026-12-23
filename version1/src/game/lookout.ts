import routes from '../world/east/routes.json'
import { tower } from '../world/site'
import { around } from '../world/tower'
import type { Point } from '../world/zones'

// up은 감상할 수 있는 가장 낮은 시선이다. 음수면 그만큼 올려다봐야 한다. aim은 시선 맞추기가 고르는 각도다.
export type Spot = Point & {
  enter: number
  leave: number
  up: number
  aim: number
  name: string
  // 안내 버튼에 쓰는 대상과 행동
  target: string
  call: string
}
const range = { enter: 2.2, leave: 2.9 }
const [gateX, gateZ] = around(0, 0, 12)
// 한 바퀴 길이 동쪽 끝에서 꺾이는 곳. 나무가 타워를 가리지 않는다.
const [eastX, eastZ] = routes.loop.line[6]
// 게임에서 정한 전망 위치
export const spots = {
  // 합류점에서 호숫길을 따라 약 6.4m. 누리가 타워를 가리지 않을 만큼만 올려다본다.
  lake: {
    x: -5.83,
    z: -23.37,
    ...range,
    up: 10,
    aim: -12,
    name: '석촌호수 동호 · 남측 산책로',
    target: '타워',
    call: '롯데월드타워 감상하기',
  },
  // 산책로에서 동문으로 가는 포장 위. 벽에서 12m 떨어져 꼭대기를 올려다본다.
  gate: {
    x: gateX,
    z: gateZ,
    ...range,
    up: -30,
    aim: -48,
    name: '롯데월드타워 동문 앞',
    target: '꼭대기',
    call: '꼭대기 올려다보기',
  },
  // 호수를 길게 사이에 두고 타워를 본다.
  east: {
    x: eastX,
    z: eastZ,
    ...range,
    up: 10,
    aim: -12,
    name: '석촌호수 동호 · 동쪽 끝',
    target: '호수와 타워',
    call: '호수와 타워 감상하기',
  },
} satisfies Record<string, Spot>
export type SpotId = keyof typeof spots
export const spotIds = Object.keys(spots) as SpotId[]
export const overlook = spots.lake
export type Prompt = 'away' | 'air' | 'left' | 'right' | 'up' | 'ready' | 'visited'
export function towerYaw(p: Point) {
  return (Math.atan2(p.x - tower[0], p.z - tower[1]) * 180) / Math.PI
}

export class Lookout {
  private near = false
  private aligned = false
  private consumed = false
  visited: boolean

  constructor(
    resumeWalk = false,
    private readonly spot: Spot = overlook,
  ) {
    this.visited = resumeWalk
    this.consumed = resumeWalk
  }

  update(p: Point, yaw: number, pitch: number, grounded: boolean, revisit = false): Prompt {
    const distance = Math.hypot(p.x - this.spot.x, p.z - this.spot.z)
    this.near = distance <= (this.near ? this.spot.leave : this.spot.enter)
    if (!this.near) {
      this.consumed = false
      this.aligned = false
      return 'away'
    }
    if (this.consumed && !revisit) return 'visited'
    // 마우스를 여러 바퀴 돌려도 짧은 쪽 회전을 안내한다.
    const delta = ((((towerYaw(p) - yaw) % 360) + 540) % 360) - 180
    const limit = this.aligned ? 16 : 12
    const down = pitch > this.spot.up + (this.aligned ? 4 : 0)
    this.aligned = !down && Math.abs(delta) <= limit
    if (!grounded) return 'air'
    if (this.aligned) return 'ready'
    if (Math.abs(delta) > limit) return delta > 0 ? 'left' : 'right'
    return 'up'
  }

  // 화면의 마지막 React 상태와 별개로 입력 시점의 물리 좌표와 시선을 확인한다.
  observe(active: boolean, p: Point, yaw: number, pitch: number, grounded: boolean, revisit = false) {
    if (!active || this.update(p, yaw, pitch, grounded, revisit) !== 'ready') return false
    this.consumed = true
    this.visited = true
    return true
  }
}
