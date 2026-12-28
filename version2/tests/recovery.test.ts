import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connect, database, guards, openSave, SaveConflict } from '../src/game/save'
import { emptyJournal } from '../src/game/quest'
import { spawn } from '../src/world/site'
import { WalkAlbum } from '../src/game/album'
import { apply, preview } from '../src/game/importSave'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const next = { ...spawn, yaw: 93 }
const done = { done: ['lake-tower'], active: null }
const photo = (takenAt: number) => ({ takenAt, width: 1, height: 1, blob: new Blob(['a'], {type:'image/jpeg'}) })

it('도장 쓰기에서 용량을 초과하면 위치까지 원복하고 새 사진은 유지한다', async () => {
  const save = await openSave([])
  await save.save(spawn, emptyJournal)
  const original = IDBObjectStore.prototype.put
  const mock = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
    if (key === 'south-stamp') throw new DOMException('full', 'QuotaExceededError')
    return original.call(this, value, key)
  })
  await expect(save.save(next, done)).rejects.toMatchObject({ name: 'QuotaExceededError' })
  mock.mockRestore()
  await save.photos!.write(photo(4))
  // 같은 탭의 임시 진행을 읽지 않고 커밋된 저장소를 검사한다.
  const db = await connect()
  const tx = db.transaction('player')
  const point = tx.objectStore('player').get('south')
  const stamp = tx.objectStore('player').get('south-stamp')
  await new Promise(resolve => { tx.oncomplete = resolve })
  expect(point.result).toMatchObject(spawn)
  expect(stamp.result).toBeUndefined()
  db.close()
  await save.save(next, done)
  save.close()
  const restored = await openSave([])
  expect(restored.point).toEqual(next)
  expect(restored.journal).toEqual(done)
  expect((await restored.photos!.read())?.takenAt).toBe(4)
  restored.close()
})

it('차단 해제 후 같은 세션에서 사진과 위치를 다시 저장한다', async () => {
  const factory = indexedDB
  vi.stubGlobal('indexedDB', { open() { throw Error('Denied') } })
  const save = await openSave([])
  const album = new WalkAlbum(save.photos!, async () => photo(2))
  await album.shoot()
  await expect(save.save(next, done)).rejects.toThrow()
  expect(album.snapshot().status).toBe('temporary')
  vi.stubGlobal('indexedDB', factory)
  await Promise.all([save.save(next, done), album.retry()])
  save.close()
  const restored = await openSave([])
  expect(restored.point).toEqual(next)
  expect((await restored.photos!.read())?.takenAt).toBe(2)
  restored.close()
})

it('같은 탭이 두 번 저장한 사이에 열린 탭도 최신 위치와 사진을 덮지 못한다', async () => {
  const first = await openSave([])
  await first.save(spawn, emptyJournal)
  await first.photos!.write(photo(1))
  const stale = await openSave([])
  await stale.photos!.read()
  await first.save(next, done)
  await first.photos!.write(photo(2))
  await expect(stale.save(spawn, emptyJournal)).rejects.toBeInstanceOf(SaveConflict)
  const album = new WalkAlbum(stale.photos!, async () => photo(3))
  await album.shoot()
  expect(album.snapshot()).toMatchObject({ conflict: true, status: 'temporary' })
  first.close()
  stale.close()
  const restored = await openSave([])
  expect(restored.point).toEqual(next)
  expect(restored.journal).toEqual(done)
  expect((await restored.photos!.read())?.takenAt).toBe(2)
  restored.close()
})

it('충돌 검사를 마지막에 요청해 앞선 쓰기까지 함께 취소되게 한다', async () => {
  const save = await openSave([])
  const calls: string[] = []
  for (const name of ['put', 'delete', 'add'] as const) {
    const original = IDBObjectStore.prototype[name]
    vi.spyOn(IDBObjectStore.prototype, name).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      calls.push(name)
      return (original as (...args: unknown[]) => never).apply(this, args)
    } as never)
  }
  await save.save(spawn, emptyJournal)
  await save.save(next, done)
  expect(calls).toEqual(['put', 'add', 'put', 'put', 'delete', 'add'])
  save.close()
})

it('DB 1 연결을 종료하고 기존 기록을 보존하며 구버전 재연결을 거절한다', async () => {
  const old = indexedDB.open(database, 1)
  old.onupgradeneeded = () => old.result.createObjectStore('player').put({version:1,...next}, 'south')
  await new Promise(resolve => { old.onsuccess = resolve })
  old.result.onversionchange = () => old.result.close()
  const save = await openSave([])
  expect(save.point).toEqual(next)
  const request = indexedDB.open(database, 1)
  await new Promise(resolve => { request.onerror = resolve })
  expect(request.error?.name).toBe('VersionError')
  await Promise.all([save.save(spawn, emptyJournal), save.save(next, done)])
  const db = await connect()
  const count = db.transaction(guards).objectStore(guards).count()
  await new Promise(resolve => { count.onsuccess = resolve })
  expect(count.result).toBe(1)
  db.close()
  save.close()
})

it('도장만 가져온 뒤에도 이전 탭의 쓰기를 차단한다', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  const save = await openSave([])
  const plan = await preview(new Blob([JSON.stringify({format:'seoul-sim.lake', version:1, stamps:['lake-tower']})]))
  await apply(plan, plan.defaults)
  await expect(save.save(next, emptyJournal)).rejects.toBeInstanceOf(SaveConflict)
  save.close()
  const after = await openSave([])
  expect(after.journal).toEqual(done)
  after.close()
})

it('접근 거부 중 시작한 세션이 기존 정상 위치를 덮지 않는다', async () => {
  const factory = indexedDB
  const writer = await openSave([])
  await writer.save(next, done)
  writer.close()
  vi.stubGlobal('indexedDB', { open() { throw Error('Denied') } })
  const blocked = await openSave([])
  vi.stubGlobal('indexedDB', factory)
  await expect(blocked.save(spawn, emptyJournal)).rejects.toBeInstanceOf(SaveConflict)
  blocked.close()
  const restored = await openSave([])
  expect(restored.available).toBe(true)
  expect(restored.point).toEqual(next)
  expect(restored.journal).toEqual(done)
  restored.close()
})

it('가져오기에서 도장 쓰기가 실패하면 위치와 변경 검사 값도 원복한다', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  const writer = await openSave([])
  await writer.save(spawn, emptyJournal)
  const file = new Blob([JSON.stringify({
    format:'seoul-sim.lake', version:1, south:{version:1,...next}, stamps:['lake-tower']
  })])
  const plan = await preview(file)
  const original = IDBObjectStore.prototype.put
  const mock = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, data, key) {
    if (key === 'south-stamp') throw Error('Quota')
    return original.call(this, data, key)
  })
  await expect(apply(plan, {...plan.defaults, point:true})).rejects.toThrow()
  mock.mockRestore()
  const restored = await openSave([])
  expect(restored.point).toEqual(spawn)
  expect(restored.journal).toEqual(emptyJournal)
  restored.close()
  await writer.save(next, done)
  writer.close()
})
