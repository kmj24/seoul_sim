import { expect, it } from 'vitest'
import { fileLimit, inspectTransfer, photoLimit } from '../src/game/transfer'
import old from './old-saves.json'

const header = { format: 'seoul-sim.lake', version: 1 }
const sound = { volume: 0, muted: true }
const normal = { ...header, ...old.walk, stamps: ['sky-tower'], sound }
const inspect = (value: unknown) => inspectTransfer(new Blob([JSON.stringify(value)]), [])

it('정상 파일에서 위치, 진행, 도장과 무음을 각각 읽는다', async () => {
  expect(await inspect(normal)).toMatchObject({
    point: { x: -5.83, z: -23.37, yaw: 12 }, sound, issues: [],
    journal: { active: { id: 'lake-tower', next: 8 }, done: ['sky-tower'] },
  })
})

it('구형 완료와 중복 도장을 하나로 합친다', async () => {
  const legacy = { ...header, south: old.complete.south }
  expect((await inspect(legacy)).journal.done).toEqual(['lake-tower'])
  const result = await inspect({ ...legacy, stamps: ['lake-tower', 'lake-tower', 'unknown'] })
  expect(result.journal).toEqual({ active: null, done: ['lake-tower'] })
  expect(result.issues).toEqual(['duplicate', 'stamp'])
})

it('잘못된 좌표와 음량, 사진은 의뢰에 영향을 주지 않는다', async () => {
  const result = await inspect({ ...normal, south: { ...normal.south, x: 99999 }, sound: { volume: 2, muted: false }, photo: { jpeg: '?' } })
  expect(result.point).toBeUndefined()
  expect(result.sound).toBeUndefined()
  expect(result.photoCandidate).toBeUndefined()
  expect(result.issues).toEqual(['point', 'sound', 'photo'])
  expect(result.journal.active?.next).toBe(8)
})

it.each([{ next: -1 }, { route: 'changed' }, { id: 'unknown' }, { phase: 'unknown' }])('손상 의뢰만 제외한다 %o', async (patch) => {
  const result = await inspect({ ...normal, south: { ...normal.south, quest: { ...normal.south.quest, ...patch } } })
  expect(result.issues).toEqual(['quest'])
  expect(result.journal).toEqual({ active: null, done: ['sky-tower'] })
})

it('JPEG 후보의 크기와 날짜를 검사한다', async () => {
  // 디코딩 전 경계 검사만 위한 바이트
  const photo = { jpeg: btoa('\xff\xd8\xff\xff\xd9'), takenAt: 1, width: 1920, height: 1 }
  expect((await inspect({ ...header, photo })).photoCandidate?.blob.size).toBe(5)
  for (const patch of [{ width: 1921 }, { takenAt: 0 }, { jpeg: btoa('x'.repeat(photoLimit + 4)) }])
    expect((await inspect({ ...header, photo: { ...photo, ...patch } })).issues).toEqual(['photo'])
})

it('손상 파일, 다른 버전, 용량 초과는 전체 거부한다', async () => {
  await expect(inspectTransfer(new Blob(['{']), [])).rejects.toThrow()
  await expect(inspect({ ...header, version: 2 })).rejects.toThrow('형식')
  await expect(inspectTransfer(new Blob([new Uint8Array(fileLimit + 1)]), [])).rejects.toThrow('용량')
})
