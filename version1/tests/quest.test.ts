import { beforeAll, expect, it } from 'vitest'
import {
  accept,
  active,
  cancel,
  newQuest,
  observed,
  stepQuest,
  viewIndex,
  type Quest,
} from '../src/game/quest'
import { course, guidance } from '../src/game/course'
import { Lookout, overlook, towerYaw } from '../src/game/lookout'
import { loadSite, blocks, ParkWalker, spawn } from '../src/world/site'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { speeds } from '../src/systems/Walker'

const point = (i: number) => ({ x: course[i].point[0], z: course[i].point[1] })
const finish = point(course.length - 1)
const route = (q: Quest) => course.reduce((s, _, i) => stepQuest(s, point(i), true), q)

it('수락 전에는 감상과 완주가 의뢰를 시작하지 않는다', () => {
  expect(route(observed(newQuest))).toBe(newQuest)
  expect(active(newQuest)).toBe(false)
})
it('먼저 종점에 가도 타워 감상이 필요하고 감상 후에도 남은 지점을 건너뛸 수 없다', () => {
  const waiting = route(accept(newQuest, spawn))
  expect(waiting).toEqual({ phase: 'view', next: viewIndex })
  expect(accept(waiting, finish)).toBe(waiting)
  const walking = observed(waiting)
  expect(stepQuest(walking, finish, true)).toBe(walking)
  expect(stepQuest(walking, point(viewIndex + 1), false)).toBe(walking)
  expect(observed(walking)).toBe(walking)
})
it('수락 전에 감상한 사람도 같은 위치에서 다시 상호작용해야 한다', () => {
  const spot = new Lookout()
  const yaw = towerYaw(overlook)
  expect(spot.observe(true, overlook, yaw, 0, true)).toBe(true)
  const q = accept(newQuest, overlook)
  expect(q).toEqual({ phase: 'view', next: viewIndex })
  expect(spot.observe(true, overlook, yaw, 0, true)).toBe(false)
  expect(spot.observe(false, overlook, yaw, 0, true, true)).toBe(false)
  expect(spot.observe(true, overlook, yaw, 0, true, q.phase === 'view')).toBe(true)
  const after = observed(q)
  expect(spot.observe(true, overlook, yaw, 0, true, after.phase === 'view')).toBe(false)
  expect(spot.visited).toBe(true)
})
it('두 단계 모두 취소·재수락 가능하고 취소 뒤 통과는 집계하지 않는다', () => {
  const pending = accept(newQuest, spawn)
  for (const stage of [pending, observed(pending)]) {
    const stopped = cancel(stage)
    expect(route(stopped)).toBe(newQuest)
    expect(accept(stopped, finish)).toEqual({ phase: 'view', next: viewIndex })
  }
})
it('도착은 한 번만 처리하고 같은 산책 동안 재수락과 취소를 막는다', () => {
  const done = route(observed(accept(newQuest, overlook)))
  expect(done.phase).toBe('complete')
  expect(route(done)).toBe(done)
  expect(cancel(done)).toBe(done)
  expect(accept(done, spawn)).toBe(done)
  expect(newQuest.phase).toBe('offered')
})
beforeAll(initPhysics)
it.each([speeds.walk, speeds.run])(
  '%sm/s로 직접 움직여 전망을 감상하고 모든 표식을 통과한다',
  async (speed) => {
    const site = await loadSite(new AbortController().signal)
    const w = new ParkWalker(blocks(site.tiles), spawn)
    const lookout = new Lookout()
    let q = accept(newQuest, spawn)
    w.onStep = (_, g) => {
      q = stepQuest(q, w.foot, g)
    }
    try {
      w.advance(dt, { x: 0, y: 0, z: 0 })
      for (let i = 0; i < Math.ceil(80 / speed / dt) && active(q); i++) {
        if (q.phase === 'view' && lookout.observe(true, w.foot, towerYaw(w.foot), 0, w.grounded)) {
          q = observed(q)
          continue
        }
        const angle = (guidance(q.next, { x: w.foot.x, z: w.foot.z, yaw: 0 })!.angle * Math.PI) / 180
        w.advance(dt, {
          x: (Math.sin(angle) * speed) / speeds.run,
          y: 0,
          z: (-Math.cos(angle) * speed) / speeds.run,
        })
      }
      expect(q.phase).toBe('complete')
      expect(lookout.visited).toBe(true)
      expect(w.foot.x).toBeGreaterThan(38.7)
      expect(w.recoveries).toBe(0)
    } finally {
      w.dispose()
      site.dispose()
    }
  },
)
