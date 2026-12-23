import { bottom, left, right, top } from './zones'

export type Terrain = 'flat' | 'grade'
export const gradeStart = -10
export const gradeEnd = 10
export const slope = 0.06
// 산책로 접점을 찾는 남측 범위다. 보행 범위는 zones.ts가 정한다.
export const extent = 50

// 호숫가를 0m로 둔 합성 단면이다. 모든 타일에서 월드 좌표로 평가한다.
export function ground(mode: Terrain, z: number) {
  return mode === 'flat' ? 0 : (Math.min(gradeEnd, Math.max(gradeStart, z)) - gradeStart) * slope
}

export function floor(mode: Terrain) {
  if (mode === 'flat') return { plane: true as const, y: 0 }
  // Rapier의 열 우선 순서. 경사의 시작과 끝은 격자점에 놓인다.
  // Z 간격 5m는 10m보다 오르내릴 때 발 높이 오차가 작았다.
  const step = 5
  const width = right - left,
    depth = bottom - top
  const columns = width / 10,
    rows = depth / step
  const heights = new Float32Array((columns + 1) * (rows + 1))
  for (let i = 0; i < heights.length; i++) heights[i] = ground(mode, top + (i % (rows + 1)) * step)
  return { heights, rows, columns, width, depth, x: (left + right) / 2, z: (top + bottom) / 2 }
}
