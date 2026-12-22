import { tower } from '../world/site'
import type { Point } from '../world/zones'

// 게임에서 정한 전망 위치. 합류점에서 호숫길을 따라 약 6.4m.
export const overlook = { x: -5.83, z: -23.37, enter: 2.2, leave: 2.9 }
export type Prompt = 'away' | 'air' | 'left' | 'right' | 'up' | 'ready' | 'visited'
export function towerYaw(p: Point) {
  return (Math.atan2(p.x - tower[0], p.z - tower[1]) * 180) / Math.PI
}

export class Lookout {
  private near = false
  private aligned = false
  private consumed = false
  visited: boolean

  constructor(resumeWalk = false) {
    this.visited = resumeWalk
    this.consumed = resumeWalk
  }

  update(p: Point, yaw: number, pitch: number, grounded: boolean, revisit = false): Prompt {
    const distance = Math.hypot(p.x - overlook.x, p.z - overlook.z)
    this.near = distance <= (this.near ? overlook.leave : overlook.enter)
    if (!this.near) {
      this.consumed = false
      this.aligned = false
      return 'away'
    }
    if (this.consumed && !revisit) return 'visited'
    // 마우스를 여러 바퀴 돌려도 짧은 쪽 회전을 안내한다.
    const delta = ((((towerYaw(p) - yaw) % 360) + 540) % 360) - 180
    const limit = this.aligned ? 16 : 12
    const down = pitch > (this.aligned ? 14 : 10)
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
