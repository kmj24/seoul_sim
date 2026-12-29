import * as T from 'three'
import { decodeCharacter, discard } from '../systems/animation/character'
import { Animator, autoMap, standard } from '../systems/animation/motion'
import { bindActor, defaults } from '../systems/animation/pivot'
import type { Avatar } from '../systems/animation/avatar'

// 카메라가 너무 가까우면 누리가 화면을 가린다. 높이 올려다볼 때는 카메라가 바닥에 막혀 가까워지므로 더 일찍 숨긴다.
export const showAvatar = (distance: number, pitch: number) => distance > (pitch < -25 ? 2.1 : 0.8)

// 모델은 gzip으로 압축해 배포한다. 서버가 Content-Encoding으로 보내면 브라우저가 이미 풀어 둔 GLB가 온다.
export async function unpack(data: ArrayBuffer) {
  const [a, b] = new Uint8Array(data)
  if (a !== 0x1f || b !== 0x8b) return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// 누리 모션 GLB를 보행 캡슐에 붙인다. 위치는 캡슐이 정하고 모델은 동작만 고른다.
export async function loadAvatar(signal: AbortSignal): Promise<Avatar> {
  const response = await fetch(import.meta.env.BASE_URL + 'models/nuri-motion.glb.gz', { signal })
  if (!response.ok) throw Error('캐릭터 모델을 읽을 수 없습니다.')
  const character = await decodeCharacter(await unpack(await response.arrayBuffer()), 'nuri-motion.glb')
  if (signal.aborted) {
    discard(character.model)
    throw new DOMException('Aborted', 'AbortError')
  }
  const actor = bindActor(character.model)
  actor.apply({ ...defaults, model: true })
  character.model.traverse((obj) => {
    if (obj instanceof T.Mesh) obj.castShadow = true
  })
  const animator = new Animator(character, autoMap(character))
  return {
    root: actor.root,
    reset: () => animator.reset(),
    step(distance, grounded) {
      return animator.step(distance, grounded, standard)
    },
    clip: () => animator.state,
    dispose() {
      animator.dispose()
      discard(character.model)
    },
  }
}
