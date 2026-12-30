// 4m 정사각형, 가로 8장 × 세로 16장. DataTexture의 첫 행은 V=0이다.
export type PaverData = ReturnType<typeof generatePavers>
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
const smooth = (v: number) => v * v * (3 - 2 * v)

export function generatePavers(size = 2048) {
  if (size < 128 || (size & (size - 1)) !== 0) throw Error('128 이상의 2의 거듭제곱 해상도가 필요합니다.')
  const count = size * size
  const color = new Uint8Array(count * 4),
    normal = new Uint8Array(count * 4),
    orm = new Uint8Array(count * 4)
  const height = new Float32Array(count)
  let seed = 202605
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  // 타일 끝에서는 반대편 표본으로 보간해 경계가 이어지도록 한다.
  function grain(n: number) {
    const field = Float32Array.from({ length: n * n }, random)
    return (x: number, y: number) => {
      const u = (x * n) / size,
        v = (y * n) / size,
        i = Math.floor(u),
        j = Math.floor(v)
      const next = (i + 1) % n,
        bottom = ((j + 1) % n) * n,
        top = j * n
      const a = smooth(u - i),
        b = smooth(v - j)
      return (
        (field[top + i] * (1 - a) + field[top + next] * a) * (1 - b) +
        (field[bottom + i] * (1 - a) + field[bottom + next] * a) * b
      )
    }
  }
  const cloud = grain(16),
    patch = grain(64),
    sand = grain(256),
    grit = grain(512)
  const blocks = Array.from({ length: 128 }, () => ({ tone: random(), warm: random(), wear: random() }))
  const spacing = 4000 / size // mm
  for (let y = 0; y < size; y++) {
    const row = Math.floor((y * 16) / size)
    const dy = Math.abs((((y + 0.5) * spacing) % 250) - 125)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) * spacing + (row % 2 ? 0 : 250)
      const block = blocks[8 * row + (Math.floor(u / 500) % 8)]
      const dx = Math.abs((u % 500) - 250)
      const coarse = cloud(x, y),
        mid = patch(x, y),
        fine = sand(x, y),
        grain = grit(x, y),
        dust = random()
      const edge = Math.min(250 - dx, 125 - dy) + fine * 3 + grain * 2 + dust * 1.2
      const bevel = smooth(Math.max(0, Math.min(1, (edge - 2) / 8)))
      const joint = edge < 2.6
      const pit = dust < -0.472 ? -1 : dust > 0.483 ? 0.8 : 0
      const fleck = dust * 30 + grain * 30 + fine * 20 + pit * 34
      const light = block.tone * 31 + coarse * 18 + mid * 14 + fleck
      const r = joint ? 118 + fleck * 1.35 : 201 + light + block.warm * 9
      const i = y * size + x,
        k = 4 * i
      color[k] = byte(r)
      color[k + 1] = byte(r - (joint ? 12 : 17 + block.warm * 10))
      color[k + 2] = byte(r - (joint ? 24 : 34 + block.warm * 23))
      height[i] = bevel * (5 + block.wear * 1.2) + mid * 0.9 + fine * 0.7 + grain * 0.65 + dust * 0.36 + pit * 0.38
      orm[k] = byte(110 + 145 * bevel)
      orm[k + 1] = byte(joint ? 245 : 194 + block.wear * 45 + mid * 32 + fine * 34 + grain * 22 + dust * 32)
      orm[k + 2] = 0
      color[k + 3] = orm[k + 3] = normal[k + 3] = 255
    }
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        k = i * 4
      // OpenGL 접선 공간의 +Y는 V 증가 방향. 경계에서도 중앙 차분을 쓴다.
      const nx = height[y * size + ((x + size - 1) % size)] - height[y * size + ((x + 1) % size)]
      const ny = height[(i + count - size) % count] - height[(i + size) % count]
      const nz = 2 * spacing,
        scale = 127.5 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      normal[k] = byte(127.5 + nx * scale)
      normal[k + 1] = byte(127.5 + ny * scale)
      normal[k + 2] = byte(127.5 + nz * scale)
    }
  return { size, color, normal, orm }
}
