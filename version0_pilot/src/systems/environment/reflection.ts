import * as T from 'three'

// 타워 표면의 거칠기를 비교하기 위한 작은 환경 맵. 밝은 수평선과 세로 띠를 한 번만 만든다.
export function facadeMap() {
  const w = 256,
    h = 128
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = y / h - 0.5,
        u = x / w
      const glow = Math.exp(-Math.abs(v) * 19)
      const band = Math.pow(Math.max(0, Math.cos(12 * Math.PI * u)), 24)
      const index = (x + y * w) * 4
      const tone = Math.min(1, 0.045 + 0.65 * glow + 0.65 * band)
      data[index] = Math.round(185 * tone)
      data[index + 1] = Math.round(220 * tone)
      data[index + 2] = Math.round(255 * tone)
      data[index + 3] = 255
    }
  const texture = new T.DataTexture(data, w, h)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}
