import { beforeAll, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { Walker } from '../src/systems/Walker'
import { initPhysics } from '../src/experiments/03-physics/physics'
import { residents, advance, select } from '../src/experiments/07-rpg/people'

beforeAll(initPhysics)
const world = { foot: new Vector3(), sight: () => null }
const [guide, citizen] = residents()
const near = { ...guide, x: 0, z: -2 }

it('같은 위치에서는 등록 순서, 거리가 다르면 가까운 한 명을 고른다', () => {
  const other = { ...citizen, x: 0, z: -2 }
  expect(select(world, 0, [near, other])).toBe(near)
  other.z = -1
  expect(select(world, 0, [near, other])).toBe(other)
})

it('3m 밖과 시야 뒤를 제외하고 시선 회전을 반영한다', () => {
  expect(select(world, 0, [{ ...near, z: -3.1 }])).toBeUndefined()
  expect(select(world, 180, [near])).toBeUndefined()
  expect(select(world, 90, [{ ...near, x: -3, z: 0 }])).toBeDefined()
})

it('실제 물리 월드에서 벽 뒤의 대상은 제외한다', () => {
  const w = new Walker([{ x: 0, y: 1, z: -1, w: 2, h: 2, d: 0.2 }], () => false, new Vector3())
  try {
    expect(select(w, 0, [near])).toBeUndefined()
    expect(select(w, 0, [{ ...near, z: -0.8 }])).toBeDefined()
  } finally {
    w.dispose()
  }
})

it('두 시민은 경유점을 지나 순환하며 안내원은 고정된다', () => {
  for (const p of residents()) {
    const copy = structuredClone(p)
    advance(p, 120)
    for (let i = 0; i < 1200; i++) advance(copy, 0.1)
    expect(p.x).toBeCloseTo(copy.x)
    expect(p.z).toBeCloseTo(copy.z)
    expect(p.distance).toBeCloseTo(p.path.length === 1 ? 0 : 162)
  }
})
