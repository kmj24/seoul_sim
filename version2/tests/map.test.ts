import { expect, it } from 'vitest'
import { frame, place, whole } from '../src/game/place'
import { loadTile } from '../src/world/area'
import routes from '../src/world/east/routes.json'
import { blocks, hostPoints, safe, spawn, tower } from '../src/world/site'
import { bottom, columns, id, left, right, rows, top } from '../src/world/zones'

// 브라우저 검사와 같은 네 끝 지점. 모두 걸어서 갈 수 있어야 한다.
export const ends = {
  north: { x: 36, z: -440 },
  south: { x: 220, z: 45 },
  west: { x: -145, z: 30 },
  east: { x: 390, z: -260 },
}

it('전체 지도는 걸을 수 있는 범위를 모두 담고 주변 지도와 비율이 같다', () => {
  expect(frame('whole', spawn)).toBe(whole)
  for (const p of Object.values(ends)) {
    expect(p.x).toBeGreaterThan(whole.x)
    expect(p.x).toBeLessThan(whole.x + whole.width)
    expect(p.z).toBeGreaterThan(whole.z)
    expect(p.z).toBeLessThan(whole.z + whole.height)
  }
  const near = frame('near', spawn)
  expect(near.width / near.height).toBeCloseTo(whole.width / whole.height)
})

it('주변 지도는 현재 위치를 가운데에 두고 끝에서는 바깥으로 넘어가지 않는다', () => {
  const p = { x: 100, z: -200 }
  const f = frame('near', p)
  expect(f.x + f.width / 2).toBeCloseTo(p.x)
  expect(f.z + f.height / 2).toBeCloseTo(p.z)
  for (const x of [left, right])
    for (const z of [top, bottom]) {
      const c = frame('near', { x, z })
      expect(c.x).toBeGreaterThanOrEqual(whole.x)
      expect(c.z).toBeGreaterThanOrEqual(whole.z)
      expect(c.x + c.width).toBeLessThanOrEqual(whole.x + whole.width)
      expect(c.z + c.height).toBeLessThanOrEqual(whole.z + whole.height)
      // 모서리에서도 내 위치는 지도 안에 남는다.
      expect(x > c.x && x < c.x + c.width && z > c.z && z < c.z + c.height).toBe(true)
    }
})

it('네 끝은 걸을 수 있는 곳이다', async () => {
  const zones = Array.from({ length: columns * rows }, (_, i) => id(i % columns, Math.floor(i / columns)))
  const solids = blocks(await Promise.all(zones.map(loadTile)))
  for (const [name, p] of Object.entries(ends)) expect(safe(p, solids), name).toBe(true)
})

it('위치 이름은 동호를 한 바퀴 돌며 네 방향으로 바뀌고 타워 앞을 구분한다', () => {
  expect(place(spawn)).toBe('동호 남측')
  expect(place(hostPoints.daon)).toBe('동호 남측')
  const names: string[] = []
  const line = routes.loop.line
  for (let i = 1; i < line.length; i++)
    for (let k = 0; k < 20; k++) {
      const [a, b] = [line[i - 1], line[i]]
      const name = place({ x: a[0] + ((b[0] - a[0]) * k) / 20, z: a[1] + ((b[1] - a[1]) * k) / 20 })
      if (name !== names.at(-1)) names.push(name)
    }
  if (names[0] === names.at(-1)) names.pop()
  expect(names).toEqual(['동호 남측', '동호 동측', '동호 북측', '동호 서측'])
  const [x, z] = routes.tower.line.at(-1)!
  expect(place({ x, z })).toBe('롯데월드타워 앞')
  expect(place({ x: tower[0], z: tower[1] })).toBe('롯데월드타워 앞')
})
