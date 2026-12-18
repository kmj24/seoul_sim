import * as T from 'three'
import { decodeCharacter, discard } from '../experiments/06-animation/character'
import { Animator, autoMap, standard } from '../experiments/06-animation/motion'
import { bindActor, defaults } from '../experiments/06-animation/pivot'
import type { Avatar } from '../experiments/04-city/walkStage'

// L13의 누리 모션 GLB를 보행 캡슐에 붙인다. 위치는 캡슐이 정하고 모델은 동작만 고른다.
export async function loadAvatar(signal: AbortSignal): Promise<Avatar & { clip(): string }> {
  const response = await fetch(import.meta.env.BASE_URL + 'models/nuri-motion.glb', { signal })
  if (!response.ok) throw Error('캐릭터 모델을 읽을 수 없습니다.')
  const character = await decodeCharacter(await response.arrayBuffer(), 'nuri-motion.glb')
  if (signal.aborted) {
    discard(character.model)
    throw new DOMException('Aborted', 'AbortError')
  }
  const actor = bindActor(character.model)
  actor.apply({ ...defaults, model: true })
  character.model.traverse(obj => {
    if (obj instanceof T.Mesh) obj.castShadow = true
  })
  const animator = new Animator(character, autoMap(character))
  return {
    root: actor.root,
    step(distance, grounded) {
      animator.step(distance, grounded, standard)
    },
    clip: () => animator.state,
    dispose() {
      animator.dispose()
      discard(character.model)
    },
  }
}
