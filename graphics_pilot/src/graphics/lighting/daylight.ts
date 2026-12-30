import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import type { Variant } from '../../experiment'

export const sunOffset = new T.Vector3(-42, 76, -36)
export const hemisphereDefault = 1.74
export const asset = 'lighting/pretoria_gardens_1k.hdr'
export type Lighting = { intensity: number; hemisphere: number; rotation: number }
export const off: Lighting = { intensity: 0, hemisphere: hemisphereDefault, rotation: 0 }
export const added: Lighting = { ...off, intensity: 0.7 }
export const balanced: Lighting = { ...added, hemisphere: 0.85 }
const up = new T.Vector3(0, 1, 0)

// Three의 equirectUv 역변환. HDR 파일의 첫 행은 천정, 아래로 갈수록 고도가 낮아진다.
export function daylightSource(buffer: ArrayBuffer) {
  const { width, height, data } = new HDRLoader().setDataType(T.FloatType).parse(buffer)
  if (
    !width ||
    !height ||
    width !== 2 * height ||
    !(data instanceof Float32Array) ||
    data.length !== width * height * 4
  )
    throw Error('HDR 규격 오류')
  const pixels = new Uint16Array(data.length)
  let peak = 0,
    index = 0
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    if (l > peak) {
      peak = l
      index = i / 4
    }
    // 태양의 직접광은 기존 그림자 광원에서 처리한다. 색 비율을 유지한 채 과도한 광량만 제한한다.
    const gain = 12 / Math.max(12, data[i], data[i + 1], data[i + 2])
    for (let k = 0; k < 3; k++) pixels[i + k] = T.DataUtils.toHalfFloat(data[i + k] * gain)
    pixels[i + 3] = 0x3c00
  }
  if (!peak) throw Error('빈 환경맵')
  const longitude = (((index % width) + 0.5) / width - 0.5) * 2 * Math.PI
  const altitude = (0.5 - (Math.floor(index / width) + 0.5) / height) * Math.PI
  const source = new T.Vector3(
    Math.cos(altitude) * Math.cos(longitude),
    Math.sin(altitude),
    Math.cos(altitude) * Math.sin(longitude),
  )
  const texture = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType)
  texture.flipY = true
  texture.mapping = T.EquirectangularReflectionMapping
  texture.colorSpace = T.LinearSRGBColorSpace
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return { texture, source }
}

// 수평선을 유지하며 방위각을 맞춘 다음, 작은 고도 오차만 보정한다.
export function alignDaylight(source: T.Vector3, offset: number) {
  const azimuth = (v: T.Vector3) => Math.atan2(v.x, v.z)
  const yaw = new T.Quaternion().setFromAxisAngle(up, azimuth(sunOffset) - azimuth(source))
  const tilt = new T.Quaternion().setFromUnitVectors(
    source.clone().applyQuaternion(yaw),
    sunOffset.clone().normalize(),
  )
  return new T.Quaternion().setFromAxisAngle(up, T.MathUtils.degToRad(offset)).multiply(tilt).multiply(yaw)
}

export type EnvironmentMap = { texture: T.Texture; source: T.Vector3; dispose: () => void }
export async function loadDaylight(renderer: T.WebGLRenderer, signal: AbortSignal): Promise<EnvironmentMap> {
  const response = await fetch(import.meta.env.BASE_URL + asset, { signal })
  if (!response.ok) throw Error('HDR 다운로드 실패')
  const buffer = await response.arrayBuffer()
  signal.throwIfAborted()
  const { texture, source } = daylightSource(buffer)
  const generator = new T.PMREMGenerator(renderer)
  try {
    const target = generator.fromEquirectangular(texture)
    return { source, texture: target.texture, dispose: () => target.dispose() }
  } finally {
    generator.dispose()
    texture.dispose()
  }
}

export class Daylight {
  private map?: EnvironmentMap
  private request?: AbortController
  private task = Promise.resolve()
  private options = off
  private active: Variant = 'A'
  private failed = false
  private rotation = new T.Euler()
  constructor(
    private scene: T.Scene,
    private hemisphere: T.HemisphereLight,
    private load: (signal: AbortSignal) => Promise<EnvironmentMap>,
  ) {}
  setB(options: Lighting) {
    this.options = { ...options }
    this.failed = false
    if (!options.intensity) {
      this.request?.abort()
      this.request = undefined
      const previous = this.map
      this.map = undefined
      this.apply(this.active)
      previous?.dispose()
      this.task = Promise.resolve()
    } else if (!this.map && !this.request) {
      const request = (this.request = new AbortController())
      this.task = this.prepare(request)
    } else if (this.map) this.orient()
    return this.task
  }
  private async prepare(request: AbortController) {
    try {
      const map = await this.load(request.signal)
      if (request.signal.aborted) {
        map.dispose()
        return
      }
      this.map = map
      this.orient()
    } catch {
      if (!request.signal.aborted) this.failed = true
    } finally {
      if (this.request === request) this.request = undefined
    }
  }
  private orient() {
    this.rotation.setFromQuaternion(alignDaylight(this.map!.source, this.options.rotation))
    this.apply(this.active)
  }
  apply(v: Variant) {
    this.active = v
    const map = v === 'B' ? this.map : undefined
    this.scene.environment = map?.texture ?? null
    this.scene.environmentIntensity = map ? this.options.intensity : 1
    if (map) this.scene.environmentRotation.copy(this.rotation)
    else this.scene.environmentRotation.set(0, 0, 0)
    this.hemisphere.intensity = map ? this.options.hemisphere : hemisphereDefault
  }
  snapshot() {
    const used = this.active === 'B' && !!this.map
    return {
      ...(used ? this.options : off),
      asset: used ? asset : null,
      pending: !!this.request,
      failed: this.failed,
      resident: !!this.map,
    }
  }
  ready() {
    return this.task
  }
  dispose() {
    this.setB(off)
  }
}
