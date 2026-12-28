import { safe, startPoint } from '../world/site'
import type { Terrain } from '../world/terrain'
import type { Point } from '../world/zones'
import { isPhoto, type PhotoStore } from './album'
import { available, current, emptyJournal, findQuest, quests, type Journal, type Quest } from './quest'
import type { Solid } from '../systems/Walker'

export const database = 'seoul-sim.v2.lake'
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

export function snapshotOf(point: Checkpoint, journal: Journal, mode: Terrain): RecordV1 {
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
export const stampKey = (id: string) => (id === 'lake-tower' ? 'south-stamp' : `south-stamp:${id}`)
export const stampOf = (id: string): [string, unknown] => [stampKey(id), { version: 1, id }]
export function isStamp(value: unknown, id: string) {
  const s = value as { version: number; id: string } | undefined
  return s?.version === 1 && s.id === id
}

export const guards = 'save-revisions'
export class SaveConflict extends Error {
  name = 'SaveConflict'
  constructor() { super('다른 탭에 더 최신 기록이 있습니다.') }
}

// 같은 항목에 한 행만 허용한다. 읽었던 행을 지운 뒤 새 행을 추가하면
// 다른 탭이 먼저 교체한 경우 고유 인덱스 충돌로 전체 쓰기가 취소된다.
function guard(tx: IDBTransaction) {
  return tx.objectStore(guards).index('slot')
}
export function replaceRevision(tx: IDBTransaction, slot: string) {
  const index = guard(tx)
  const request = index.getKey(slot)
  request.onsuccess = () => {
    if (request.result !== undefined) index.objectStore.delete(request.result)
    index.objectStore.add({ slot }, crypto.randomUUID())
  }
}

class Revision {
  private queued = new Set<string>()
  constructor(readonly slot: string, public current?: IDBValidKey) {}

  write(db: IDBDatabase, records: [string, unknown][]) {
    return new Promise<void>((resolve, reject) => {
      const token = crypto.randomUUID()
      const tx = db.transaction([store, guards], 'readwrite')
      const revisions = tx.objectStore(guards)
      let failure: unknown
      let conflict = false
      // 취소된 트랜잭션에 원인을 남기지 않는 브라우저가 있어 처음 실패한 요청의 오류를 기억한다.
      const watch = (request: IDBRequest) => {
        request.addEventListener('error', () => {
          failure ??= request.error
        })
        return request
      }
      const settle = (saved: boolean) => {
        this.queued.delete(token)
        if (saved) this.current = token
        if (conflict) reject(new SaveConflict())
        else if (failure || !saved) reject(failure ?? tx.error ?? Error('저장 중단'))
        else resolve()
      }
      // WebKit의 개인정보 보호 창은 사진을 쓰지 못해도 완료로 끝낸다. 실패를 함께 확인한다.
      tx.oncomplete = () => settle(!conflict)
      tx.onabort = () => settle(false)
      try {
        for (const [key, value] of records) watch(tx.objectStore(store).put(value, key))
        // 충돌 검사는 반드시 마지막에 요청한다. Firefox는 commit() 뒤에 실패한 요청 다음으로
        // 다른 요청이 성공하면 취소하지 않고 저장해, 오래된 탭이 새 기록을 덮어쓴다.
        if (this.current !== undefined) revisions.delete(this.current)
        // 같은 세션이 앞서 보낸 미완료 쓰기는 성공·실패 어느 쪽이든 이어받는다.
        for (const previous of this.queued) revisions.delete(previous)
        const claim = watch(revisions.add({ slot: this.slot }, token))
        claim.addEventListener('error', () => {
          conflict = claim.error?.name === 'ConstraintError'
        })
        this.queued.add(token)
        tx.commit()
      } catch (error) {
        failure = error
        try { tx.abort() } catch { /* 앞선 요청이 이미 중단했다. */ }
      }
    })
  }
}

export function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 2)
    let blocked = false
    request.onupgradeneeded = () => {
      const db = request.result
      const player = db.objectStoreNames.contains(store)
        ? request.transaction!.objectStore(store) : db.createObjectStore(store)
      const revisions = db.createObjectStore(guards)
      revisions.createIndex('slot', 'slot', { unique: true })
      for (const slot of ['south', 'south-grade', 'south-photo']) {
        const old = player.getKey(slot)
        old.onsuccess = () => {
          if (old.result !== undefined) revisions.add({ slot }, crypto.randomUUID())
        }
      }
    }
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

function photoStore(connection: () => Promise<IDBDatabase>, revision: Revision): PhotoStore {
  const key = revision.slot
  return {
    async read() {
      const db = await connection()
      const tx = db.transaction([store, guards])
      const data: unknown = await new Promise((resolve, reject) => {
        const request = tx.objectStore(store).get(key)
        const token = guard(tx).getKey(key)
        tx.oncomplete = () => {
          revision.current = token.result
          resolve(request.result)
        }
        tx.onabort = () => reject(tx.error)
      })
      if (data === undefined) return null
      if (!isPhoto(data)) throw Error('사진 형식 오류')
      return data
    },
    async write(photo) {
      if (!isPhoto(photo)) throw Error('사진 저장 실패')
      await revision.write(await connection(), [[key, photo]])
    },
  }
}

const pending = new Map<Terrain, { record: RecordV1; done: readonly string[]; revision: Revision }>()
export async function openSave(
  solids: readonly Solid[],
  mode: Terrain = 'flat',
  // 저장된 위치의 장애물은 그 주변을 불러와야 알 수 있다.
  prepare?: (p: Point) => Promise<void>,
) {
  const key = mode === 'grade' ? 'south-grade' : 'south'
  let db: IDBDatabase | undefined
  const progress = new Revision(key)
  const photo = new Revision('south-photo')
  let record: unknown
  let stamps: string[] = []
  try {
    db = await connect()
    const reader = db.transaction([store, guards])
    const token = guard(reader).getKey(key)
    const photoToken = guard(reader).getKey(photo.slot)
    const marks = mode === 'flat' ? quests.map(({ id }) => ({ id, request: reader.objectStore(store).get(stampKey(id)) })) : []
    record = await new Promise((resolve, reject) => {
      const request = reader.objectStore(store).get(key)
      reader.oncomplete = () => resolve(request.result)
      reader.onabort = () => reject(reader.error)
    })
    progress.current = token.result
    photo.current = photoToken.result
    stamps = marks.filter(({ id, request }) => isStamp(request.result, id)).map(({ id }) => id)
    // 도장 키가 생기기 전에 완료한 기록을 옮긴다. 실패하면 다음 접속에서 다시 시도한다.
    const moved = restoreJournal(record, [], mode).done.filter((id) => !stamps.includes(id))
    if (moved.length) {
      await progress.write(db, moved.map(stampOf)).catch(() => {})
    }
  } catch {
    db?.close()
    db = undefined
  }
  let closed = false
  let opening: Promise<IDBDatabase> | undefined
  function reconnect() {
    if (db) return Promise.resolve(db)
    return opening ??= connect().then(connection => {
      if (closed) {
        connection.close()
        throw Error('종료된 산책')
      }
      return db = connection
    }).finally(() => { opening = undefined })
  }
  const cached = pending.get(mode)
  const revision = cached?.revision ?? progress
  try {
    const p = (cached?.record ?? record) as Point | undefined
    await prepare?.(Number.isFinite(p?.x) && Number.isFinite(p?.z) ? p! : startPoint(mode))
  } catch (error) {
    db?.close()
    throw error
  }
  return {
    photos: mode === 'flat' ? photoStore(reconnect, photo) : null,
    point: restore(cached?.record ?? record, solids, mode),
    journal: restoreJournal(cached?.record ?? record, [...stamps, ...(cached?.done ?? [])], mode),
    available: !!db && !cached,
    close: () => { closed = true; db?.close() },
    async save(point: Checkpoint, journal: Journal) {
      if (!safe(point, solids) || !Number.isFinite(point.yaw)) throw Error('안전 위치가 아닙니다.')
      const snapshot = { record: snapshotOf(point, journal, mode), done: journal.done, revision }
      pending.set(mode, snapshot)
      const stamps = mode === 'flat' ? journal.done.map(stampOf) : []
      try {
        await revision.write(db ?? await reconnect(), [[key, snapshot.record], ...stamps])
      } catch (error) {
        if (error instanceof SaveConflict && pending.get(mode) === snapshot) pending.delete(mode)
        throw error
      }
      if (pending.get(mode) === snapshot) pending.delete(mode)
    },
  }
}
