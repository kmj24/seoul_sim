import { expect, it, vi, afterEach } from 'vitest'
import { listen, route } from '../src/engine/routes'
import { openSave, restore, database } from '../src/game/save'
import { accept, emptyJournal } from '../src/game/quest'
import { blocks, spawn, trialSpawn } from '../src/world/site'
import { loadSouth } from './south'

afterEach(() => vi.unstubAllGlobals())
it('경로가 달라도 해시 구독 하나만 유지하고 종료 시 해제한다', () => {
  const target = Object.assign(new EventTarget(), { location: { hash: '#map' } })
  const notify = vi.fn()
  const off = listen(target as unknown as Window, notify)
  target.location.hash = '#walk'
  target.dispatchEvent(new Event('hashchange'))
  off()
  target.dispatchEvent(new Event('hashchange'))
  expect(notify.mock.calls).toEqual([['map'], ['walk']])
  expect(route('#missing')).toBe('walk')
})
it('저장 형식, 건물, 물과 경계를 검사한다', async () => {
  const site = await loadSouth()
  const solids = blocks(site)
  const ok = { version: 1, x: -3, z: 14, yaw: 56 }
  expect(restore(ok, solids)).toEqual({ x: -3, z: 14, yaw: 56 })
  for (const p of [
    null,
    { ...ok, z: -48 },
    { ...ok, z: 38 },
    { ...ok, version: 0 },
    { ...ok, yaw: NaN },
    { ...ok, x: 400 },
    { ...ok, z: 49.8 },
  ])
    expect(restore(p, solids)).toEqual(spawn)
})
it('저장소를 차단해도 이 탭의 마지막 체크포인트를 보존한다', async () => {
  const open = vi.fn(() => {
    throw Error('Denied')
  })
  vi.stubGlobal('indexedDB', { open })
  const site = await loadSouth()
  const solids = blocks(site)
  const save = await openSave(solids)
  expect(open).toHaveBeenCalledWith(database, 2)
  expect(save.available).toBe(false)
  const at = { x: 7, z: 5, yaw: 35 }
  const quest = accept(emptyJournal, 'lake-tower', at)
  await expect(save.save(at, quest)).rejects.toThrow()
  await expect(save.save({ ...at, z: -49 }, emptyJournal)).rejects.toThrow()
  save.close()
  const trial = await openSave(solids, 'grade')
  expect(trial.point).toEqual(trialSpawn)
  await expect(trial.save({ ...at, x: 8 }, emptyJournal)).rejects.toThrow()
  trial.close()
  const again = await openSave(solids)
  expect(again.point).toEqual(at)
  expect(again.journal).toEqual(quest)
  again.close()
})
it('앱과 테스트에서 이전 버전의 파일을 가져오지 않는다', () => {
  const sources = import.meta.glob<string>(['../src/**/*.{ts,tsx,css}', './*.ts', '../*.config.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  expect(Object.keys(sources).length).toBeGreaterThan(15)
  expect(
    Object.keys(sources).filter((k) =>
      /(?:from|import)\s*\(?\s*['"`][^'"`\n]*(?:version0_pilot|version1)\//.test(sources[k]),
    ),
  ).toEqual([])
})
