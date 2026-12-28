import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { makeLap, type Track } from '../src/game/course'
import {
  accept,
  available,
  cancel,
  current,
  emptyJournal,
  featured,
  lakeRound,
  lakeTower,
  looking,
  observed,
  phase,
  quests,
  skyTower,
  stepQuest,
  viewIndex,
  type Goal,
  type Journal,
  type Quest,
} from '../src/game/quest'
import { database, openSave, restoreJournal } from '../src/game/save'
import { spawn } from '../src/world/site'
// D19 이전 코드가 실제로 저장한 기록. 새 코드에 맞춰 고치지 않는다.
import old from './old-saves.json'

const real = [lakeTower, skyTower, lakeRound]
const goal = (key: string, kind: Goal['kind'], at: number): Goal => ({
  key,
  kind,
  spot: kind === 'look' ? 'gate' : undefined,
  at,
  short: key,
  title: key,
  todo: key,
  done: key,
})
const make = (id: string, track: Track, goals: Goal[]): Quest => ({
  id,
  host: 'maru',
  title: id,
  cover: id,
  stamp: id,
  praise: id,
  track,
  goals,
})
const lap = makeLap(spawn, 'counter')
const last = lap.stops.length - 1
// 목표 수와 코스가 다른 가상의 의뢰 두 개
const around = make('test-lap', lap, [goal('lap', 'walk', last)])
const looks = make('test-looks', lap, [goal('half', 'walk', 20), goal('sight', 'look', 30), goal('end', 'walk', last)])

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  quests.splice(0, Infinity, lakeTower, around, looks)
})
afterEach(() => {
  quests.splice(0, Infinity, ...real)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const at = { x: spawn.x, z: spawn.z, yaw: 0 }
async function raw<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database)
    request.onupgradeneeded = () => request.result.createObjectStore('player')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction('player', mode)
    const request = run(tx.objectStore('player'))
    tx.oncomplete = () => {
      db.close()
      resolve(request?.result)
    }
    tx.onabort = () => reject(tx.error)
  })
}
const read = (key: string) => raw<unknown>('readonly', (s) => s.get(key))
async function load() {
  const save = await openSave([])
  save.close()
  return save.journal
}
async function reload(j: Journal) {
  const save = await openSave([])
  await save.save(at, j)
  save.close()
  return load()
}
const tidy = (j: Journal) => ({ ...j, done: [...j.done].sort() })
// 표식을 하나씩 지나며 매번 저장하고 다시 연다.
async function finish(j: Journal, id: string, reopen = false) {
  j = accept(j, id, spawn)
  expect(j.active?.id).toBe(id)
  while (j.active) {
    const { quest, next, step } = current(j)!
    const [x, z] = quest.track.stops[next].point
    const before = j
    j = step.kind === 'look' && next === step.at ? observed(j, step.spot!) : stepQuest(j, { x, z }, true)
    expect(j).not.toBe(before)
    // 도장은 의뢰마다 따로 저장하므로 끝낸 순서는 남지 않는다.
    if (reopen) expect(tidy(await reload(j))).toEqual(tidy(j))
  }
  return j
}

it.each([
  ['offered', emptyJournal],
  ['early', { done: [], active: { id: 'lake-tower', goal: 0, next: 2 } }],
  ['view', { done: [], active: { id: 'lake-tower', goal: 0, next: viewIndex } }],
  ['walk', { done: [], active: { id: 'lake-tower', goal: 1, next: viewIndex + 4 } }],
  ['complete', { done: ['lake-tower'], active: null }],
] as const)('이전 버전이 저장한 %s 기록을 그대로 이어 받는다', async (name, expected) => {
  const saved: Record<string, object> = old[name]
  await raw('readwrite', (s) => {
    for (const [key, value] of Object.entries(saved)) s.put(value, key)
  })
  const save = await openSave([])
  expect(save.available).toBe(true)
  expect(save.journal).toEqual(expected)
  await save.save(save.point, save.journal)
  save.close()
  // 진행 중인 기록과 도장은 형식까지 같아 이전 버전으로 되돌아가도 읽는다.
  if (name !== 'complete') expect(await read('south')).toEqual(saved.south)
  expect(await read('south-stamp')).toEqual(saved['south-stamp'])
  expect(await load()).toEqual(expected)
})

it('도장 키가 없던 시절의 완료 기록도 도장으로 옮긴다', async () => {
  await raw('readwrite', (s) => void s.put(old.complete.south, 'south'))
  expect((await load()).done).toEqual(['lake-tower'])
  expect(await read('south-stamp')).toEqual({ version: 1, id: 'lake-tower' })
})

it('위치 기록에 완료 표시가 없어도 이전 버전의 도장 키만으로 완료를 복원한다', async () => {
  await raw('readwrite', (s) => {
    s.put(old.offered.south, 'south')
    s.put(old.complete['south-stamp'], 'south-stamp')
  })
  expect(await load()).toEqual({ done: ['lake-tower'], active: null })
})

it.each([
  ['lake-tower', 'test-lap', 'test-looks'],
  ['lake-tower', 'test-looks', 'test-lap'],
  ['test-lap', 'lake-tower', 'test-looks'],
  ['test-lap', 'test-looks', 'lake-tower'],
  ['test-looks', 'lake-tower', 'test-lap'],
  ['test-looks', 'test-lap', 'lake-tower'],
])('세 의뢰를 %s, %s, %s 순서로 끝내면 도장이 모두 쌓인다', async (...order) => {
  let j = emptyJournal
  for (const [i, id] of order.entries()) {
    expect(phase(j, id)).toBe('offered')
    j = await reload(await finish(j, id))
    expect(phase(j, id)).toBe('complete')
    expect([...j.done].sort()).toEqual(order.slice(0, i + 1).sort())
    // 끝낸 의뢰는 다시 받을 수 없다.
    expect(accept(j, id, spawn)).toBe(j)
  }
  expect(featured(j)).toBeDefined()
})

it('목표가 셋인 의뢰도 표식마다 저장하고 이어 한다', async () => {
  expect((await finish({ done: ['lake-tower'], active: null }, 'test-looks', true)).done).toEqual([
    'lake-tower',
    'test-looks',
  ])
})

it('한 번에 한 의뢰만 진행하고 취소해도 다른 도장은 남는다', async () => {
  const one = accept({ done: ['test-lap'], active: null }, 'lake-tower', spawn)
  expect(accept(one, 'test-looks', spawn)).toBe(one)
  expect(phase(one, 'test-looks')).toBe('offered')
  expect(featured(one)).toBe(lakeTower)
  const stopped = await reload(cancel(one))
  expect(stopped).toEqual({ done: ['test-lap'], active: null })
  expect(accept(stopped, 'test-looks', spawn).active).toMatchObject({ id: 'test-looks', goal: 0 })
  expect(accept(stopped, 'unknown', spawn)).toBe(stopped)
})

it('감상은 감상 목표에서만 인정하고 걷기 목표는 건너뛰지 않는다', () => {
  const j = accept(emptyJournal, 'test-looks', spawn)
  expect(looking(j)).toBe(false)
  expect(observed(j, 'gate')).toBe(j)
  const [x, z] = lap.stops[25].point
  expect(stepQuest(j, { x, z }, true)).toBe(j)
})

it('오래 열린 탭이 다른 의뢰를 저장해도 이미 받은 도장을 지우지 않는다', async () => {
  const stale = await openSave([])
  await reload({ done: ['lake-tower', 'test-lap'], active: null })
  await expect(stale.save(at, accept(emptyJournal, 'test-looks', spawn))).rejects.toThrow('다른 탭')
  stale.close()
  expect(await load()).toMatchObject({ done: ['lake-tower', 'test-lap'], active: null })
  // 이미 끝낸 의뢰의 진행 기록이 뒤늦게 저장되면 도장이 우선한다.
  const late = await openSave([])
  await late.save(at, accept(emptyJournal, 'test-lap', spawn))
  late.close()
  expect(await load()).toEqual({ done: ['lake-tower', 'test-lap'], active: null })
})

it('저장에 실패해도 이 탭에서는 도장과 진행을 함께 기억한다', async () => {
  vi.stubGlobal('indexedDB', {
    open() {
      throw Error('Denied')
    },
  })
  const j = accept({ done: ['test-lap'], active: null }, 'lake-tower', spawn)
  const save = await openSave([])
  await expect(save.save(at, j)).rejects.toThrow()
  expect(await load()).toEqual(j)
  // 다음 검사에 남지 않도록 저장에 성공시킨다.
  vi.stubGlobal('indexedDB', new IDBFactory())
  expect(await reload(j)).toEqual(j)
})

it('코스가 바뀌거나 의뢰가 빠지면 진행만 되돌리고 도장은 저장소에 남긴다', async () => {
  const j = accept({ done: ['test-lap'], active: null }, 'test-looks', spawn)
  await reload(j)
  const record = await read('south')
  quests.splice(2, 1, make('test-looks', makeLap(spawn, 'clockwise'), looks.goals))
  expect(restoreJournal(record, ['test-lap'])).toEqual({ done: ['test-lap'], active: null })
  quests.splice(1, Infinity)
  expect(await reload(await load())).toEqual(emptyJournal)
  quests.push(around)
  expect((await load()).done).toEqual(['test-lap'])
})

it('표식 순서가 맞지 않는 의뢰는 제시하지 않는다', () => {
  expect(available(lakeTower)).toBe(true)
  quests.splice(0, Infinity, ...real)
  for (const at of [[0], [last + 1], [-1], [30, 30], [30, 20]])
    expect(available(make('bad', lap, at.map((n, i) => goal(String(i), 'walk', n))))).toBe(false)
  expect(available(make('empty', lap, []))).toBe(false)
  for (const q of real) expect(available(q)).toBe(true)
  // 실제 의뢰는 저장 키와 목표 key가 겹치지 않아야 한다.
  expect(new Set(quests.map((q) => q.id)).size).toBe(quests.length)
  for (const q of quests) expect(new Set(q.goals.map((g) => g.key)).size).toBe(q.goals.length)
})

it('실제 의뢰는 다른 전망 지점의 감상을 인정하지 않는다', () => {
  quests.splice(0, Infinity, ...real)
  const lake = accept(emptyJournal, 'lake-tower', spawn)
  expect(observed(lake, 'gate')).toBe(lake)
  expect(looking(lake, 'gate')).toBe(false)
  expect(current(observed(lake, 'lake'))?.step.key).toBe('walk')
  const sky = accept(emptyJournal, 'sky-tower', { x: 33, z: -371 })
  expect(observed(sky, 'lake')).toBe(sky)
  expect(current(observed(sky, 'gate'))?.step.key).toBe('down')
  const round = accept(emptyJournal, 'lake-round', spawn)
  for (const spot of ['lake', 'gate'] as const) expect(observed(round, spot)).toBe(round)
  expect(current(observed(round, 'east'))?.step.key).toBe('north')
})

it.each([
  ['lake-tower', 'sky-tower', 'lake-round'],
  ['lake-tower', 'lake-round', 'sky-tower'],
  ['sky-tower', 'lake-tower', 'lake-round'],
  ['sky-tower', 'lake-round', 'lake-tower'],
  ['lake-round', 'lake-tower', 'sky-tower'],
  ['lake-round', 'sky-tower', 'lake-tower'],
])('실제 의뢰를 %s, %s, %s 순서로 끝내도 표식마다 저장되고 도장이 모두 남는다', async (...order) => {
  quests.splice(0, Infinity, ...real)
  let j = emptyJournal
  for (const [i, id] of order.entries()) {
    j = await finish(j, id, true)
    expect([...(await load()).done].sort()).toEqual(order.slice(0, i + 1).sort())
    // 남은 의뢰가 있으면 일지는 그중 하나를 먼저 보여준다.
    if (i < 2) expect(order.slice(i + 1)).toContain(featured(j)?.id)
  }
  for (const id of order)
    expect(await read(id === 'lake-tower' ? 'south-stamp' : 'south-stamp:' + id)).toEqual({ version: 1, id })
})
