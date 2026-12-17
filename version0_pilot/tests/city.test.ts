import { Box3, Matrix4 } from 'three'
import { makeModel } from '../src/experiments/04-city/model'

import { describe, it, expect } from 'vitest'
import {
  defaultSettings,
  generateCity,
  validateBuildings,
  verifyCity,
} from '../src/experiments/04-city/city'
const base = generateCity(defaultSettings)
describe('L07 도시 생성', () => {
  it('다른 시드를 거친 뒤에도 ID, 위치, 크기, 용도와 충돌 여부까지 동일하다', () => {
    const other = generateCity({ ...defaultSettings, seed: 42 })
    expect(other.buildings.map((b) => b.position)).not.toEqual(base.buildings.map((b) => b.position))
    const next = generateCity(defaultSettings)
    expect(next).toEqual(base)
    expect(next.buildings[1].position).not.toBe(base.buildings[1].position)
    expect(verifyCity(next)).toBe(true)
    next.buildings[1].position.x++
    expect(verifyCity(next)).toBe(false)
  })
  it('일반 건물 수가 늘어도 기존 건물은 유지한다', () => {
    const small = generateCity({ ...defaultSettings, count: 10 })
    const big = generateCity({ ...defaultSettings, count: 20 })
    expect(small.buildings).toHaveLength(11)
    expect(big.buildings).toHaveLength(21)
    expect(big.buildings.slice(0, 11)).toEqual(small.buildings)
  })
  it('배율 2에서는 높이만 바뀐다', () => {
    const tall = generateCity({ ...defaultSettings, heightScale: 2 })
    expect(tall.buildings).toEqual(base.buildings.map((row) => ({ ...row, height: row.height * 2 })))
  })
  it('중앙 타워 1동과 일반 건물이 300m 안에 겹치지 않고 수변 필지를 비운다', () => {
    for (const seed of [...Array.from({ length: 100 }, (_, i) => i), 2026, 999999]) {
      const { buildings } = generateCity({ seed, count: 20, heightScale: 1 })
      expect(buildings.filter((b) => b.use === 'tower').map((b) => b.position)).toEqual([
        { x: 0, y: 0, z: 0 },
      ])
      expect(validateBuildings(buildings)).toEqual([])
      const overlaps = buildings.some((b, i) =>
        buildings
          .slice(i + 1)
          .some(
            (c) =>
              Math.abs(b.position.x - c.position.x) < (b.width + c.width) / 2 &&
              Math.abs(b.position.z - c.position.z) < (b.depth + c.depth) / 2,
          ),
      )
      expect(overlaps).toBe(false)
      expect(buildings.some((b) => b.position.z > 90 && Math.abs(b.position.x) < 90)).toBe(false)
    }
  })
  it('중복 ID와 음수 높이를 배열 인덱스 및 실제 좌표와 함께 모두 보고한다', () => {
    const [a, b] = base.buildings
    const errors = validateBuildings([a, { ...b, id: a.id, height: -2 }])
    expect(errors).toHaveLength(2)
    for (const error of errors) {
      expect(error).toContain('buildings[1]')
      expect(error).toContain(a.id)
      expect(error).toContain(`X ${b.position.x}, Y 0, Z ${b.position.z}`)
    }
    expect(errors.join()).toMatch(/중복 ID.*높이.*-2m/)
  })
  it('무한대·0·구역 밖 좌표를 거부한다', () => {
    expect(
      validateBuildings([
        { ...base.buildings[0], position: { x: 149, y: 0, z: 0 }, depth: Infinity, height: 0 },
      ]),
    ).toHaveLength(3)
  })
  it.each([
    { count: 9 },
    { count: 21 },
    { count: 15.5 },
    { heightScale: 3 },
    { seed: -1 },
    { seed: 1000000 },
    { seed: NaN },
  ])('잘못된 설정 %o 거부', (changes) => {
    expect(() => generateCity({ ...defaultSettings, ...changes })).toThrow(RangeError)
  })
})

it.each([1, 2])('선택할 수 있는 모든 3D 건물의 외곽과 데이터가 일치한다 (%i배)', (heightScale) => {
  const city = generateCity({ ...defaultSettings, count: 20, heightScale })
  const model = makeModel(city)
  try {
    const bounds = new Map(city.buildings.map((row) => [row.id, new Box3()]))
    const matrix = new Matrix4()
    model.mesh.geometry.computeBoundingBox()
    model.ids.forEach((id, i) => {
      if (!id) return
      model.mesh.getMatrixAt(i, matrix)
      bounds.get(id)!.union(model.mesh.geometry.boundingBox!.clone().applyMatrix4(matrix))
    })
    for (const { id, position: p, width, depth, height } of city.buildings) {
      const box = bounds.get(id)!
      expect(box.min.x).toBeCloseTo(p.x - width / 2)
      expect(box.max.x).toBeCloseTo(p.x + width / 2)
      expect(box.min.z).toBeCloseTo(p.z - depth / 2)
      expect(box.max.z).toBeCloseTo(p.z + depth / 2)
      expect(box.min.y).toBeCloseTo(p.y)
      expect(box.max.y).toBeCloseTo(p.y + height)
    }
  } finally {
    model.dispose()
  }
})
