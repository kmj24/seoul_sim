import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { release } from './pivot'

export const maxFile = 64 * 1024 * 1024
export const maxConfig = 64 * 1024
export type CharacterInfo = {
  filename: string
  fingerprint: string
  bytes: number
  vertices: number
  triangles: number
  joints: { name: string; depth: number }[]
  clips: { name: string; seconds: number }[]
}
export type Character = { model: T.Group; animations: T.AnimationClip[]; info: CharacterInfo }

export function checkContainer(data: ArrayBuffer) {
  if (data.byteLength > maxFile) throw Error('64MB 이하의 GLB를 선택하세요.')
  const view = new DataView(data)
  if (
    data.byteLength < 24 ||
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== data.byteLength ||
    view.getUint32(16, true) !== 0x4e4f534a
  )
    throw Error('유효한 GLB 2.0 파일이 아닙니다.')
  const length = view.getUint32(12, true)
  if (!length || length % 4 || 20 + length > data.byteLength)
    throw Error('GLB 헤더와 파일 크기가 일치하지 않습니다.')
  let doc
  try {
    doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length)))
  } catch {
    throw Error('GLB의 모델 정보를 읽을 수 없습니다.')
  }
  if (doc?.asset?.version !== '2.0' || !Array.isArray(doc.meshes) || !doc.meshes.length)
    throw Error('메시가 포함된 GLB 2.0을 선택하세요.')
  // 로컬 파일이 외부 서버에 요청을 보내지 않도록 파싱 전 URI와 로더를 모두 제한한다.
  for (const item of [...(doc.buffers ?? []), ...(doc.images ?? [])]) {
    if (item.uri != null && !(typeof item.uri === 'string' && /^data:/i.test(item.uri)))
      throw Error('외부 참조가 있습니다. 텍스처와 버퍼를 GLB 안에 포함해 주세요.')
  }
  const unsupported = [
    'KHR_draco_mesh_compression',
    'EXT_meshopt_compression',
    'KHR_meshopt_compression',
    'KHR_texture_basisu',
  ]
  if (unsupported.some((k) => doc.extensionsUsed?.includes(k) || doc.extensionsRequired?.includes(k)))
    throw Error('압축된 메시나 KTX2는 지원하지 않습니다. 압축을 끄고 PNG 또는 JPEG를 포함해 내보내세요.')
}
export function inspect(model: T.Group) {
  let vertices = 0,
    triangles = 0
  const joints: CharacterInfo['joints'] = []
  model.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      const g = obj.geometry,
        count = g.getAttribute('position')?.count ?? 0
      const instances = obj instanceof T.InstancedMesh ? obj.count : 1
      vertices += count * instances
      triangles += Math.floor((g.index?.count ?? count) / 3) * instances
    }
    if (obj instanceof T.Bone) {
      let depth = 0
      for (let p = obj.parent; p; p = p.parent) if (p instanceof T.Bone) depth++
      joints.push({ name: obj.name || '관절 ' + (joints.length + 1), depth })
    }
  })
  if (!vertices || !triangles) throw Error('기본 장면에 표시할 삼각형 메시가 없습니다.')
  return { vertices, triangles, joints }
}
// 설정을 같은 모델에 연결하기 위한 파일 내용 식별값. 이름이 달라도 같은 파일은 복원한다.
export function fingerprint(data: ArrayBuffer) {
  let hash = 2166136261
  for (const value of new Uint8Array(data)) hash = Math.imul(hash ^ value, 16777619)
  return data.byteLength + '-' + (hash >>> 0).toString(16).padStart(8, '0')
}
export async function decodeCharacter(data: ArrayBuffer, filename: string): Promise<Character> {
  checkContainer(data)
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/i.test(url)) throw Error('외부 파일을 불러올 수 없습니다.')
    return url
  })
  const gltf = await new GLTFLoader(manager).parseAsync(data, '').catch(() => {
    throw Error('GLB를 해석할 수 없습니다. 파일 손상이나 지원하지 않는 확장 기능을 확인하세요.')
  })
  const model = gltf.scene
  try {
    // 내장 카메라와 광원이 검사실의 조명을 바꾸지 않게 한다.
    for (const light of model.getObjectsByProperty('isLight', true)) light.removeFromParent()
    const info = {
      filename,
      fingerprint: fingerprint(data),
      bytes: data.byteLength,
      ...inspect(model),
      clips: gltf.animations.map((clip, i) => ({
        name: clip.name || '동작 ' + (i + 1),
        seconds: clip.duration,
      })),
    }
    // 다른 장면에서만 쓰는 자원도 함께 해제하도록 묶는다. 공유 메시를 중복 해제하지 않는다.
    extras.set(
      model,
      gltf.scenes.filter((s) => s !== model),
    )
    return { model, info, animations: gltf.animations }
  } catch (error) {
    release(...gltf.scenes)
    throw error
  }
}
const extras = new WeakMap<T.Group, T.Group[]>()
export function extraScenes(model: T.Group) {
  return extras.get(model) ?? []
}
export function discard(model: T.Group) {
  release(model, ...extraScenes(model))
}
