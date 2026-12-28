import { safe } from '../world/site'
import type { Solid } from '../systems/Walker'
import { isPhoto, type Photo } from './album'
import { findQuest } from './quest'
import { restoreJournal, type Checkpoint } from './save'
import type { SoundSettings } from './sound'

export const fileLimit = 8 * 1024 * 1024
export const photoLimit = 5 * 1024 * 1024
export type Transfer = {
  format: 'seoul-sim.lake'
  version: 1
  south?: Checkpoint & {
    version: 1
    quest?: { id: string; phase: string; route?: string; next?: number }
  }
  stamps?: string[]
  photo?: Omit<Photo, 'blob'> & { jpeg: string }
  sound?: SoundSettings
}

function readPhoto(p: Transfer['photo']): Photo | undefined {
  if (!p || typeof p.jpeg !== 'string' || p.jpeg.length > 4 * Math.ceil(photoLimit / 3)) return
  let data: string
  try {
    data = atob(p.jpeg)
  } catch {
    return
  }
  if (data.length > photoLimit || btoa(data) !== p.jpeg ||
      !data.startsWith('\xff\xd8\xff') || !data.endsWith('\xff\xd9')) return
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i)
  const { width, height, takenAt } = p
  const photo = { width, height, takenAt, blob: new Blob([bytes], { type: 'image/jpeg' }) }
  return isPhoto(photo) ? photo : undefined
}

// 읽기 전용 후보. 적용 전에 해당 구역 장애물과 실제 JPEG 디코딩 결과를 확인한다.
export async function inspectTransfer(file: Blob, solids: readonly Solid[]) {
  if (file.size > fileLimit) throw Error('파일 용량 초과')
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())) as Transfer
  if (data?.format !== 'seoul-sim.lake' || data.version !== 1) throw Error('지원하지 않는 저장 형식')
  const issues = new Set<string>()
  const stamps = new Set<string>()
  if (Array.isArray(data.stamps)) {
    for (const id of data.stamps) {
      if (!findQuest(id)) issues.add('stamp')
      else if (stamps.has(id)) issues.add('duplicate')
      else stamps.add(id)
    }
  } else if (data.stamps !== undefined) issues.add('stamps')

  const record = data.south
  let point: Checkpoint | undefined
  if (record?.version === 1 && Number.isFinite(record.yaw) && safe(record, solids)) {
    const { x, z, yaw } = record
    point = { x, z, yaw }
  } else if (record !== undefined) issues.add('point')
  const journal = restoreJournal(record, [...stamps])
  const quest = record?.quest
  if (quest !== undefined && !journal.active) {
    if (record?.version !== 1 || quest?.phase !== 'complete' || !findQuest(quest.id)) issues.add('quest')
    else if (stamps.has(quest.id)) issues.add('duplicate')
  }

  const s = data.sound
  let sound: SoundSettings | undefined
  if (s && Number.isFinite(s.volume) && s.volume >= 0 && s.volume <= 1 && typeof s.muted === 'boolean')
    sound = { volume: s.volume, muted: s.muted }
  else if (s !== undefined) issues.add('sound')
  const photoCandidate = readPhoto(data.photo)
  if (!photoCandidate && data.photo !== undefined) issues.add('photo')
  return { point, journal, sound, photoCandidate, issues: [...issues] }
}
