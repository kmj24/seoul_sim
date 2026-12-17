import { Color, MathUtils, Vector3 } from 'three'
import { type CitySettings } from '../04-city/city'
import { preset, readShot, type Pose } from '../04-city/framing'

export const periods = [
  { name: '정오', hour: 12 },
  { name: '노을', hour: 18 },
  { name: '밤', hour: 22 },
] as const
export const resolutions = [0, 512, 1024, 2048] as const
export const storageKey = 'seoul-sim.pilot.L10.comparison.v1'
export type Comparison = {
  version: 1
  city: CitySettings
  view: number
  pose: Pose
  hour: number
  roughness: number
  resolution: number
}
export function defaults(city: CitySettings): Comparison {
  return {
    version: 1,
    city: { ...city },
    view: 0,
    pose: preset(0, city),
    hour: 18,
    roughness: 0.22,
    resolution: 1024,
  }
}
export function readComparison(raw: string | null): Comparison | null {
  try {
    if (!raw) return null
    const { version, city, pose, view, hour, roughness, resolution } = JSON.parse(raw)
    if (version !== 1 || ![0, 1, 2, 3].includes(view) || !resolutions.some((r) => r === resolution))
      return null
    if (!Number.isFinite(hour) || hour < 0 || hour > 24 || !Number.isInteger(hour * 4)) return null
    if (!Number.isFinite(roughness) || roughness < 0.06 || roughness > 1) return null
    const shot = readShot(
      JSON.stringify({
        version,
        city,
        pose,
        options: { trees: true, lamps: true, trail: -1, back: false },
      }),
    )
    if (!shot) return null
    const clean = shot.city
    return {
      version,
      city: clean,
      pose: view === 3 ? shot.pose : preset(view, clean),
      view,
      hour,
      roughness,
      resolution,
    }
  } catch {
    return null
  }
}
export function timeText(hour: number) {
  const minutes = Math.round(hour * 60)
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}
// 학습용 가상 태양. 중심은 12시, 일출은 5시, 일몰은 19시로 둔다.
export function daylight(hour: number) {
  const offset = hour - 12
  const altitude = Math.abs(offset) === 7 ? 0 : 72 * Math.cos((Math.PI * offset) / 14)
  const day = MathUtils.smoothstep(altitude, -9, 32)
  const dusk = MathUtils.smoothstep(altitude, -14, 8) * (1 - MathUtils.smoothstep(altitude, 10, 39))
  const lamps = 1 - MathUtils.smoothstep(altitude, -4, 22)
  const night = 1 - MathUtils.smoothstep(altitude, -15, 0)
  const azimuth = MathUtils.degToRad(-5 + (6 - offset) * 14)
  const elevation = MathUtils.degToRad(altitude)
  const direction = new Vector3(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  )
  const mix = (dark: number, noon: number, sunset: number) =>
    new Color(dark).lerp(new Color(noon), day).lerp(new Color(sunset), dusk)
  return {
    altitude,
    direction,
    day,
    dusk,
    night,
    lamps,
    sky: mix(0x90acff, 0xf1f8ff, 0xffc6bb),
    bounce: mix(0x5563ac, 0xe9efff, 0x9a87c6),
    direct: mix(0xb4caff, 0xfff4df, 0xff9a4b),
    intensity: 2.7 * MathUtils.smoothstep(altitude, 0, 12),
    ambient: 0.64 + 1.16 * day + 0.11 * dusk,
    span: Math.round(360 - 88 * day),
    fog: mix(0x252f60, 0xd6edff, 0xfa9b86),
  }
}
export type Daylight = ReturnType<typeof daylight>
