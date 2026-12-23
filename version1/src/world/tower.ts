import context from './east/context.json'
import routes from './east/routes.json'
import type { Pair } from './shape'

// 중심은 지도 자료, 높이는 공개된 555m다. 바닥 폭, 방향과 줄어드는 모양은 자료가 없어 추정했다.
export const tower = context.tower as Pair
export const towerHeight = 555
const half = 31
// 남쪽 앞길과 나란한 방향
const turn = 0.155

// 높이 h에서의 단면. 아래는 모서리가 둥근 사각형이고 위로 갈수록 좁고 둥글어진다.
export function radius(h: number, local: number) {
  const t = h / towerHeight
  const n = 5 - 2.4 * t
  const r = half * (1 - 0.7 * Math.pow(t, 1.9))
  return r / Math.pow(Math.abs(Math.cos(local)) ** n + Math.abs(Math.sin(local)) ** n, 1 / n)
}
// local 0은 산책로 쪽 동문, π/2는 앞길 쪽 남문의 방향이다. out만큼 벽에서 떨어진 점을 구한다.
export function around(h: number, local: number, out = 0): Pair {
  const r = radius(h, local) + out
  return [tower[0] + r * Math.cos(local + turn), tower[1] + r * Math.sin(local + turn)]
}
const outline = (out: number) => Array.from({ length: 48 }, (_, i) => around(0, (i * Math.PI) / 24, out))
export const towerRing = outline(0)
export const plazaRing = outline(9)

// 산책로에서 동문으로 이어지는 포장
export const gate = around(0, 0, 0.6)
const [[ax, az], [bx, bz]] = [gate, around(0, 0, 60)]
const path = context.roads.find(({ line }) => {
  const end = routes.tower.line.at(-1)!
  return line.some(([x, z]) => x === end[0] && z === end[1])
})!.line
// 문 앞으로 그은 직선이 산책로와 만나는 곳
function crossing(): Pair {
  for (let i = 1; i < path.length; i++) {
    const [cx, cz] = path[i - 1],
      dx = path[i][0] - cx,
      dz = path[i][1] - cz
    const det = (bx - ax) * dz - (bz - az) * dx
    if (!det) continue
    const t = ((cx - ax) * dz - (cz - az) * dx) / det,
      u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / det
    if (t > 0 && t < 1 && u >= 0 && u <= 1) return [ax + (bx - ax) * t, az + (bz - az) * t]
  }
  throw Error('타워 앞 산책로를 찾지 못했습니다.')
}
export const approach: [Pair, Pair] = [crossing(), gate]
