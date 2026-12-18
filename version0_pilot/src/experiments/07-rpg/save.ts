import { radius } from '../03-physics/physics'
import { isSafe, plaza, type District } from '../04-city/routes'
import { initialQuest, type Quest } from './quest'

export const database = 'seoul-sim.pilot.v0.rpg'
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

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1)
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

function read(db: IDBDatabase) {
  return new Promise<{ state: Quest; point: unknown }>((resolve, reject) => {
    const tx = db.transaction(store)
    const records = tx.objectStore(store)
    const quest = records.get('quest')
    const accepted = records.get('accepted')
    const reward = records.get(grant)
    const position = records.get('position')
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => {
      try {
        const state = decode(reward.result === undefined ? quest.result : reward.result)
        if (reward.result !== undefined && !state.rewarded) throw new Error('Invalid grant')
        resolve({ state: accepted.result === true ? { ...state, accepted: true } : state,
          point: position.result })
      }
      catch (error) { reject(error) }
    }
  })
}

function write(db: IDBDatabase, point: Point, state?: Quest) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    const records = tx.objectStore(store)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    // 새로고침 전 같은 이벤트에서 모든 쓰기를 예약한다. 읽기 콜백을 기다리지 않는다.
    try {
      records.put(point, 'position')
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
let memory: { state: Quest; point: Point } | undefined

export async function loadGame(district: District) {
  let db: IDBDatabase | undefined
  let state = initialQuest
  let point = spawn
  let recovered = false
  try {
    db = await connect()
    const saved = await read(db)
    state = saved.state
    if (validPoint(saved.point, district)) point = saved.point
    else recovered = saved.point !== undefined || saved.state !== initialQuest
  } catch {
    db?.close()
    db = undefined
  }
  if (memory) {
    state = merge(state, memory.state)
    if (validPoint(memory.point, district)) point = memory.point
    else { point = spawn; recovered = true }
  }
  const connection = db
  return {
    state, point, recovered, available: !!connection, dirty: !!memory,
    close: () => connection?.close(),
    async save(position: Point, current: Quest, includeQuest: boolean) {
      const snapshot = { point: position, state: current }
      const pending = includeQuest || !!memory
      memory = snapshot
      if (!connection) throw new Error('Unavailable')
      await write(connection, position, pending ? current : undefined)
      if (memory === snapshot) memory = undefined
    },
  }
}
export type Game = Awaited<ReturnType<typeof loadGame>>
