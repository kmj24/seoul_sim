import { it, expect, beforeAll } from 'vitest'
import { initPhysics, dt } from '../src/experiments/03-physics/physics'
import { constrainCamera } from '../src/systems/Walker'
import { Walk, land, lengthOf, measureRoutes } from '../src/experiments/04-city/routes'
import { defaultSettings } from '../src/experiments/04-city/city'
import { Vector3 } from 'three'
beforeAll(initPhysics)
const idle = new Vector3()
it.each([2026, 42, 0, 999999])('시드 %i의 두 길 양방향 보행', (seed) => {
  const w = new Walk(land({ ...defaultSettings, seed, count: seed === 2026 ? 15 : 20 }))
  try {
    for (const i of [0, 1])
      for (const back of [false, true]) {
        w.start(i, back, true)
        for (let j = 0; j < 3600 && !w.arrived; j++) w.advance(dt, idle)
        const r = w.result()
        expect(r.finished).toBe(true)
        expect(r.contacts).toBe(0)
        expect(r.distance).toBeCloseTo(lengthOf(i), 0)
        expect(r.seconds).toBeCloseTo(lengthOf(i) / 4, 0)
        expect(w.recoveries).toBe(0)
      }
  } finally {
    w.dispose()
  }
})
it('수변 이탈 후 안전 위치로 복귀한다', () => {
  const w = new Walk(land(defaultSettings))
  try {
    w.testWater()
    for (let i = 0; i < 240 && w.recoveries === 0; i++) w.advance(dt, idle)
    expect(w.recoveries).toBe(1)
    expect(w.foot.z).toBeGreaterThan(91.8)
    expect(w.foot.z).toBeLessThan(92)
    expect(w.display().distanceTo(w.foot)).toBeLessThan(0.01)
  } finally {
    w.dispose()
  }
})

it('몰 앞에서 벽을 관통하지 않고 카메라를 당긴다', () => {
  const d = land(defaultSettings)
  const w = new Walk(d)
  try {
    const east = d.mall.position.x + d.mall.width / 2
    const left = new Vector3(-1, 0, 0)
    for (let i = 0; i < 480; i++) w.advance(dt, left)
    expect(w.foot.x).toBeGreaterThan(east + 0.35)
    expect(w.foot.x).toBeLessThan(east + 0.5)
    expect(w.contacts).toBe(1)
    const cam = constrainCamera(w, w.foot, -90, 10, 6, true, 6, dt)
    expect(cam.position.x).toBeGreaterThan(east + 0.21)
    expect(cam.distance).toBeLessThan(0.3)
    expect(d.buildings[cam.hit!.index - d.floor.length]).toBe(d.mall)
  } finally {
    w.dispose()
  }
})
it('네 방향 측정은 현재 보행을 유지하고 각 경로를 완주한다', () => {
  const d = land(defaultSettings)
  const w = new Walk(d)
  try {
    w.start(1, true, true)
    w.advance(dt, idle)
    const snapshot = w.result()
    const runs = measureRoutes(d)
    expect(w.result()).toEqual(snapshot)
    expect(runs.map((r) => [r.route, r.back])).toEqual([
      [0, false],
      [0, true],
      [1, false],
      [1, true],
    ])
    expect(runs.every((r) => r.finished && !r.contacts)).toBe(true)
  } finally {
    w.dispose()
  }
})
it('30Hz와 120Hz의 완주 시간은 같다', () => {
  const w = new Walk(land(defaultSettings))
  try {
    const runs = [30, 120].map((hz) => {
      w.start(1, false, true)
      for (let i = 0; i < 30 * hz && !w.arrived; i++) w.advance(1 / hz, idle)
      expect(w.arrived).toBe(true)
      return w.result()
    })
    expect(runs[0]).toEqual(runs[1])
  } finally {
    w.dispose()
  }
})

it('직접 입력하면 자동 이동이 끝나고 출발점에서 기록을 지운다', () => {
  const w = new Walk(land(defaultSettings))
  try {
    w.start(0, false, true)
    w.advance(dt, idle)
    w.advance(dt, new Vector3(1, 0, 0))
    expect(w.auto).toBe(false)
    expect(w.active).toBe(true)
    expect(w.foot.x).toBeGreaterThan(-25)
    w.start(0, false, false)
    expect(w.ticks).toBe(0)
    expect(w.active).toBe(false)
    expect(w.foot.x).toBe(-25)
  } finally {
    w.dispose()
  }
})
it('수변으로 직접 걸어 떨어지면 미완주 기록을 버리고 안전 위치에서 자유 보행한다', () => {
  const w = new Walk(land(defaultSettings))
  const south = new Vector3(0, 0, 1)
  try {
    w.start(0, true, false)
    for (let i = 0; i < 240 && !w.recoveries; i++) w.advance(dt, south)
    expect(w.recoveries).toBe(1)
    expect(w.free).toBe(true)
    expect(w.foot.z).toBeLessThan(92)
    for (let i = 0; i < 60; i++) w.advance(dt, new Vector3(0, 0, -1))
    expect(w.foot.z).toBeLessThan(89)
    expect(w.ticks).toBe(0)
    expect(w.arrived).toBe(false)
  } finally {
    w.dispose()
  }
})
