export type Terrain = 'flat' | 'grade'
export const gradeStart = -10
export const gradeEnd = 10
export const slope = 0.06
export const extent = 50

// 호숫가를 0m로 둔 합성 단면이다. 모든 타일에서 월드 좌표로 평가한다.
export function ground(mode: Terrain, z: number) {
  return mode === 'flat' ? 0 : (Math.min(gradeEnd, Math.max(gradeStart, z)) - gradeStart) * slope
}

export function floor(mode: Terrain) {
  if (mode === 'flat') return { plane: true as const, y: 0 }
  // Rapier의 열 우선 순서. Z축 10m 간격이며 네 구역이 하나의 높이장을 공유한다.
  const cells = 10
  const heights = new Float32Array((cells + 1) ** 2)
  for (let i = 0; i < heights.length; i++)
    heights[i] = ground(mode, (i % (cells + 1)) * ((2 * extent) / cells) - extent)
  return { heights, cells, size: 2 * extent }
}
