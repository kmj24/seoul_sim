import R from '@dimforge/rapier3d-compat'
import { Walker, skin } from '../../systems/Walker'
export { skin, cameraRadius, direction, constrainCamera, type Face } from '../../systems/Walker'

export const lanes = [
  { name: '벽', x: -7.5, color: 0x4674d6 },
  { name: '턱', x: -2.5, color: 0xeb8633 },
  { name: '경사로', x: 2.5, color: 0x14a598 },
  { name: '난간', x: 7.5, color: 0x6c65c9 },
]
export const rise = 1.2,
  run = 3,
  angle = Math.atan2(rise, run)
// 렌더링과 물리가 같은 치수·회전을 사용한다. 길이는 모두 m다.
function block(
  lane: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt = 0,
) {
  return { lane, x, y, z, w, h, d, tilt }
}
export const blocks = [
  block(-1, 0, -0.25, 0, 24, 0.5, 22),
  block(0, -7.5, 1.6, 0, 4, 3.2, 0.4),
  block(1, -2.5, 0.19, 0, 4, 0.38, 2),
  block(2, 2.5, rise / 2, 0, 4, rise, 1),
  ...[-1, 1].map((sign) => {
    // 경사면 중심에서 법선 반대 방향으로 두께의 절반만큼 상자 중심을 옮긴다.
    const half = 0.65
    return block(
      2,
      2.5,
      rise / 2 - half * Math.cos(angle),
      sign * (2 - half * Math.sin(angle)),
      4,
      half * 2,
      Math.hypot(run, rise),
      sign * angle,
    )
  }),
  ...[-1.9, 0, 1.9].map((dx) => block(3, 7.5 + dx, 0.63, 0, 0.14, 1.26, 0.16)),
  ...[0.49, 1.19].map((y) => block(3, 7.5, y, 0, 4, 0.14, 0.18)),
]

export class CourseWorld extends Walker {
  constructor() {
    super(
      blocks,
      (p, i) => i === 0 && Math.abs(p.x) < 11 && Math.abs(p.z) < 10,
      { x: lanes[2].x, y: skin, z: 6 },
      R.ColliderDesc.cuboid(11, 2, 0.15).setTranslation(0, 2, 6),
    )
  }
  spawn(lane: number, side: number) {
    this.place({ x: lanes[lane].x, y: skin, z: 6 * side })
  }
  drop() {
    this.put({ x: this.foot.x, y: 1, z: 12.5 }, false)
  }
}
