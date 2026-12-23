import { safe, startPoint } from '../world/site'
import type { Terrain } from '../world/terrain'
import { isPhoto, type PhotoStore } from './album'
import { course } from './course'
import { active, newQuest, questAvailable, viewIndex, type Quest } from './quest'
import type { Solid } from '../systems/Walker'

export const database = 'seoul-sim.v1.lake'
const store = 'player'
export type Checkpoint = { x: number; z: number; yaw: number }
export function restore(value: unknown, solids: Solid[], mode: Terrain = 'flat'): Checkpoint {
  const p = value as Checkpoint & { version: number }
  return p?.version === 1 && Number.isFinite(p.yaw) && safe(p, solids)
    ? { x: p.x, z: p.z, yaw: p.yaw }
    : { ...startPoint(mode) }
}

// 기존 위치 레코드에 의뢰만 선택적으로 추가한다. 도장은 경로가 바뀌어도 유지한다.
const questId = 'lake-tower'
const route = JSON.stringify([viewIndex, ...course.map(({ point }) => point)])
type RecordV1 = Checkpoint & {
  version: 1
  quest?:
    | { id: string; phase: 'complete' }
    | { id: string; phase: 'view' | 'walk'; route: string; next: number }
}

function snapshotOf(point: Checkpoint, quest: Quest, mode: Terrain): RecordV1 {
  const record: RecordV1 = { version: 1, x: point.x, z: point.z, yaw: point.yaw }
  if (mode === 'flat') {
    if (active(quest)) record.quest = { id: questId, phase: quest.phase, route, next: quest.next }
    else if (quest.phase === 'complete') record.quest = { id: questId, phase: 'complete' }
  }
  return record
}

export function restoreQuest(value: unknown, mode: Terrain = 'flat'): Quest {
  const record = value as RecordV1 | undefined
  if (mode !== 'flat' || record?.version !== 1 || record.quest?.id !== questId) return newQuest
  const q = record.quest
  if (q.phase === 'complete') return { phase: 'complete' }
  if (!questAvailable || q.route !== route || !Number.isInteger(q.next)) return newQuest
  if (q.phase === 'view' && q.next >= 0 && q.next <= viewIndex) return { phase: 'view', next: q.next }
  if (q.phase === 'walk' && q.next > viewIndex && q.next < course.length)
    return { phase: 'walk', next: q.next }
  return newQuest
}

// 도장은 위치 기록과 다른 키에 둔다. 오래 열린 탭이 위치를 덮어써도 도장은 남는다.
const stampKey = 'south-stamp'
const stamp = { version: 1, id: questId }
function isStamp(value: unknown) {
  const s = value as typeof stamp | undefined
  return s?.version === 1 && s.id === questId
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

const pending = new Map<Terrain, RecordV1>()
export async function openSave(solids: Solid[], mode: Terrain = 'flat') {
  const key = mode === 'grade' ? 'south-grade' : 'south'
  let db: IDBDatabase | undefined
  let record: unknown
  let stamped = false
  try {
    db = await connect()
    const reader = db.transaction(store)
    const mark = mode === 'flat' ? reader.objectStore(store).get(stampKey) : null
    record = await new Promise((resolve, reject) => {
      const request = reader.objectStore(store).get(key)
      reader.oncomplete = () => resolve(request.result)
      reader.onabort = () => reject(reader.error)
    })
    stamped = isStamp(mark?.result)
    // 도장 키가 생기기 전에 완료한 기록을 옮긴다. 실패하면 다음 접속에서 다시 시도한다.
    if (!stamped && restoreQuest(record, mode).phase === 'complete')
      await write(db, [[stampKey, stamp]]).catch(() => {})
  } catch {
    db?.close()
    db = undefined
  }
  const cached = pending.get(mode)
  return {
    photos: mode === 'flat' ? photoStore(db) : null,
    point: restore(cached ?? record, solids, mode),
    quest: stamped ? ({ phase: 'complete' } as Quest) : restoreQuest(cached ?? record, mode),
    available: !!db && !cached,
    close: () => db?.close(),
    async save(point: Checkpoint, quest: Quest) {
      if (!safe(point, solids) || !Number.isFinite(point.yaw)) throw Error('안전 위치가 아닙니다.')
      const snapshot = snapshotOf(point, quest, mode)
      pending.set(mode, snapshot)
      if (!db) throw Error('저장소 접근 실패')
      const complete = mode === 'flat' && quest.phase === 'complete'
      await write(db, complete ? [[key, snapshot], [stampKey, stamp]] : [[key, snapshot]])
      if (pending.get(mode) === snapshot) pending.delete(mode)
    },
  }
}
