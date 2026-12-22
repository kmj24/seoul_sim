import { radius } from '../physics/physics'
import { isSafe, plaza, type District } from '../city/routes'
import { initialQuest, type Quest } from './quest'

// 실험(L16)과 자유 플레이(L19)는 서로 다른 데이터베이스를 쓴다. 한쪽의 시험 저장이 다른 쪽을 바꾸지 않는다.
export const database = 'seoul-sim.pilot.v0.rpg'
export const playDatabase = 'seoul-sim.pilot.v0.play'
export type Extras = Record<string, unknown>
const store = 'player'
const grant = 'postcard.lake.1'
export type Point = { x: number; z: number }
export const spawn: Point = { x: plaza[0], z: plaza[1] }

export function validPoint(value: unknown, district: District): value is Point {
  if (!value || typeof value !== 'object') return false
  const { x, z } = value as Point
  if (!Number.isFinite(x) || !Number.isFinite(z) || !isSafe({ x, z })) return false
  return !district.solids.slice(district.floor.length).some(b => {
    const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2)
    const dz = Math.max(0, Math.abs(z - b.z) - b.d / 2)
    return Math.hypot(dx, dz) <= radius
  })
}

export function encode(q: Quest) {
  return { version: 1, accepted: q.accepted, photo: q.photo, completed: q.rewarded,
    grantId: q.rewarded ? grant : null }
}

export function decode(value: unknown): Quest {
  if (value === undefined) return initialQuest
  const row = value as ReturnType<typeof encode>
  if (!row || row.version !== 1 || typeof row.accepted !== 'boolean' ||
      typeof row.completed !== 'boolean' || typeof row.photo !== 'string' ||
      (row.photo && !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(row.photo)) ||
      row.grantId !== (row.completed ? grant : null) ||
      (row.completed && (!row.accepted || !row.photo))) {
    throw new Error('Invalid quest record')
  }
  return { accepted: row.accepted, photo: row.photo, rewarded: row.completed }
}

// 다른 탭의 늦은 수락이나 촬영이 완료된 지급 기록을 되돌리지 않게 한다.
export function merge(saved: Quest, next: Quest): Quest {
  if (saved.rewarded) return saved
  return { accepted: saved.accepted || next.accepted, photo: next.photo || saved.photo,
    rewarded: next.rewarded }
}

function connect(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onblocked = () => { blocked = true; reject(new Error('Blocked')) }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

function read(db: IDBDatabase, keys: readonly string[]) {
  return new Promise<{ state: Quest; point: unknown; extras: Extras }>((resolve, reject) => {
    const tx = db.transaction(store)
    const records = tx.objectStore(store)
    const quest = records.get('quest')
    const accepted = records.get('accepted')
    const reward = records.get(grant)
    const position = records.get('position')
    const extra = keys.map(key => [key, records.get(key)] as const)
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => {
      try {
        const state = decode(reward.result === undefined ? quest.result : reward.result)
        if (reward.result !== undefined && !state.rewarded) throw new Error('Invalid grant')
        resolve({ state: accepted.result === true ? { ...state, accepted: true } : state,
          point: position.result, extras: Object.fromEntries(extra.map(([key, r]) => [key, r.result])) })
      }
      catch (error) { reject(error) }
    }
  })
}

function write(db: IDBDatabase, point: Point, state?: Quest, extras?: Extras) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const records = tx.objectStore(store)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    // 새로고침 전 같은 이벤트에서 모든 쓰기를 예약한다. 읽기 콜백을 기다리지 않는다.
    try {
      records.put(point, 'position')
      for (const [key, value] of Object.entries(extras ?? {})) records.put(value, key)
      if (state?.accepted) records.put(true, 'accepted')
      if (state?.rewarded) {
        records.put(encode(state), grant)
        records.delete('quest')
      } else if (state?.photo) records.put(encode(state), 'quest')
      tx.commit?.()
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

export const failure = '저장 실패 · 이 탭에서 계속할 수 있지만 새로고침하면 최근 진행이 사라질 수 있습니다.'
// 저장에 실패한 최근 상태를 같은 탭 안에서만 데이터베이스별로 보관한다.
const memories = new Map<string, { state: Quest; point: Point; extras?: Extras }>()

export async function loadGame(district: District, name = database, keys: readonly string[] = []) {
  let db: IDBDatabase | undefined
  let state = initialQuest
  let point = spawn
  let recovered = false
  let extras: Extras = {}
  try {
    db = await connect(name)
    const saved = await read(db, keys)
    state = saved.state
    extras = saved.extras
    if (validPoint(saved.point, district)) point = saved.point
    else recovered = saved.point !== undefined || saved.state !== initialQuest
  } catch {
    db?.close()
    db = undefined
  }
  const memory = memories.get(name)
  if (memory) {
    state = merge(state, memory.state)
    extras = { ...extras, ...memory.extras }
    if (validPoint(memory.point, district)) point = memory.point
    else { point = spawn; recovered = true }
  }
  const connection = db
  return {
    state, point, recovered, extras, available: !!connection, dirty: !!memory,
    close: () => connection?.close(),
    async save(position: Point, current: Quest, includeQuest: boolean, more?: Extras) {
      const previous = memories.get(name)
      const merged = previous?.extras || more ? { ...previous?.extras, ...more } : undefined
      const snapshot = { point: position, state: current, extras: merged }
      const pending = includeQuest || !!previous
      memories.set(name, snapshot)
      if (!connection) throw new Error('Unavailable')
      await write(connection, position, pending ? current : undefined, merged)
      if (memories.get(name) === snapshot) memories.delete(name)
    },
  }
}
// 자유 플레이 기록만 지운다. 열린 연결이 있으면 onversionchange에서 닫힌다.
export function clearSave(name: string, onBlocked?: () => void) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    // blocked는 삭제 실패가 아니다. 다른 연결이 닫히면 같은 요청에 success가 올 수 있다.
    request.onblocked = () => onBlocked?.()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      memories.delete(name)
      resolve()
    }
  })
}
export type Game = Awaited<ReturnType<typeof loadGame>>
