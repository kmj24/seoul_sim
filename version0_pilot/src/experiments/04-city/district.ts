import { generateCity, type CitySettings, type Building } from './city'
import type { Solid } from '../../systems/Walker'
import { layoutProps } from './props'

export const lake = { left: -86, right: 86, near: 94, far: 144 }
export const plaza = [-25, 62] as const
export const overlook = [38, 87] as const
export const routes = [
  { name: '타워 길', color: '#2865eb', path: [plaza, [-25, 24], [25, 24], [25, 87], overlook] },
  { name: '수변 길', color: '#008579', path: [plaza, [-25, 87], overlook] },
] as const
export function lengthOf(index: number) {
  const pts = routes[index].path
  return pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
}
export function land(settings: CitySettings) {
  const city = generateCity(settings)
  // 광장 서편 필지에 건물이 있으면 1층을 몰로 쓴다. 빈 필지일 때만 보행용 건물을 보충한다.
  let mall = city.buildings.find(
    (b) => Math.abs(b.position.x + 60) < 10 && Math.abs(b.position.z - 60) < 10,
  )
  if (!mall) {
    mall = {
      id: 'M-01',
      position: { x: -60, y: 0, z: 60 },
      width: 32,
      depth: 34,
      height: 16,
      use: 'retail',
      collision: true,
    }
    city.buildings.push(mall)
  }
  // 호수 위에는 충돌체를 두지 않는다. 시각 메시와 독립적인 평지 네 장으로 호수 바깥을 덮는다.
  function slab(x0: number, z0: number, x1: number, z1: number): Solid {
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: -0.25, w: x1 - x0, d: z1 - z0, h: 0.5 }
  }
  const floor = [
    slab(-150, -150, 150, lake.near),
    slab(-150, lake.far, 150, 150),
    slab(-150, lake.near, lake.left, lake.far),
    slab(lake.right, lake.near, 150, lake.far),
  ]
  const buildings = city.buildings.filter((b) => b.collision)
  const props = layoutProps(buildings)
  const solids: Solid[] = [
    ...floor,
    ...buildings.map((b: Building) => ({
      x: b.position.x,
      z: b.position.z,
      y: b.position.y + b.height / 2,
      w: b.width,
      d: b.depth,
      h: b.height,
    })),
    ...props.map(({ x, z, kind, size }) => {
      const tree = kind === 'tree'
      const w = tree ? 0.36 : 0.24,
        h = tree ? 3.5 * size : 5.44
      return { x, y: h / 2, z, w, h, d: w, ignoreCamera: tree }
    }),
  ]
  return { city, solids, mall, buildings, floor, props }
}
export type District = ReturnType<typeof land>

// XZ 평면의 단위 방향 벡터를 화살표와 미니맵이 함께 사용한다.
export function arrowsFor(index: number, back: boolean, spacing = 4) {
  const points = routes[index].path
  const arrows: { x: number; z: number; dx: number; dz: number }[] = []
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, z] = points[i]
    const length = Math.hypot(x - a, z - b),
      count = Math.max(1, Math.floor(length / spacing))
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count,
        sign = back ? -1 : 1
      arrows.push({
        x: a + (x - a) * t,
        z: b + (z - b) * t,
        dx: (sign * (x - a)) / length,
        dz: (sign * (z - b)) / length,
      })
    }
  }
  return arrows
}
