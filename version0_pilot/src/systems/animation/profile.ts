import { defaults, height, type Options } from './pivot'
import type { CharacterInfo } from './character'

export const slots = { idle: '대기', walk: '걷기', run: '달리기', jump: '점프', land: '착지' }
export type Motion = keyof typeof slots
export type Mapping = Partial<Record<Motion, number>>
export const slotKeys = Object.keys(slots) as Motion[]
export const storageKey = (info: CharacterInfo) => 'seoul-sim.pilot.L12.5.' + info.fingerprint

// 인덱스와 이름을 함께 저장해 이름이 같은 클립도 구분한다.
export function encode(info: CharacterInfo, o: Options, mapping: Mapping) {
  const animations: Record<string, unknown> = {}
  for (const key of slotKeys) {
    const index = mapping[key]
    if (index != null) animations[key] = { index, name: info.clips[index].name }
  }
  return JSON.stringify(
    {
      version: 1,
      id: info.fingerprint,
      model: info.filename,
      targetHeight: (height * o.size) / 100,
      rotationY: o.turn,
      footOffset: o.lift / 100,
      pivot: o.feet ? 'sole' : 'origin',
      animations,
    },
    null,
    2,
  )
}
export function decode(text: string, info: CharacterInfo, previous: Options = defaults) {
  let doc
  try {
    doc = JSON.parse(text)
  } catch {
    throw Error('설정 JSON 문법을 확인하세요.')
  }
  if (doc?.version !== 1 || typeof doc.model !== 'string' || typeof doc.id !== 'string')
    throw Error('L12.5에서 저장한 설정 JSON을 선택하세요.')
  if (doc.id !== info.fingerprint) throw Error('다른 모델의 설정입니다. 해당 GLB를 먼저 불러오세요.')
  const { targetHeight, rotationY, footOffset, pivot, animations } = doc
  if (
    !Number.isFinite(targetHeight) ||
    targetHeight < 0.01 ||
    targetHeight > 10000 ||
    !Number.isInteger(rotationY) ||
    rotationY < 0 ||
    rotationY > 360 ||
    !Number.isFinite(footOffset) ||
    Math.abs(footOffset) > 0.2 ||
    !['sole', 'origin'].includes(pivot) ||
    !animations ||
    typeof animations !== 'object' ||
    Array.isArray(animations)
  )
    throw Error('키·회전·높이 보정·기준점 또는 동작 설정이 잘못되었습니다.')
  const mapping: Mapping = {}
  for (const key of Object.keys(animations)) {
    const entry = animations[key]
    if (
      !slotKeys.includes(key as Motion) ||
      !Number.isInteger(entry?.index) ||
      !info.clips[entry.index] ||
      info.clips[entry.index].name !== entry.name
    )
      throw Error('모델의 동작 목록과 설정이 맞지 않습니다.')
    mapping[key as Motion] = entry.index
  }
  const options = {
    ...previous,
    size: (targetHeight * 100) / height,
    turn: rotationY,
    lift: Math.round(footOffset * 1e6) / 1e4,
    feet: pivot === 'sole',
  }
  return { options, mapping }
}
