import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { captureFrame, isPhoto, WalkAlbum, type Photo } from '../src/game/album'
import { openSave } from '../src/game/save'
import { accept, emptyJournal, observed } from '../src/game/quest'
import { spawn } from '../src/world/site'

const first: Photo = { width: 1280, height: 720, takenAt: 1, blob: new Blob(['a'], { type: 'image/jpeg' }) }
const latest: Photo = { width: 390, height: 844, takenAt: 2, blob: new Blob(['b'], { type: 'image/jpeg' }) }
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('촬영 시점에 캔버스를 복사하고 긴 변만 최대 1920px로 제한한다', async () => {
  const drawImage = vi.fn()
  const toBlob = vi.fn((cb: BlobCallback) => cb(first.blob))
  const cancel = vi.fn()
  vi.stubGlobal('requestAnimationFrame', () => 7)
  vi.stubGlobal('cancelAnimationFrame', cancel)
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage }), toBlob }) })
  const source = { width: 3840, height: 2160 } as HTMLCanvasElement
  const job = captureFrame(source)
  expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 1920, 1080)
  expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.92)
  expect(await job).toMatchObject({ width: 1920, height: 1080 })
  expect(await captureFrame({ width: 390, height: 844 } as HTMLCanvasElement)).toMatchObject({
    width: 390,
    height: 844,
  })
  toBlob.mockImplementationOnce((cb) => cb(null))
  await expect(captureFrame(source)).rejects.toThrow()
  // 성공과 실패 모두 프레임 요청을 남기지 않는다.
  expect(cancel.mock.calls).toEqual([[7], [7], [7]])
})

it('빈 앨범에서 두 장을 촬영하면 재접속 시 마지막 사진과 진행 중인 의뢰만 복원한다', async () => {
  const save = await openSave([])
  const q = observed(accept(emptyJournal, 'lake-tower', spawn), 'lake')
  const album = new WalkAlbum(
    save.photos!,
    vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(latest),
  )
  await album.load()
  expect(album.snapshot()).toEqual({ status: 'ready', photo: null })
  await album.shoot()
  await Promise.all([album.shoot(), save.save(spawn, q)])
  expect(album.snapshot().status).toBe('saved')
  save.close()
  const next = await openSave([])
  const photo = await next.photos!.read()
  expect(photo?.takenAt).toBe(2)
  expect(await photo?.blob.text()).toBe('b')
  expect(next.journal).toEqual(q)
  next.close()
  const grade = await openSave([], 'grade')
  expect(grade.photos).toBeNull()
  grade.close()
})

it('촬영과 쓰기가 끝날 때까지 추가 셔터와 늦은 복원 요청을 무시한다', async () => {
  let finish!: () => void
  const write = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const capture = vi.fn(async () => first)
  const read = vi.fn(async () => null)
  const album = new WalkAlbum({ write, read }, capture)
  const updates: string[] = []
  const stop = album.subscribe(() => updates.push(album.snapshot().status))
  await album.load()
  const job = album.shoot()
  await album.shoot()
  expect(album.snapshot().status).toBe('saving')
  await album.shoot()
  await album.load()
  stop()
  finish()
  await job
  expect(updates).toEqual(['loading', 'ready', 'capturing', 'saving'])
  expect(album.snapshot()).toEqual({ status: 'saved', photo: first })
  for (const f of [capture, read, write]) expect(f).toHaveBeenCalledTimes(1)
})

it('인코딩에 실패하면 직전 사진과 저장소를 건드리지 않는다', async () => {
  const write = vi.fn()
  const album = new WalkAlbum({ write, read: async () => first }, async () => {
    throw Error('encode')
  })
  await album.load()
  await album.shoot()
  expect(album.snapshot()).toEqual({ status: 'captureError', photo: first })
  expect(write).not.toHaveBeenCalled()
})

it('사진 트랜잭션이 중단돼도 이전 사진과 도장은 남고 새 사진만 재시도한다', async () => {
  const save = await openSave([])
  const photos = save.photos!
  await photos.write(first)
  await save.save(spawn, { done: ['lake-tower'], active: null })
  const capture = vi.fn(async () => latest)
  const album = new WalkAlbum(photos, capture)
  await album.load()
  const put = IDBObjectStore.prototype.put
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(function (
    this: IDBObjectStore,
    data,
    key,
  ) {
    const request = put.call(this, data, key)
    this.transaction.abort()
    return request
  })
  await album.shoot()
  expect(album.snapshot()).toEqual({ status: 'temporary', photo: latest })
  expect((await photos.read())?.takenAt).toBe(1)
  const check = await openSave([])
  expect(check.journal.done).toEqual(['lake-tower'])
  expect(check.point).toEqual(spawn)
  check.close()
  await album.retry()
  expect(capture).toHaveBeenCalledTimes(1)
  expect(album.snapshot().status).toBe('saved')
  expect((await photos.read())?.takenAt).toBe(2)
  save.close()
})

it('손상된 사진 메타데이터와 저장소 접근 거부를 처리한다', async () => {
  for (const patch of [
    { width: -1 },
    { height: 1921 },
    { blob: null },
    { blob: new Blob(['x']) },
    { takenAt: NaN },
    { takenAt: 0 },
  ]) {
    expect(isPhoto({ ...first, ...patch })).toBe(false)
  }
  vi.stubGlobal('indexedDB', {
    open() {
      throw Error('Denied')
    },
  })
  const save = await openSave([])
  const album = new WalkAlbum(save.photos!, async () => first)
  await album.load()
  expect(album.snapshot().status).toBe('readError')
  await album.shoot()
  expect(album.snapshot()).toEqual({ status: 'temporary', photo: first })
  save.close()
})
