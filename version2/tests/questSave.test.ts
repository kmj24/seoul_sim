import { IDBFactory, IDBObjectStore, IDBTransaction } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { course } from '../src/game/course'
import { Lookout, overlook, towerYaw } from '../src/game/lookout'
import { accept as take, cancel, emptyJournal, observed, stepQuest, viewIndex, type Journal } from '../src/game/quest'
import { database, openSave, restore, restoreJournal } from '../src/game/save'
import { spawn, trialSpawn } from '../src/world/site'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const accept = (j: Journal, p: { x: number; z: number }) => take(j, 'lake-tower', p)
const view = accept(emptyJournal, overlook)
const walk = observed(view, 'lake')
const done: Journal = { done: ['lake-tower'], active: null }
const at = { x: overlook.x, z: overlook.z, yaw: towerYaw(overlook) }

async function roundTrip(q: Journal) {
  const writer = await openSave([])
  await writer.save(at, q)
  writer.close()
  const reader = await openSave([])
  expect(reader.available).toBe(true)
  expect(reader.point).toEqual(at)
  expect(reader.journal).toEqual(q)
  reader.close()
}

it('기존 위치 전용 DB를 그대로 열고 같은 자리에서 수락·감상·취소한다', async () => {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(database)
    req.onupgradeneeded = () => req.result.createObjectStore('player').put({ version: 1, ...at }, 'south')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      req.result.close()
      resolve()
    }
  })
  const old = await openSave([])
  expect(old.point).toEqual(at)
  expect(old.journal).toEqual(emptyJournal)
  old.close()
  await roundTrip(view)
  await roundTrip(walk)
  const spot = new Lookout(true)
  expect(spot.update(at, at.yaw, 0, true)).toBe('visited')
  expect(spot.visited).toBe(true)
  await roundTrip(cancel(walk))
})

it('각 표식을 저장하고 마지막 도장은 재접속과 출발점 복귀 후에도 유지한다', async () => {
  let q = accept(emptyJournal, spawn)
  for (const [
    i,
    {
      point: [x, z],
    },
  ] of course.entries()) {
    q = stepQuest(q, { x, z }, true)
    if (i === viewIndex) q = observed(q, 'lake')
    const writer = await openSave([])
    await writer.save({ x, z, yaw: 12 }, q)
    writer.close()
    const reader = await openSave([])
    expect(reader.journal).toEqual(q)
    expect(reader.point).toEqual({ x, z, yaw: 12 })
    q = reader.journal
    reader.close()
  }
  expect(q).toEqual(done)
  const saved = await openSave([])
  await saved.save(spawn, cancel(q))
  saved.close()
  const loaded = await openSave([])
  expect(loaded.point).toEqual(spawn)
  expect(loaded.journal).toEqual(done)
  expect(accept(loaded.journal, spawn)).toBe(loaded.journal)
  loaded.close()
})

it('코스 변경과 잘못된 진행 번호는 위치와 별개로 검사한다', async () => {
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  await roundTrip(walk)
  const saved = put.mock.calls[0][0]
  const invalid = [
    { id: 'other' },
    { route: 'changed' },
    { next: viewIndex },
    { next: course.length },
    { next: viewIndex + 1.5 },
    { next: NaN },
    { next: '5' },
    { phase: 'other' },
    { phase: 'view', next: -1 },
    { phase: 'view', next: viewIndex + 1 },
  ]
  for (const patch of invalid) {
    const record = { ...saved, quest: { ...saved.quest, ...patch } }
    expect(restoreJournal(record)).toEqual(emptyJournal)
    expect(restore(record, [])).toEqual(at)
  }
  expect(restoreJournal({ ...saved, version: 2 })).toEqual(emptyJournal)
  expect(restoreJournal(saved, [], 'grade')).toEqual(emptyJournal)
  expect(restoreJournal({ ...saved, x: NaN })).toEqual(walk)
  expect(restoreJournal({ ...saved, quest: { ...saved.quest, phase: 'complete', route: 'old' } })).toEqual(done)
})

it('경사 시험은 평지의 진행을 읽거나 덮어쓰지 않는다', async () => {
  await roundTrip(walk)
  const trial = await openSave([], 'grade')
  expect(trial.journal).toEqual(emptyJournal)
  await trial.save(trialSpawn, done)
  trial.close()
  const grade = await openSave([], 'grade')
  expect(grade.journal).toEqual(emptyJournal)
  grade.close()
  const flat = await openSave([])
  expect(flat.journal).toEqual(walk)
  flat.close()
})

it('빠른 수락과 취소는 마지막 상태로 남고 오래 열린 탭도 도장을 지우지 않는다', async () => {
  const a = await openSave([])
  const b = await openSave([])
  await Promise.all([a.save(at, view), a.save(at, walk), a.save(at, emptyJournal)])
  const c = await openSave([])
  expect(c.journal).toEqual(emptyJournal)
  c.close()
  await a.save(at, done)
  await expect(b.save(spawn, view)).rejects.toThrow('다른 탭')
  a.close()
  b.close()
  const last = await openSave([])
  expect(last.journal).toEqual(done)
  last.close()
})

it('쓰기 중단 시 최신 의뢰를 메모리에 남기고 재시도 성공 후 복원한다', async () => {
  const save = await openSave([])
  await save.save(at, view)
  const original = IDBObjectStore.prototype.put
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  put.mockImplementationOnce(function (this: IDBObjectStore, value, key) {
    const request = original.call(this, value, key)
    this.transaction.abort()
    return request
  })
  await expect(save.save(at, walk)).rejects.toBeDefined()
  save.close()
  const retry = await openSave([])
  expect(retry.available).toBe(false)
  expect(retry.journal).toEqual(walk)
  await retry.save(retry.point, retry.journal)
  retry.close()
  const next = await openSave([])
  expect(next.available).toBe(true)
  expect(next.journal).toEqual(walk)
  next.close()
})

it('저장을 요청한 그 자리에서 쓰기와 커밋까지 보내 직후의 새로고침에 끊기지 않는다', async () => {
  const save = await openSave([])
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  const commit = vi.spyOn(IDBTransaction.prototype, 'commit')
  const get = vi.spyOn(IDBObjectStore.prototype, 'get')
  const job = save.save(at, view)
  // await 전에 확인한다. 읽기 응답을 기다리는 구현은 여기서 아직 쓰지 못한다.
  expect(put).toHaveBeenCalledTimes(1)
  expect(commit).toHaveBeenCalledTimes(1)
  expect(get).not.toHaveBeenCalled()
  await job
  save.close()
})

it('도장 키가 없던 완료 기록을 옮겨, 이후 오래된 탭이 덮어써도 도장을 유지한다', async () => {
  const stale = await openSave([])
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(database)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const tx = req.result.transaction('player', 'readwrite')
      const quest = { id: 'lake-tower', phase: 'complete' }
      tx.objectStore('player').put({ version: 1, ...at, quest }, 'south')
      tx.oncomplete = () => {
        req.result.close()
        resolve()
      }
    }
  })
  const moved = await openSave([])
  expect(moved.journal).toEqual(done)
  moved.close()
  await expect(stale.save(spawn, view)).rejects.toThrow('다른 탭')
  stale.close()
  const last = await openSave([])
  expect(last.journal).toEqual(done)
  expect(last.point).toEqual(at)
  last.close()
  const grade = await openSave([], 'grade')
  expect(grade.journal).toEqual(emptyJournal)
  grade.close()
})
