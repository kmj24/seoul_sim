import { afterEach, expect, it, vi } from 'vitest'
import { defaultSettings } from '../src/systems/city/city'
import { land } from '../src/systems/city/routes'
import { initialQuest, inventory } from '../src/systems/rpg/quest'
import { clearSave, loadGame, decode, encode, merge, spawn, validPoint } from '../src/systems/rpg/save'

const district = land(defaultSettings)
const photo = 'data:image/jpeg;base64,/9j/2Q=='
const done = { accepted: true, photo, rewarded: true }

it('광장과 전망점을 허용하고 호수, 건물, 소품, 범위 밖 좌표를 거부한다', () => {
  expect(validPoint(spawn, district)).toBe(true)
  expect(validPoint({ x: 38, z: 87 }, district)).toBe(true)
  for (const p of [null, {}, { x: NaN, z: 0 }, { x: 149, z: 0 }, { x: 0, z: 100 },
    district.mall.position, district.props[0]]) expect(validPoint(p, district)).toBe(false)
})

it('선촬영, 수락, 완료의 지급 ID와 사진을 복원한다', () => {
  for (const q of [initialQuest, { ...initialQuest, photo }, { ...initialQuest, accepted: true }, done])
    expect(decode(encode(q))).toEqual(q)
  expect(encode(done).grantId).toBe('postcard.lake.1')
  expect(inventory(decode(encode(done)))).toEqual({ postcards: 1, xp: 100 })
})

it('손상된 지급 이력이나 다른 버전을 새 진행으로 덮어쓰지 않는다', () => {
  for (const patch of [{ version: 2 }, { photo: '' }, { grantId: null }, { accepted: false },
    { photo: 'https://example.org/photo.jpg' }])
    expect(() => decode({ ...encode(done), ...patch })).toThrow()
})

it('다른 탭에서 뒤늦게 기록해도 완료와 선촬영을 취소하지 않는다', () => {
  expect(merge(done, initialQuest)).toEqual(done)
  expect(merge({ ...initialQuest, photo }, { ...initialQuest, accepted: true }))
    .toEqual({ accepted: true, photo, rewarded: false })
})

afterEach(() => vi.unstubAllGlobals())

it('삭제가 차단되거나 실패해도 의뢰와 두 길 기록은 성공 통지까지 보존한다', async () => {
  const name = 'reset-test'
  const request = { error: new DOMException('Delete failed') } as IDBOpenDBRequest
  const blocked = vi.fn()
  const del = vi.fn(() => request)
  vi.stubGlobal('indexedDB', { open() { throw Error('Offline') }, deleteDatabase: del })
  const read = () => loadGame(district, name)
  const game = await read()
  const extras = { journey: { version: 1, out: 0, back: 1 } }
  await expect(game.save(spawn, done, true, extras)).rejects.toThrow()
  const pending = clearSave(name, blocked)
  request.onblocked!.call(request, {} as IDBVersionChangeEvent)
  expect(blocked).toHaveBeenCalledOnce()
  expect(await read()).toMatchObject({ state: done, dirty: true, extras })
  request.onerror!.call(request, new Event('error'))
  await expect(pending).rejects.toBe(request.error)
  expect(await read()).toMatchObject({ state: done, dirty: true, extras })
  del.mockImplementationOnce(() => { throw Error('Denied') })
  await expect(clearSave(name)).rejects.toThrow('Denied')
  expect(await read()).toMatchObject({ state: done, dirty: true, extras })
  const retry = clearSave(name, blocked)
  request.onblocked!.call(request, {} as IDBVersionChangeEvent)
  expect(await read()).toMatchObject({ state: done, dirty: true })
  request.onsuccess!.call(request, new Event('success'))
  await retry
  expect(await read()).toMatchObject({ state: initialQuest, dirty: false, extras: {} })
})
