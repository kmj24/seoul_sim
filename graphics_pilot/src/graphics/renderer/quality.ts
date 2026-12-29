import type { DirectionalLight, WebGLRenderer } from 'three'
import type { Variant } from '../../experiment'

export const options = {
  scale: [0.75, 1, 1.5, 2],
  shadow: [0, 1024, 2048, 4096],
  density: [40, 70, 100],
} as const
export type Setting = keyof typeof options
export type Quality = { readonly [K in Setting]: (typeof options)[K][number] }
export const baseline: Quality = Object.freeze({ scale: 1, shadow: 2048, density: 100 })
export const presets = {
  Low: { scale: 1, shadow: 1024, density: 40 },
  Medium: { scale: 1.5, shadow: 2048, density: 70 },
  High: { scale: 2, shadow: 4096, density: 100 },
} as const satisfies Record<string, Quality>
export type Preset = keyof typeof presets
export const presetNames = Object.keys(presets) as Preset[]
export function update(q: Quality, key: Setting, value: number): Quality {
  if (!options[key].some((n) => n === value)) throw Error('지원하지 않는 그래픽 설정입니다.')
  return { ...q, [key]: value }
}
function same(a: Quality, b: Quality) {
  return a.scale === b.scale && a.shadow === b.shadow && a.density === b.density
}
export function nameOf(q: Quality) {
  if (same(q, baseline)) return '원본과 동일'
  return presetNames.find((id) => same(q, presets[id])) ?? '사용자 설정'
}
export const sizeOf = (q: Quality) => [1280 * q.scale, 720 * q.scale] as const

// A와 B는 한 장면을 공유한다. 매 프레임 같은 설정이면 GPU 자원을 다시 만들지 않는다.
export function qualityController(renderer: WebGLRenderer, sun: DirectionalLight) {
  let current = baseline
  let candidate = baseline
  const listeners = new Set<(density: number) => void>()
  const gl = renderer.getContext()
  const get = (v: Variant) => (v === 'A' ? baseline : candidate)
  function apply(v: Variant) {
    const q = get(v)
    if (same(q, current)) return
    if (q.scale !== current.scale) renderer.setSize(...sizeOf(q), false)
    if (q.shadow !== current.shadow) {
      // mapSize를 바꿔도 기존 그림자 버퍼는 자동 교체되지 않는다.
      sun.shadow.dispose()
      sun.shadow.map = null
      sun.castShadow = renderer.shadowMap.enabled = q.shadow > 0
      if (q.shadow) sun.shadow.mapSize.set(q.shadow, q.shadow)
    }
    if (q.density !== current.density) for (const change of listeners) change(q.density)
    current = q
  }
  return {
    get,
    apply,
    setB(q: Quality) {
      candidate = { ...q }
    },
    onDensity(change: (density: number) => void) {
      change(current.density)
      listeners.add(change)
      return () => listeners.delete(change)
    },
    snapshot() {
      return {
        preset: nameOf(current),
        ...current,
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        shadowBuffer: sun.shadow.map?.width ?? 0,
      }
    },
  }
}
