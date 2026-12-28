import { direction, speeds } from '../Walker'
import type { Key } from './movement'

// 키보드와 화면 방향 패드를 합쳐 정규화한 뒤 속도 비율을 적용한다.
export class WalkControls {
  private keys = new Set<Key>()
  private shifts = new Set<string>()
  private pad = new Map<number, Key>()
  runToggle = false
  get held() {
    return new Set([...this.keys, ...this.pad.values()])
  }
  get running() {
    return this.runToggle || this.shifts.size > 0
  }
  vector(yaw: number, allowWalk = true) {
    const dir = direction(this.held, yaw)
    return allowWalk && !this.running ? dir.multiplyScalar(speeds.walk / speeds.run) : dir
  }
  key(code: string, down: boolean) {
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (down) this.shifts.add(code)
      else this.shifts.delete(code)
    }
    if (!/^Key[WASD]$/.test(code)) return
    const k = code.slice(3) as Key
    if (down) this.keys.add(k)
    else this.keys.delete(k)
  }
  press(id: number, key?: Key) {
    if (key) this.pad.set(id, key)
    else this.pad.delete(id)
  }
  clear = () => {
    this.keys.clear()
    this.shifts.clear()
    this.pad.clear()
  }
}
