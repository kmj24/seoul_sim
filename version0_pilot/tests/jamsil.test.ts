import { expect, it } from 'vitest'
import { blocked, deckHeight, destinations, JamsilWalk, touches } from '../src/game/jamsil'
import { map } from '../src/engine/geography'

it.each(destinations)('$name 출발 위치와 주변은 걸을 수 있다', ({ x, z }) => {
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++)
    expect(blocked(x + dx, z + dz)).toBe(false)
})
it('건물 외벽, 타워, 한강과 맵 경계는 넘지 못하고 안쪽 섬은 구분한다', () => {
  const [x, z] = map.buildings[0][1][0][0]
  expect(blocked(x * 100, z * 100)).toBe(true)
  expect(blocked(87, -892)).toBe(true)
  expect(blocked(-84, -2450)).toBe(true)
  expect(blocked(0, -2450)).toBe(true)
  expect(blocked(1925, 0)).toBe(true)
  expect(touches([[[0,0],[10,0],[10,10],[0,10]], [[2,2],[8,2],[8,8],[2,8]]], 5, 5)).toBe(false)
})
it('남단에서 북단까지 양쪽 경사로와 상판을 연속으로 통과한다', () => {
  const walk = new JamsilWalk(4)
  for (let i = 0; i < 1530; i++) {
    const z = -1680 - i
    expect(Math.abs(deckHeight(walk.x, z) - deckHeight(walk.x, z - 1))).toBeLessThan(0.25)
  }
  expect(deckHeight(walk.x, -2400)).toBeCloseTo(26.85)
  for (let i = 0; i < 3825; i++) walk.advance(0.1, { x: 0, z: -1 }, () => {})
  expect(walk.z).toBeCloseTo(-3210)
  expect(walk.distance).toBeCloseTo(1530)
})
