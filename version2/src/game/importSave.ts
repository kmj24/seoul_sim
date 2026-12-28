import { loadTile } from '../world/area'
import { fixedSolids, safe, spawn, zoneSolids } from '../world/site'
import { plan } from '../world/zones'
import { isPhoto, type Photo } from './album'
import { quests, type Journal } from './quest'
import { connect, database, guards, replaceRevision, isStamp, restoreJournal, snapshotOf, stampKey, stampOf, type Checkpoint } from './save'
import { soundKey } from './sound'
import { inspectTransfer } from './transfer'

// SOF를 먼저 확인해 큰 비트맵을 만들지 않는다. 산책 캔버스는 일반 JPEG를 생성한다.
export async function validJpeg(photo: Photo) {
  const view = new DataView(await photo.blob.arrayBuffer())
  let i = 2
  while (i + 4 < view.byteLength && view.getUint8(i++) === 255) {
    while (i < view.byteLength && view.getUint8(i) === 255) i++
    if (i + 3 > view.byteLength) return false
    const marker = view.getUint8(i++)
    const size = view.getUint16(i)
    if (size < 2 || i + size > view.byteLength || marker === 0xda) return false
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (![0xc0, 0xc1, 0xc2].includes(marker) || size < 8 ||
          view.getUint16(i + 3) !== photo.height || view.getUint16(i + 5) !== photo.width) return false
      try {
        const image = await createImageBitmap(photo.blob)
        const ok = image.width === photo.width && image.height === photo.height
        image.close()
        return ok
      } catch { return false }
    }
    i += size
  }
  return false
}

const ids = quests.map(q => q.id)
const keys = ['south', 'south-photo', ...ids.map(stampKey)]
type Records = Record<string, unknown>
function read(store: IDBObjectStore, ready: (records: Records) => void) {
  const requests = keys.map(key => store.get(key))
  requests[requests.length - 1].onsuccess = () =>
    ready(Object.fromEntries(keys.map((key, i) => [key, requests[i].result])))
}

async function existing(): Promise<Records> {
  if (!(await indexedDB.databases()).some(d => d.name === database)) return {}
  // 미리보기와 취소는 구형 DB의 버전도 변경하지 않는다.
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database)
    request.onupgradeneeded = () => request.transaction?.abort()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<Records>((resolve, reject) => {
      const tx = db.transaction('player')
      tx.onabort = () => reject(tx.error)
      read(tx.objectStore('player'), resolve)
    })
  } finally { db.close() }
}

async function samePhoto(a: unknown, b: unknown) {
  if (!isPhoto(a) || !isPhoto(b)) return false
  if (a.blob.size !== b.blob.size) return false
  const left = new Uint8Array(await a.blob.arrayBuffer())
  const right = new Uint8Array(await b.blob.arrayBuffer())
  return left.every((byte, i) => byte === right[i])
}
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export type Choice = Record<'point' | 'quest' | 'photo' | 'sound', boolean>

export async function preview(file: Blob) {
  const incoming = await inspectTransfer(file, fixedSolids('flat'))
  const { point, photoCandidate } = incoming
  if (point) {
    const tiles = await Promise.all([...plan(point).keys()].map(loadTile))
    if (!safe(point, tiles.flatMap(tile => zoneSolids(tile.id, tile, 'flat')))) {
      incoming.point = undefined
      incoming.issues.push('point')
    }
  }
  if (photoCandidate && !await validJpeg(photoCandidate)) {
    incoming.photoCandidate = undefined
    incoming.issues.push('photo')
  }
  const records = await existing()
  const rawSound = localStorage.getItem(soundKey)
  let sound: unknown
  try { sound = JSON.parse(rawSound ?? 'null') } catch { sound = null }
  const south = records.south as (Checkpoint & {version: number; quest?: unknown}) | undefined
  const oldPoint = south?.version === 1 && [south.x, south.z, south.yaw].every(Number.isFinite)
    ? { x: south.x, z: south.z, yaw: south.yaw } : undefined
  const stamped = ids.filter(id => isStamp(records[stampKey(id)], id))
  const old = restoreJournal(south, stamped)
  const done = ids.filter(id => old.done.includes(id) || incoming.journal.done.includes(id))
  const added = done.filter(id => !old.done.includes(id))
  const active = incoming.journal.active
  const oldPhoto = records['south-photo']
  const changed = {
    point: !!incoming.point && !equal(oldPoint, incoming.point),
    quest: !!active && !done.includes(active.id) && !equal(old.active, active),
    photo: !!incoming.photoCandidate && !await samePhoto(oldPhoto, incoming.photoCandidate),
    sound: !!incoming.sound && !equal(sound, incoming.sound),
  }
  const defaults: Choice = {
    point: changed.point && south === undefined,
    quest: changed.quest && !south?.quest,
    photo: changed.photo && oldPhoto === undefined,
    sound: changed.sound && rawSound === null,
  }
  return { records, rawSound, oldPoint, old, oldPhoto, sound, incoming, added, done, changed, defaults }
}
export type Preview = Awaited<ReturnType<typeof preview>>

export async function apply(p: Preview, use: Choice) {
  const { incoming, records, old, done } = p
  const active = use.quest ? incoming.journal.active : old.active
  const journal: Journal = { done, active: active && !done.includes(active.id) ? active : null }
  const writes: [string, unknown][] = p.added.map(stampOf)
  if (use.point || use.quest || old.active !== journal.active) {
    const point = (use.point ? incoming.point : p.oldPoint) ?? spawn
    const record = snapshotOf(point, journal, 'flat')
    // 구형 complete가 위치 교체로 사라져도 도장은 남긴다.
    for (const id of old.done) if (!isStamp(records[stampKey(id)], id)) writes.push(stampOf(id))
    writes.push(['south', record])
  }
  if (use.photo && incoming.photoCandidate) writes.push(['south-photo', incoming.photoCandidate])
  const db = await connect()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['player', guards], 'readwrite')
      const store = tx.objectStore('player')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? Error('기록이 바뀌었습니다. 파일을 다시 선택하세요.'))
      read(store, current => {
        if (keys.some(key => !equal(records[key], current[key]))) return tx.abort()
        function commit() {
          if (localStorage.getItem(soundKey) !== p.rawSound) return tx.abort()
          try {
            if (writes.some(([key]) => key !== 'south-photo')) replaceRevision(tx, 'south')
            if (use.photo) replaceRevision(tx, 'south-photo')
            for (const [key, value] of writes) store.put(value, key)
          } catch { tx.abort() }
        }
        // Blob 읽기 중에도 같은 트랜잭션에서 비교와 쓰기를 마친다.
        if (!use.photo || !isPhoto(records['south-photo'])) return commit()
        let match: boolean | undefined
        samePhoto(records['south-photo'], current['south-photo']).then(ok => { match = ok }, () => { match = false })
        function waitForBlob() {
          store.getKey('south-photo').onsuccess = () => {
            if (match === undefined) waitForBlob()
            else if (match) commit()
            else tx.abort()
          }
        }
        waitForBlob()
      })
    })
  } finally { db.close() }
  if (use.sound) {
    try {
      if (localStorage.getItem(soundKey) !== p.rawSound) return false
      localStorage.setItem(soundKey, JSON.stringify(incoming.sound))
    } catch { return false }
  }
  return true
}
