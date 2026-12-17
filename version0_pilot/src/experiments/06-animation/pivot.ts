import * as T from 'three'
import { center } from '../03-physics/physics'
import { skin } from '../../systems/Walker'

export const height = center * 2
export const defaults = {
  size: 100,
  turn: 180,
  lift: 0,
  model: true,
  capsule: true,
  bones: false,
  feet: true,
}
export type Options = typeof defaults
export function align(options: Options, originalHeight?: number): Options {
  const { model, capsule, bones } = options
  const aligned = { ...defaults, model, capsule, bones }
  return originalHeight ? { ...aligned, size: (100 * originalHeight) / height, turn: 0 } : aligned
}

// GLB의 로컬 원점(골반)은 보존한다. 물리 발점 → 시각 발점 → 골반 → 원본 순서다.
export function bindActor(model: T.Group) {
  const bounds = new T.Box3().setFromObject(model, true)
  const sourceHeight = bounds.max.y - bounds.min.y
  const joints: T.Bone[] = []
  model.traverse((obj) => {
    if (obj instanceof T.Bone) joints.push(obj)
  })
  if (![...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite) || sourceHeight <= 0)
    throw Error('모델 높이를 계산할 수 없습니다. 축과 메시를 확인하세요.')
  const mid = bounds.getCenter(new T.Vector3())
  const root = new T.Group(),
    pivot = new T.Group(),
    offset = new T.Group()
  root.add(pivot)
  pivot.add(offset)
  offset.add(model)
  const sole = bounds.min.y
  function apply(o: Options) {
    const scale = ((height / sourceHeight) * o.size) / 100
    offset.position.set(-mid.x, o.feet ? -sole : 0, -mid.z)
    pivot.scale.setScalar(scale)
    pivot.rotation.y = T.MathUtils.degToRad(o.turn)
    pivot.position.y = -skin + o.lift / 100
    model.visible = o.model
    return {
      scale,
      sourceHeight,
      modelHeight: sourceHeight * scale,
      sole: (offset.position.y + sole) * scale + pivot.position.y,
    }
  }
  return { root, pivot, model, joints, apply, sourceHeight }
}
export type Actor = ReturnType<typeof bindActor>

// 여러 메시나 장면이 같은 재질, 텍스처나 골격을 참조할 수 있다.
export function release(...roots: T.Object3D[]) {
  const resources = new Set<{ dispose: () => void }>()
  const images = new Set<ImageBitmap>()
  for (const root of roots)
    root.traverse((obj) => {
      if (obj instanceof T.SkinnedMesh) resources.add(obj.skeleton)
      if (obj instanceof T.InstancedMesh) resources.add(obj)
      if (obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.Points) {
        resources.add(obj.geometry)
        for (const mat of (Array.isArray(obj.material)
          ? obj.material
          : [obj.material]) as T.Material[]) {
          resources.add(mat)
          for (const value of Object.values(mat)) {
            if (value instanceof T.Texture) {
              resources.add(value)
              if (typeof value.image?.close === 'function') images.add(value.image)
            }
          }
        }
      }
    })
  for (const resource of resources) resource.dispose()
  for (const image of images) image.close()
}
