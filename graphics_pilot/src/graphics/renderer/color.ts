import { ACESFilmicToneMapping, NoToneMapping, SRGBColorSpace, type WebGLRenderer } from 'three'
import type { Variant } from '../../experiment'

export const exposures = [0.9, 1, 1.1, 1.2] as const
export type Exposure = (typeof exposures)[number]
// null은 기존 출력이다. 노출 1.0의 ACES와 구분한다.
export type Tone = Exposure | null
type Output = Pick<WebGLRenderer, 'toneMapping' | 'toneMappingExposure' | 'outputColorSpace'>

function setTone(renderer: Output, tone: Tone) {
  renderer.toneMapping = tone === null ? NoToneMapping : ACESFilmicToneMapping
  renderer.toneMappingExposure = tone ?? 1
}

export function colorController(renderer: Output) {
  renderer.outputColorSpace = SRGBColorSpace
  let candidate: Tone = null
  function apply(v: Variant) {
    setTone(renderer, v === 'A' ? null : candidate)
  }
  apply('A')
  return {
    apply,
    setB(value: Tone) {
      candidate = value
    },
    snapshot() {
      return {
        mapping: renderer.toneMapping === ACESFilmicToneMapping ? 'ACES' : 'None',
        exposure: renderer.toneMappingExposure,
        output: renderer.outputColorSpace,
      }
    },
  }
}

// 검사대도 같은 WebGLRenderer를 쓴다. 장면으로 복귀할 때 실제 출력 상태를 복구한다.
export function withOriginalTone<T>(renderer: Output, draw: () => T) {
  const { toneMapping, toneMappingExposure } = renderer
  try {
    setTone(renderer, null)
    return draw()
  } finally {
    renderer.toneMapping = toneMapping
    renderer.toneMappingExposure = toneMappingExposure
  }
}

export function pixelPosition(u: number, v: number, width: number, height: number) {
  const index = (fraction: number, size: number) => Math.min(size - 1, Math.max(0, Math.floor(fraction * size)))
  return { x: index(u, width), y: height - 1 - index(v, height) }
}
