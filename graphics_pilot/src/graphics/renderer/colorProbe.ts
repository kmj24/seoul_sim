import type { Shot } from '../../experiment'

// 1280×720 고정 시점의 좌상단 기준 x, y, 폭, 높이. PNG 출력 코드값으로 비교한다.
type Box = [number, number, number, number]
const boxes: Record<Shot | 'probes', Record<string, Box>> = {
  start: {
    helmet: [620, 304, 40, 14],
    bubble: [461, 253, 18, 14],
    bubbleCore: [448, 241, 30, 14],
    shade: [360, 431, 50, 25],
  },
  lake: { sky: [150, 65, 80, 50], tower: [613, 395, 54, 128], horizon: [820, 489, 30, 12] },
  finish: { badge: [680, 226, 5, 5], grass: [140, 382, 54, 28], pavers: [680, 512, 52, 54] },
  probes: { gray: [352, 386, 64, 64], glass: [842, 310, 128, 128] },
}

export function regionStats(pixels: Uint8ClampedArray, width: number, [x, y, w, h]: Box) {
  const rgb = [0, 0, 0],
    levels = []
  let clipped = 0
  for (let row = y; row < y + h; row++)
    for (let col = x; col < x + w; col++) {
      const i = (row * width + col) * 4
      for (let c = 0; c < 3; c++) rgb[c] += pixels[i + c]
      if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) === 255) clipped++
      levels.push(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2])
    }
  levels.sort((a, b) => a - b)
  const round = (n: number) => Number(n.toFixed(2))
  return {
    rgb: rgb.map((c) => round(c / levels.length)),
    mean: round(levels.reduce((a, b) => a + b, 0) / levels.length),
    p05: round(levels[Math.floor(levels.length * 0.05)]),
    p95: round(levels[Math.floor(levels.length * 0.95)]),
    clipped,
  }
}

// WebGL 원점은 왼쪽 아래, PNG는 왼쪽 위다. 스캔라인을 맞춘 뒤 네 채널을 모두 비교한다.
export function comparePixels(frame: Uint8Array, decoded: Uint8ClampedArray, width: number, height: number) {
  if (frame.length !== decoded.length || frame.length !== width * height * 4) throw Error('픽셀 크기 불일치')
  let differences = 0,
    maxError = 0
  const stride = width * 4
  for (let y = 0; y < height; y++) {
    const start = (height - 1 - y) * stride
    for (let i = 0; i < stride; i++) {
      const delta = Math.abs(frame[start + i] - decoded[y * stride + i])
      if (delta) {
        differences++
        maxError = Math.max(maxError, delta)
      }
    }
  }
  return { differences, maxError }
}

export async function inspectPNG(
  canvas: HTMLCanvasElement,
  id: keyof typeof boxes,
  encode: (canvas: HTMLCanvasElement) => Promise<Blob>,
) {
  const gl = canvas.getContext('webgl2')!
  const { width, height } = canvas
  if (width !== 1280 || height !== 720) throw Error('색상 검사 해상도가 다릅니다.')
  const pixels = new Uint8Array(width * height * 4)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  const image = await encode(canvas)
  const bitmap = await createImageBitmap(image)
  try {
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { colorSpace: 'srgb' })!
    ctx.drawImage(bitmap, 0, 0)
    const data = ctx.getImageData(0, 0, width, height).data
    const regions = Object.fromEntries(
      Object.entries(boxes[id]).map(([name, box]) => [name, regionStats(data, width, box)]),
    )
    return { image, regions, ...comparePixels(pixels, data, width, height) }
  } finally {
    bitmap.close()
  }
}
