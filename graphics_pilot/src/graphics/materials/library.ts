import * as T from 'three'
import { TextureManager, type TextureSource } from '../assets/textures'

export type Surface = T.MeshBasicMaterial | T.MeshLambertMaterial | T.MeshStandardMaterial
export type MaterialSpec = {
  readonly create: () => Surface
  readonly map?: TextureSource
}

type Entry = {
  material: Surface
  refs: number
  binding?: ReturnType<TextureManager['bind']>
}

// 정의 객체를 공유하면 재질을 공유한다. 색이나 맵이 다르면 별도 정의를 사용한다.
export class MaterialLibrary {
  private textures = new TextureManager()
  private entries = new Map<MaterialSpec, Entry>()
  private owned = new WeakSet<T.Material>()
  private closed = false

  acquire(spec: MaterialSpec) {
    if (this.closed) throw Error('이미 종료한 장면입니다.')
    let entry = this.entries.get(spec)
    if (!entry) {
      const material = spec.create()
      this.owned.add(material)
      entry = { material, refs: 0, binding: spec.map && this.textures.bind(spec.map, material) }
      this.entries.set(spec, entry)
    }
    entry.refs++
    let released = false
    return {
      material: entry.material,
      ready: entry.binding?.ready ?? Promise.resolve(),
      release: () => {
        if (released || this.closed) return
        released = true
        if (--entry.refs === 0) this.drop(spec, entry)
      },
    }
  }

  // 장면과 수명이 같은 고정 지형은 dispose 때 한꺼번에 반환한다.
  permanent(spec: MaterialSpec) {
    return this.acquire(spec).material
  }

  owns(material: T.Material) {
    return this.owned.has(material)
  }

  snapshot() {
    let materialRefs = 0
    for (const entry of this.entries.values()) materialRefs += entry.refs
    return { materials: this.entries.size, materialRefs, ...this.textures.snapshot() }
  }

  private drop(spec: MaterialSpec, entry: Entry) {
    this.entries.delete(spec)
    entry.material.dispose()
    entry.binding?.release()
  }

  dispose() {
    this.closed = true
    for (const [spec, entry] of this.entries) this.drop(spec, entry)
  }
}

export const vertexColors: MaterialSpec = {
  create: () => new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
}
