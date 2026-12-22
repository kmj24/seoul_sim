import { lake, lengthOf, plaza, routes } from '../../systems/city/district'

export const walkLength = lengthOf(1)
export function listener(metres: number) {
  const d = Math.min(walkLength, Math.max(metres, 0))
  const corner = routes[1].path[1]
  const first = corner[1] - plaza[1]
  const x = plaza[0] + Math.max(0, d - first)
  const z = plaza[1] + Math.min(d, first)
  const cityDistance = Math.hypot(x - plaza[0], z - plaza[1])
  const shoreDistance = lake.near - z
  // 가까운 쪽의 비중이 크다. 호숫가에 도착해도 광장의 잔향은 조금 남는다.
  const shore = cityDistance / (cityDistance + shoreDistance)
  return { x, z, cityDistance, shoreDistance, shore, city: 1 - shore }
}

// 같은 시드의 잡음을 두 대역으로 걸러 먼 차 소리와 잔물결을 만든다.
export function synth(samples: Float32Array, rate: number, shore: boolean) {
  let seed = shore ? 319 : 791,
    low = 0,
    soft = 0
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    low += (noise - low) * 0.032
    soft += (noise - soft) * 0.26
    const t = i / rate
    const fade = Math.min(1, i / (rate * 0.04), (samples.length - 1 - i) / (rate * 0.04))
    let value: number
    if (shore) {
      const surf = 0.48 + 0.22 * Math.sin(3.14 * t) + 0.14 * Math.sin(5.5 * t)
      const drop = t % 1.6
      value =
        (soft - low) * 0.28 * surf +
        low * 0.16 +
        0.038 * Math.sin(6.28 * drop * (510 + drop * 700)) * Math.exp(-drop * 14)
    } else {
      const passing = 0.72 - 0.31 * Math.cos(1.57 * t)
      const chirp = (t + 0.4) % 4
      value = low * 0.43 * passing + 0.012 * Math.sin(6.28 * (79 * t + Math.sin(t * 1.57) * 4))
      if (chirp < 0.24)
        value +=
          0.016 * Math.sin(6.28 * chirp * (1540 + chirp * 920)) * Math.sin((chirp * Math.PI) / 0.24)
    }
    samples[i] = value * fade
  }
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode }
const active = new Set<AudioBufferSourceNode>()
export function sourceCount() {
  return active.size
}
export function ambience(create = () => new AudioContext()) {
  let context: AudioContext | null = null
  const voices: Voice[] = []
  let position = 0,
    master = 0.5
  function move(d: number) {
    position = d
    if (!context) return
    const { city, shore } = listener(d)
    const weights = [city, shore]
    voices.forEach(({ gain }, i) =>
      gain.gain.setTargetAtTime(master * weights[i], context!.currentTime, 0.065),
    )
  }
  function stop() {
    const old = context
    context = null
    for (const { source, gain } of voices.splice(0)) {
      source.stop()
      source.disconnect()
      gain.disconnect()
      active.delete(source)
    }
    if (old) void old.close().catch(() => {})
  }
  async function start() {
    if (context) return
    const ctx = create()
    context = ctx
    try {
      await ctx.resume()
      if (context !== ctx) return
      for (const shore of [false, true]) {
        const source = ctx.createBufferSource()
        const buffer = ctx.createBuffer(1, 8 * ctx.sampleRate, ctx.sampleRate)
        synth(buffer.getChannelData(0), ctx.sampleRate, shore)
        source.buffer = buffer
        source.loop = true
        const gain = ctx.createGain()
        gain.gain.value = 0
        source.connect(gain)
        gain.connect(ctx.destination)
        source.start()
        active.add(source)
        voices.push({ source, gain })
      }
      move(position)
    } catch (error) {
      if (context !== ctx) return
      stop()
      throw error
    }
  }
  return {
    start,
    move,
    stop,
    volume(level: number) {
      master = level
      move(position)
    },
  }
}
