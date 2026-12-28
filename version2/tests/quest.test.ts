import { beforeAll, expect, it } from 'vitest'
import {
  accept as take,
  cancel,
  current,
  emptyJournal,
  looking,
  observed,
  stepQuest,
  viewIndex,
  type Journal,
} from '../src/game/quest'
import { course, guidance } from '../src/game/course'
import { Lookout, overlook, towerYaw } from '../src/game/lookout'
import { loadSouth } from './south'
import { blocks, ParkWalker, spawn } from '../src/world/site'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { speeds } from '../src/systems/Walker'

const point = (i: number) => ({ x: course[i].point[0], z: course[i].point[1] })
const finish = point(course.length - 1)
const id = 'lake-tower'
const accept = (j: Journal, p: { x: number; z: number }) => take(j, id, p)
const viewing = (next: number) => ({ done: [], active: { id, goal: 0, next } })
const route = (q: Journal) => course.reduce((s, _, i) => stepQuest(s, point(i), true), q)

it('수락 전에는 감상과 완주가 의뢰를 시작하지 않는다', () => {
  expect(route(observed(emptyJournal, 'lake'))).toBe(emptyJournal)
  expect(emptyJournal.active).toBeNull()
})
it('먼저 종점에 가도 타워 감상이 필요하고 감상 후에도 남은 지점을 건너뛸 수 없다', () => {
  const waiting = route(accept(emptyJournal, spawn))
  expect(waiting).toEqual(viewing(viewIndex))
  expect(accept(waiting, finish)).toBe(waiting)
  const walking = observed(waiting, 'lake')
  expect(stepQuest(walking, finish, true)).toBe(walking)
  expect(stepQuest(walking, point(viewIndex + 1), false)).toBe(walking)
  expect(observed(walking, 'lake')).toBe(walking)
})
it('수락 전에 감상한 사람도 같은 위치에서 다시 상호작용해야 한다', () => {
  const spot = new Lookout()
  const yaw = towerYaw(overlook)
  expect(spot.observe(true, overlook, yaw, 0, true)).toBe(true)
  const q = accept(emptyJournal, overlook)
  expect(q).toEqual(viewing(viewIndex))
  expect(spot.observe(true, overlook, yaw, 0, true)).toBe(false)
  expect(spot.observe(false, overlook, yaw, 0, true, true)).toBe(false)
  expect(spot.observe(true, overlook, yaw, 0, true, looking(q))).toBe(true)
  const after = observed(q, 'lake')
  expect(spot.observe(true, overlook, yaw, 0, true, looking(after))).toBe(false)
  expect(spot.visited).toBe(true)
})
it('두 단계 모두 취소·재수락 가능하고 취소 뒤 통과는 집계하지 않는다', () => {
  const pending = accept(emptyJournal, spawn)
  for (const stage of [pending, observed(pending, 'lake')]) {
    const stopped = cancel(stage)
    expect(stopped).toEqual(emptyJournal)
    expect(route(stopped)).toBe(stopped)
    expect(accept(stopped, finish)).toEqual(viewing(viewIndex))
  }
})
it('도착은 한 번만 처리하고 같은 산책 동안 재수락과 취소를 막는다', () => {
  const done = route(observed(accept(emptyJournal, overlook), 'lake'))
  expect(done).toEqual({ done: [id], active: null })
  expect(route(done)).toBe(done)
  expect(cancel(done)).toBe(done)
  expect(accept(done, spawn)).toBe(done)
  expect(emptyJournal).toEqual({ done: [], active: null })
})
beforeAll(initPhysics)
it.each([speeds.walk, speeds.run])(
  '%sm/s로 직접 움직여 전망을 감상하고 모든 표식을 통과한다',
  async (speed) => {
    const site = await loadSouth()
    const w = new ParkWalker(blocks(site), spawn)
    const lookout = new Lookout()
    let q = accept(emptyJournal, spawn)
    w.onStep = (_, g) => {
      q = stepQuest(q, w.foot, g)
    }
    try {
      w.advance(dt, { x: 0, y: 0, z: 0 })
      for (let i = 0; i < Math.ceil(80 / speed / dt) && q.active; i++) {
        if (looking(q) && lookout.observe(true, w.foot, towerYaw(w.foot), 0, w.grounded)) {
          q = observed(q, 'lake')
          continue
        }
        const angle = (guidance(current(q)!.next, { x: w.foot.x, z: w.foot.z, yaw: 0 })!.angle * Math.PI) / 180
        w.advance(dt, {
          x: (Math.sin(angle) * speed) / speeds.run,
          y: 0,
          z: (-Math.cos(angle) * speed) / speeds.run,
        })
      }
      expect(q.done).toEqual([id])
      expect(lookout.visited).toBe(true)
      expect(w.foot.x).toBeGreaterThan(38.7)
      expect(w.recoveries).toBe(0)
    } finally {
      w.dispose()
    }
  },
)
