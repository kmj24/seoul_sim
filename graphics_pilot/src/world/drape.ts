import { BufferGeometry, Float32BufferAttribute } from 'three'
import { gradeEnd, gradeStart, ground, type Terrain } from './terrain'

// 정점만 올리면 긴 삼각형은 경사 시작·끝을 건너뛴다. 경계에서 삼각형을
// 쪼개고 교차점의 위치, UV, 정점 색상을 같은 비율로 보간한다.
type Vertex = number[]
function split(face: Vertex[], z: number) {
  if (face.every((p) => p[2] >= z) || face.every((p) => p[2] <= z)) return [face]
  const low: Vertex[] = [],
    high: Vertex[] = []
  let a = face[face.length - 1]
  for (const b of face) {
    if ((a[2] - z) * (b[2] - z) < 0) {
      const t = (z - a[2]) / (b[2] - a[2])
      const cut = a.map((v, i) => v + (b[i] - v) * t)
      cut[2] = z
      low.push(cut)
      high.push(cut)
    }
    if (b[2] <= z) low.push(b)
    if (b[2] >= z) high.push(b)
    a = b
  }
  return [low, high]
}

// 월드 공간으로 변환을 끝낸 지면, 포장, 경계석 전용.
export function drape(geo: BufferGeometry, mode: Terrain) {
  if (mode === 'flat') return geo
  const pos = geo.getAttribute('position')
  const channels = ['uv', 'color']
    .filter((name) => geo.hasAttribute(name))
    .map((name) => ({
      name,
      attr: geo.getAttribute(name),
      values: [] as number[],
    }))
  const positions: number[] = []
  const vertex = (i: number) => {
    const j = geo.index?.getX(i) ?? i
    const p = [pos.getX(j), pos.getY(j), pos.getZ(j)]
    for (const { attr } of channels) for (let k = 0; k < attr.itemSize; k++) p.push(attr.getComponent(j, k))
    return p
  }
  for (let i = 0; i < (geo.index?.count ?? pos.count); i += 3) {
    const faces = split([vertex(i), vertex(i + 1), vertex(i + 2)], gradeStart).flatMap((f) => split(f, gradeEnd))
    for (const face of faces)
      for (let j = 2; j < face.length; j++) {
        for (const [x, y, z, ...extra] of [face[0], face[j - 1], face[j]]) {
          positions.push(x, y + ground(mode, z), z)
          let offset = 0
          for (const { attr, values } of channels) {
            for (let k = 0; k < attr.itemSize; k++) values.push(extra[offset++])
          }
        }
      }
  }
  const result = new BufferGeometry()
  result.setAttribute('position', new Float32BufferAttribute(positions, 3))
  for (const { name, attr, values } of channels)
    result.setAttribute(name, new Float32BufferAttribute(values, attr.itemSize))
  result.computeVertexNormals()
  geo.dispose()
  return result
}
