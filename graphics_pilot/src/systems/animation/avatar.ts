import type { Object3D } from 'three'
import type { Footfall, Motion } from './profile'

// 캡슐 대신 표시할 캐릭터. 물리 스텝마다 수평 이동량과 접지 상태를 받아 동작을 고른다.
export type Avatar = {
  root: Object3D
  reset(): void
  clip(): Motion
  step(distance: number, grounded: boolean): Footfall | null
  dispose(): void
}
