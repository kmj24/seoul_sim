// 누리 전용 제자리 동작. +Z가 전방, 각도는 라디안, 길이는 원본 모델의 m.
import * as T from 'three'

const tau = Math.PI * 2,
  scale = 1.72 / 1.6
const leg = 0.264,
  shin = 0.266
const specs = [
  ['Idle', 3],
  ['Walk', 0.8, 1.04, 0.52],
  ['Run', 0.56, 1.9, 0.31],
  ['Jump', 0.9],
  ['Land', 0.35],
]

// 발목의 목표 위치로부터 허벅지와 종아리의 각도를 구한다. 무릎은 앞으로 굽힌다.
function solve(down, forward) {
  const span = Math.hypot(down, forward)
  const knee = Math.acos(
    T.MathUtils.clamp((span * span - leg * leg - shin * shin) / (2 * leg * shin), -1, 1),
  )
  const thigh =
    -Math.atan2(forward, down) - Math.atan2(shin * Math.sin(knee), leg + shin * Math.cos(knee))
  return [thigh, knee, -thigh - knee]
}
function pose(name, t, stride, duty) {
  const tracks = {}
  function turn(b, x = 0, y = 0, z = 0) {
    tracks[b + '.quaternion'] = new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray()
  }
  const run = name === 'Run',
    air = name === 'Jump',
    landing = name === 'Land'
  const wave = Math.sin(t * tau),
    arc = Math.sin(Math.PI * t)
  const compress = landing ? Math.sin(Math.PI * Math.pow(t, 0.7)) ** 2 : 0
  const down = stride
    ? run
      ? 0.426 + 0.049 * Math.cos(t * tau * 2)
      : 0.478 + 0.046 * Math.cos(t * tau * 2)
    : 0.53 - (air ? 0.035 * arc : landing ? 0.125 * compress : 0.004 * (1 - Math.cos(t * tau)))
  tracks['Hips.position'] = [0, down - 0.53, 0]
  turn(
    'Spine',
    stride ? (run ? 0.24 : 0.085) : 0.29 * compress + (air ? 0.15 * arc : 0.025 * wave),
    stride ? 0.11 * wave : 0,
  )
  turn('Head', stride ? (run ? -0.12 : -0.04) : -0.14 * compress, name === 'Idle' ? 0.15 * wave : 0)
  for (const side of [1, -1]) {
    const prefix = side === 1 ? 'Left' : 'Right'
    let z = 0,
      lift = 0,
      swing = 0,
      arm = 0,
      elbow = 0,
      spread = 0.05
    if (stride) {
      const p = ((t + (side === 1 ? 0.5 : 1)) % 1) - 0.5
      // 지지 구간은 몸이 전진한 만큼 발을 뒤로 보낸다. 나머지 구간은 발을 들어 되돌린다.
      const u = T.MathUtils.clamp(((p - duty / 2 + 1) % 1) / (1 - duty), 0, 1)
      const stance = Math.abs(p) <= duty / 2
      swing = stance ? 0 : Math.sin(Math.PI * u)
      z = ((stance ? -p : (u - 0.5) * duty - 0.065 * Math.sin(tau * u)) * stride) / scale
      lift = (run ? 0.215 : 0.095) * swing
      // 다리가 닿을 수 있는 범위 안으로 유각기의 발목을 올린다.
      lift = Math.max(lift, down - Math.sqrt(Math.max(0, 0.5299 ** 2 - z * z)))
      arm = side * (run ? -0.88 : -0.51) * wave + (run ? 0.39 : 0.12)
      elbow = run ? -1.06 : -0.29
      spread = run ? 0.14 : 0.09
    } else if (air) {
      z = side * 0.178 * arc
      lift = (side === 1 ? 0.175 : 0.082) * arc
      arm = -0.64 * arc + side * 0.34 * arc
      elbow = -0.45 * arc
      spread += 0.72 * arc
    } else {
      arm = landing ? 0.35 * compress : 0.06 * wave
      elbow = -0.12 - 0.32 * compress
      spread += 0.28 * compress
    }
    const [a, b, c] = solve(down - lift, z)
    turn(prefix + 'UpLeg', a)
    turn(prefix + 'Leg', b)
    turn(prefix + 'Foot', c + (air ? 0.18 * arc : (run ? 0.33 : 0.16) * swing))
    turn(prefix + 'Arm', arm, 0, side * spread)
    turn(prefix + 'ForeArm', elbow)
  }
  return tracks
}

export function makeClips() {
  return specs.map(([name, duration, stride, duty]) => {
    const n = Math.round(duration * 120)
    const times = Array.from({ length: n + 1 }, (_, i) => (i / n) * duration)
    const frames = times.map((_, i) => pose(name, i / n, stride, duty))
    const tracks = Object.keys(frames[0]).map((key) => {
      const Track = key.endsWith('.position') ? T.VectorKeyframeTrack : T.QuaternionKeyframeTrack
      return new Track(
        key,
        times,
        frames.flatMap((frame) => frame[key]),
      )
    })
    return new T.AnimationClip(name, duration, tracks)
  })
}
