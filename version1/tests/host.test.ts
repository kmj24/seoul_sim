import { expect, it } from 'vitest'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { dialogue, HostRange, photoLines, photoTalk } from '../src/game/host'
import { createHost } from '../src/game/hostView'
import { accept, cancel, newQuest, observed } from '../src/game/quest'
import { overlook } from '../src/game/lookout'
import { restoreQuest } from '../src/game/save'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { blocks, hostPoint, ParkWalker, safe, spawn } from '../src/world/site'

it('출발점에서 대화할 수 있지만 점프 중이나 전망 지점에서는 대화할 수 없다', () => {
  const range = new HostRange()
  expect(range.update(spawn, true)).toBe(true)
  expect(range.update(spawn, false)).toBe(false)
  expect(range.update(spawn, true)).toBe(true)
  expect(range.update(overlook, true)).toBe(false)
})

it('2.8m 안에 들어온 뒤 3.3m 밖으로 나가기 전까지는 안내가 깜박이지 않는다', () => {
  const range = new HostRange()
  const at = (d: number) => range.update({ x: hostPoint.x, z: hostPoint.z + d }, true)
  expect([at(2.9), at(2.79), at(3.29), at(3.31), at(3.1), at(2.75)]).toEqual([
    false,
    true,
    true,
    false,
    false,
    true,
  ])
})

it('실제 의뢰 단계와 복원한 도장으로 대사를 고르고 취소하면 처음으로 돌아간다', () => {
  const view = accept(newQuest, spawn)
  const walk = observed(view)
  const done = restoreQuest({ version: 1, quest: { id: 'lake-tower', phase: 'complete' } })
  expect(dialogue[newQuest.phase].action).toBe('의뢰 살펴보기')
  expect(dialogue[view.phase].line).toContain('금색 원')
  expect(dialogue[walk.phase].line).toContain('민트색 표식')
  expect(dialogue[cancel(walk).phase]).toBe(dialogue.offered)
  expect(dialogue[done.phase].action).toBe('도장 보기')
  expect(accept(done, spawn)).toBe(done)
})

it('평지에서만 다온과 충돌하며 보행 캡슐이 다온을 통과하지 않는다', async () => {
  await initPhysics()
  const flat = blocks([])
  expect(safe(hostPoint, flat)).toBe(false)
  expect(safe(hostPoint, blocks([], 'grade'))).toBe(true)
  const w = new ParkWalker(flat, { x: hostPoint.x, z: hostPoint.z + 2 })
  try {
    for (let i = 0; i < 90; i++) w.advance(dt, { x: 0, y: 0, z: -1 })
    expect(w.foot.z - hostPoint.z).toBeGreaterThan(0.65)
    expect(w.foot.z - hostPoint.z).toBeLessThan(0.8)
    expect(w.grounded).toBe(true)
    expect(w.recoveries).toBe(0)
  } finally {
    w.dispose()
  }
})

it('대화 구도는 작은 가로 화면에서 왼쪽으로 옮겨지고 보행 카메라에는 영향이 없다', () => {
  const scene = new Scene()
  const host = createHost(scene)
  const camera = new PerspectiveCamera()
  camera.position.set(1, 2, 3)
  for (const [width, height] of [
    [740, 360],
    [375, 667],
    [1280, 720],
  ]) {
    camera.aspect = width / height
    const short = height <= 500
    const portrait = host(camera, spawn, 0, true, short)!
    portrait.updateMatrixWorld()
    const face = new Vector3(hostPoint.x, 1.37, hostPoint.z).project(portrait)
    expect(face.x).toBeCloseTo(short ? -0.5 : 0, 2)
    expect(face.y).toBeGreaterThan(0)
    expect(face.y).toBeLessThan(0.65)
    expect(host(camera, spawn, 1, false, short)).toBeUndefined()
    expect(camera.position.toArray()).toEqual([1, 2, 3])
  }
})

it('사진 유무와 저장 상태로 다온의 반응을 구분한다', () => {
  for (const s of ['idle', 'loading', 'capturing', 'saving'] as const) expect(photoTalk(s, false)).toBe('waiting')
  for (const s of ['ready', 'captureError'] as const) expect(photoTalk(s, false)).toBe('empty')
  // 재촬영에 실패해도 이전 사진은 남아 있다.
  for (const s of ['ready', 'saving', 'saved', 'captureError'] as const) expect(photoTalk(s, true)).toBe('kept')
  expect(photoTalk('temporary', true)).toBe('temporary')
  expect(photoTalk('readError', false)).toBe('broken')
  expect(photoTalk('saved', true, true)).toBe('broken')
  expect(new Set(Object.values(photoLines)).size).toBe(5)
})
