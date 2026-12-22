// 초 단위 고정 스텝. 한 프레임에 최대 8번까지 따라잡고 초과한 시간은 기록한다.
export const step = 1 / 60
export type Key = 'W' | 'A' | 'S' | 'D'
export const initialMotion = () => ({
  x: 0,
  z: 0,
  y: 0,
  prevY: 0,
  vy: 0,
  jumps: 0,
  jumpPending: false,
  prevX: 0,
  prevZ: 0,
  distance: 0,
  remainder: 0,
  dropped: 0,
  steps: 0,
})
type Motion = ReturnType<typeof initialMotion>

// 키를 누른 순간만 예약한다. 아직 계산할 스텝이 없으면 다음 프레임까지 보관한다.
export function requestJump(m: Motion) {
  if (m.y === 0 && m.vy === 0) m.jumpPending = true
}

export function advance(m: Motion, dt: number, keys: ReadonlySet<Key>, speed: number, yaw: number) {
  m.remainder += dt
  const count = Math.floor(m.remainder / step + 1e-9)
  m.remainder = Math.max(0, m.remainder - count * step)
  m.dropped += Math.max(0, count - 8) * step
  const right = Number(keys.has('D')) - Number(keys.has('A'))
  const forward = Number(keys.has('W')) - Number(keys.has('S'))
  const heading = (yaw * Math.PI) / 180
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  // 카메라가 바라보는 수평 전방과 오른쪽을 합친다. 대각선도 속력이 같다.
  const unit = (speed * step) / Math.max(1, Math.hypot(right, forward))
  const dx = (right * cos - forward * sin) * unit,
    dz = (-right * sin - forward * cos) * unit
  for (let i = 0; i < Math.min(count, 8); i++) {
    m.prevY = m.y
    // P2의 평면 실험용 포물선이다. P3에서 Rapier의 접지 판정과 충돌로 교체한다.
    if (m.jumpPending) {
      m.jumpPending = false
      m.vy = 5
      m.jumps++
    }
    if (m.vy !== 0 || m.y > 0) {
      m.vy -= 12 * step
      m.y = Math.max(0, m.y + m.vy * step)
      if (m.y === 0) m.vy = 0
    }
    m.prevX = m.x
    m.prevZ = m.z
    m.x += dx
    m.z += dz
    m.distance += Math.hypot(dx, dz)
    m.steps++
  }
}

// 화면에 그리는 위치만 보간한다. 다음 계산의 시작점은 m.x, m.z다.
export function displayPosition(m: Motion) {
  const t = m.remainder / step
  return {
    y: m.prevY + (m.y - m.prevY) * t,
    x: m.prevX + (m.x - m.prevX) * t,
    z: m.prevZ + (m.z - m.prevZ) * t,
  }
}

export function compare(speed: number, yaw: number) {
  const straight = new Set<Key>(['W']),
    diagonal = new Set<Key>(['W', 'D'])
  return [30, 60, 120].map((hz) => {
    const a = initialMotion(),
      b = initialMotion()
    for (let n = 0; n < hz * 10; n++) {
      advance(a, 1 / hz, straight, speed, yaw)
      advance(b, 1 / hz, diagonal, speed, yaw)
    }
    const expected = speed * 10
    const error =
      (100 * Math.max(Math.abs(a.distance - expected), Math.abs(b.distance - expected))) / expected
    return { hz, straight: a.distance, diagonal: b.distance, error, steps: a.steps }
  })
}
