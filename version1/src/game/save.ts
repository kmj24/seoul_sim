import { safe, startPoint } from '../world/site'
import type { Terrain } from '../world/terrain'
import type { Point } from '../world/zones'
import { isPhoto, type PhotoStore } from './album'
import { available, current, emptyJournal, findQuest, quests, type Journal, type Quest } from './quest'
import type { Solid } from '../systems/Walker'

export const database = 'seoul-sim.v1.lake'
const store = 'player'
export type Checkpoint = { x: number; z: number; yaw: number }
export function restore(value: unknown, solids: readonly Solid[], mode: Terrain = 'flat'): Checkpoint {
  const p = value as Checkpoint & { version: number }
  return p?.version === 1 && Number.isFinite(p.yaw) && safe(p, solids)
    ? { x: p.x, z: p.z, yaw: p.yaw }
    : { ...startPoint(mode) }
}

// 위치 레코드에는 진행 중인 의뢰 하나만 함께 둔다. 형식은 의뢰가 하나뿐이던 때와 같다.
// phase는 진행 중인 목표의 key다. 예전 기록에는 'complete'도 있다.
type RecordV1 = Checkpoint & {
  version: 1
  quest?: { id: string; phase: string; route?: string; next?: number }
}
// 코스가 바뀌면 표식 번호를 믿을 수 없다. 진행 중이던 의뢰만 처음으로 되돌린다.
const routeOf = ({ goals, track }: Quest) =>
  JSON.stringify([...goals.slice(0, -1).map(({ at }) => at), ...track.stops.map(({ point }) => point)])

function snapshotOf(point: Checkpoint, journal: Journal, mode: Terrain): RecordV1 {
  const record: RecordV1 = { version: 1, x: point.x, z: point.z, yaw: point.yaw }
  const now = mode === 'flat' ? current(journal) : null
  if (now) record.quest = { id: now.id, phase: now.step.key, route: routeOf(now.quest), next: now.next }
  return record
}

// stamps는 도장 키에서 읽은 완료 목록이다. 목록에서 빠진 의뢰의 도장은 보여주지 않고 저장소에 남겨 둔다.
export function restoreJournal(value: unknown, stamps: readonly string[] = [], mode: Terrain = 'flat'): Journal {
  if (mode !== 'flat') return emptyJournal
  const record = value as RecordV1 | undefined
  const saved = record?.version === 1 ? record.quest : undefined
  const legacy = saved?.phase === 'complete' ? saved.id : undefined
  const done = quests.map(({ id }) => id).filter((id) => stamps.includes(id) || id === legacy)
  const quest = saved && findQuest(saved.id)
  if (!saved || !quest || done.includes(quest.id) || !available(quest) || saved.route !== routeOf(quest))
    return { done, active: null }
  const goal = quest.goals.findIndex(({ key }) => key === saved.phase)
  const next = saved.next as number
  const first = goal > 0 ? quest.goals[goal - 1].at + 1 : 0
  if (goal < 0 || !Number.isInteger(next) || next < first || next > quest.goals[goal].at)
    return { done, active: null }
  return { done, active: { id: quest.id, goal, next } }
}

// 도장은 위치 기록과 다른 키에 의뢰마다 따로 둔다. 오래 열린 탭이 위치를 덮어써도 도장은 남는다.
// 첫 의뢰는 이미 쓰던 키를 계속 쓴다.
const stampKey = (id: string) => (id === 'lake-tower' ? 'south-stamp' : `south-stamp:${id}`)
const stampOf = (id: string): [string, unknown] => [stampKey(id), { version: 1, id }]
function isStamp(value: unknown, id: string) {
  const s = value as { version: number; id: string } | undefined
  return s?.version === 1 && s.id === id
}

// 읽기 응답을 기다리지 않고 쓰기와 커밋을 한 번에 요청한다. 직후 새로고침해도 요청은 이미 전달돼 있다.
function write(db: IDBDatabase, records: [key: string, value: unknown][]) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    for (const [key, value] of records) tx.objectStore(store).put(value, key)
    tx.commit()
  })
}

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onblocked = () => {
      blocked = true
      reject(Error('Blocked'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// 위치·의뢰와 같은 DB를 쓰지만, 키와 트랜잭션은 분리해 사진만 교체한다.
function photoStore(db: IDBDatabase | undefined): PhotoStore {
  const key = 'south-photo'
  return {
    async read() {
      if (!db) throw Error('사진 저장소 접근 실패')
      const tx = db.transaction(store)
      const data: unknown = await new Promise((resolve, reject) => {
        const request = tx.objectStore(store).get(key)
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(tx.error)
      })
      if (data === undefined) return null
      if (!isPhoto(data)) throw Error('사진 형식 오류')
      return data
    },
    async write(photo) {
      if (!db || !isPhoto(photo)) throw Error('사진 저장 실패')
      await write(db, [[key, photo]])
    },
  }
}

const pending = new Map<Terrain, { record: RecordV1; done: readonly string[] }>()
export async function openSave(
  solids: readonly Solid[],
  mode: Terrain = 'flat',
  // 저장된 위치의 장애물은 그 주변을 불러와야 알 수 있다.
  prepare?: (p: Point) => Promise<void>,
) {
  const key = mode === 'grade' ? 'south-grade' : 'south'
  let db: IDBDatabase | undefined
  let record: unknown
  let stamps: string[] = []
  try {
    db = await connect()
    const reader = db.transaction(store)
    const marks = mode === 'flat' ? quests.map(({ id }) => ({ id, request: reader.objectStore(store).get(stampKey(id)) })) : []
    record = await new Promise((resolve, reject) => {
      const request = reader.objectStore(store).get(key)
      reader.oncomplete = () => resolve(request.result)
      reader.onabort = () => reject(reader.error)
    })
    stamps = marks.filter(({ id, request }) => isStamp(request.result, id)).map(({ id }) => id)
    // 도장 키가 생기기 전에 완료한 기록을 옮긴다. 실패하면 다음 접속에서 다시 시도한다.
    const moved = restoreJournal(record, [], mode).done.filter((id) => !stamps.includes(id))
    if (moved.length) await write(db, moved.map(stampOf)).catch(() => {})
  } catch {
    db?.close()
    db = undefined
  }
  const cached = pending.get(mode)
  try {
    const p = (cached?.record ?? record) as Point | undefined
    await prepare?.(Number.isFinite(p?.x) && Number.isFinite(p?.z) ? p! : startPoint(mode))
  } catch (error) {
    db?.close()
    throw error
  }
  return {
    photos: mode === 'flat' ? photoStore(db) : null,
    point: restore(cached?.record ?? record, solids, mode),
    journal: restoreJournal(cached?.record ?? record, [...stamps, ...(cached?.done ?? [])], mode),
    available: !!db && !cached,
    close: () => db?.close(),
    async save(point: Checkpoint, journal: Journal) {
      if (!safe(point, solids) || !Number.isFinite(point.yaw)) throw Error('안전 위치가 아닙니다.')
      const snapshot = { record: snapshotOf(point, journal, mode), done: journal.done }
      pending.set(mode, snapshot)
      if (!db) throw Error('저장소 접근 실패')
      const stamps = mode === 'flat' ? journal.done.map(stampOf) : []
      await write(db, [[key, snapshot.record], ...stamps])
      if (pending.get(mode) === snapshot) pending.delete(mode)
    },
  }
}
