import { expect, it } from 'vitest'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { dialogue, hostIds, HostRange, hosts, photoLines, photoTalk, talk, withHost } from '../src/game/host'
import { createHost } from '../src/game/hostView'
import { accept, cancel, emptyJournal, observed, phase, quests } from '../src/game/quest'
import { overlook } from '../src/game/lookout'
import { restoreJournal } from '../src/game/save'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { gapTo } from '../src/world/shape'
import { benches, blocks, hostPoints, lamps, ParkWalker, safe, spawn, streets, trees } from '../src/world/site'
import { approach, towerRing } from '../src/world/tower'


it('출발점에서 대화할 수 있지만 점프 중이나 전망 지점에서는 대화할 수 없다', () => {
  const range = new HostRange()
  expect(range.update(spawn, true)).toBe('daon')
  expect(range.update(spawn, false)).toBeNull()
  expect(range.update(spawn, true)).toBe('daon')
  expect(range.update(overlook, true)).toBeNull()
})

it('2.8m 안에 들어온 뒤 3.3m 밖으로 나가기 전까지는 안내가 깜박이지 않는다', () => {
  for (const id of hostIds) {
    const range = new HostRange()
    const at = (d: number) => range.update({ x: hostPoints[id].x, z: hostPoints[id].z + d }, true)
    expect([at(2.9), at(2.79), at(3.29), at(3.31), at(3.1), at(2.75)]).toEqual([null, id, id, null, null, id])
  }
})

it('실제 의뢰 단계와 복원한 도장으로 대사를 고르고 취소하면 처음으로 돌아간다', () => {
  const id = 'lake-tower'
  const line = (j: Parameters<typeof phase>[0]) => dialogue[id][phase(j, id)]
  const view = accept(emptyJournal, id, spawn)
  const walk = observed(view, 'lake')
  const done = restoreJournal({ version: 1, quest: { id: 'lake-tower', phase: 'complete' } })
  expect(line(emptyJournal).action).toBe('의뢰 살펴보기')
  expect(line(view).line).toContain('금색 원')
  expect(line(walk).line).toContain('민트색 표식')
  expect(line(cancel(walk))).toBe(dialogue[id].offered)
  expect(line(done).action).toBe('도장 보기')
  expect(accept(done, id, spawn)).toBe(done)
  // 새 의뢰를 추가하고 대사를 빠뜨리면 여기서 드러난다.
  for (const { id, goals } of quests)
    expect(Object.keys(dialogue[id]).sort()).toEqual(['offered', 'complete', ...goals.map((g) => g.key)].sort())
})

it.each(hostIds)('평지에서만 안내원 %s와 충돌하며 보행 캡슐이 통과하지 않는다', async (id) => {
  const hostPoint = hostPoints[id]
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

it.each(hostIds)('%s의 대화 구도는 작은 가로 화면에서 왼쪽으로 옮겨지고 보행 카메라에는 영향이 없다', (id) => {
  const hostPoint = hostPoints[id]
  const scene = new Scene()
  const host = createHost(scene, id)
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
  const root = scene.getObjectByName(hosts[id].name)!
  for (const [d, seen] of [[159, true], [161, false], [5, true]] as const) {
    host(camera, { x: hostPoint.x + d, z: hostPoint.z }, 0, false, false)
    expect(root.visible).toBe(seen)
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

it('두 안내원의 범위를 오가면 가까운 안내원으로 바뀌고 앞 안내원이 남지 않는다', () => {
  const range = new HostRange()
  for (const id of ['daon', 'maru', 'daon', 'maru'] as const)
    expect(range.update({ x: hostPoints[id].x + 2, z: hostPoints[id].z }, true)).toBe(id)
  expect(range.update({ x: 34, z: -350 }, true)).toBeNull()
})

it('마루는 길과 소품을 막지 않고 산책로를 걷는 사람에게 말을 건다', () => {
  const { maru } = hostPoints
  for (const { line, width } of streets)
    expect(gapTo(maru, line) - (width <= 3 ? width * 1.35 : width) / 2).toBeGreaterThan(0.5)
  expect(gapTo(maru, approach)).toBeGreaterThan(2.5)
  expect(gapTo(maru, towerRing, true)).toBeGreaterThan(9)
  for (const [x, z] of [...trees, ...lamps, ...benches.map((b) => [b.x, b.z])])
    expect(Math.hypot(x - maru.x, z - maru.z)).toBeGreaterThan(3)
  // 산책로 가운데로 지나가도 대화 버튼이 나온다.
  expect(Math.min(...streets.map(({ line }) => gapTo(maru, line)))).toBeLessThan(2.8)
})

it('안내원은 자기 의뢰만 말하고 다른 안내원의 진행에는 영향을 받지 않는다', () => {
  const start = (id: string, done: string[] = []) => accept({ done, active: null }, id, spawn)
  const said = (host: 'daon' | 'maru', j: Parameters<typeof talk>[1]) => {
    const { quest, line, done } = talk(host, j)
    return [quest?.id, line, done]
  }
  const { 'lake-tower': lake, 'sky-tower': sky, 'lake-round': round } = dialogue
  // 마루는 다온의 의뢰가 어떤 상태든 같은 말을 한다.
  for (const j of [emptyJournal, start('lake-tower'), start('lake-round', ['lake-tower'])])
    expect(said('maru', j)).toEqual(['sky-tower', sky.offered.line, false])
  expect(said('maru', observed(start('sky-tower'), 'gate'))).toEqual(['sky-tower', sky.down.line, false])
  expect(said('maru', { done: ['sky-tower'], active: null })).toEqual(['sky-tower', sky.complete.line, true])
  // 다온은 마루의 의뢰를 끝냈거나 하는 중이어도 처음 만난 인사를 한다.
  for (const j of [emptyJournal, start('sky-tower'), { done: ['sky-tower'], active: null }])
    expect(said('daon', j)).toEqual(['lake-tower', lake.offered.line, false])
  const lines = Object.values(dialogue).flatMap((d) => Object.values(d).flatMap((l) => [l.line, l.again ?? []].flat()))
  expect(new Set(lines).size).toBe(lines.length)
  expect(lines.length).toBe(4 + 1 + 4 + 5 + 1)
  // 맡은 의뢰를 내놓을 수 없으면 인사만 한다.
  const [last] = quests.splice(1, 1)
  try {
    for (const j of [emptyJournal, start('lake-tower')]) expect(talk('maru', j)).toEqual({ line: hosts.maru.greeting })
  } finally {
    quests.splice(1, 0, last)
  }
  expect(round.offered.again).toBeDefined()
})

it('다온은 두 의뢰를 어느 쪽부터 끝내도 남은 의뢰를 이어서 권한다', () => {
  for (const [first, then] of [['lake-tower', 'lake-round'], ['lake-round', 'lake-tower']]) {
    const j = { done: [first], active: null }
    expect(talk('daon', j)).toMatchObject({ line: dialogue[then].offered.again, done: false })
    expect(talk('daon', j).quest?.id).toBe(then)
    // 진행 중인 의뢰의 말이 우선한다.
    expect(talk('daon', accept(j, then, spawn))).toMatchObject({ line: dialogue[then][phase(accept(j, then, spawn), then)].line })
    expect(talk('daon', { done: [first, then], active: null })).toMatchObject({ done: true, action: '도장 보기' })
  }
})

it('이름 뒤의 조사와 안내원 자료가 맞고 모든 의뢰에는 안내원이 있다', () => {
  expect(hostIds.map(withHost)).toEqual(['다온과', '마루와'])
  expect(hostIds).toEqual(Object.keys(hostPoints))
  for (const q of quests) expect(hosts[q.host]).toBeDefined()
  const lines = hostIds.flatMap((id) => [hosts[id].greeting, ...hosts[id].stories])
  expect(new Set(lines).size).toBe(lines.length)
})
