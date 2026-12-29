import { Texture } from 'three'

// 같은 함수가 같은 텍스처다. 호출할 때마다 새 객체를 만들어 소유권을 넘긴다.
export type TextureSource = () => Texture | Promise<Texture>
type Surface = { map: Texture | null; needsUpdate: boolean }
type Entry = {
  users: Set<Surface>
  texture?: Texture
  failed: boolean
  ready: Promise<void>
}

// 한 재질이 한 번 연결된다. 여러 구역이 같은 재질을 쓰면 여기서는 사용자 한 명이다.
export class TextureManager {
  private entries = new Map<TextureSource, Entry>()

  bind(source: TextureSource, surface: Surface) {
    let entry = this.entries.get(source)
    if (!entry) {
      entry = { users: new Set(), failed: false, ready: Promise.resolve() }
      this.entries.set(source, entry)
      entry.ready = this.load(source, entry)
    }
    entry.users.add(surface)
    if (entry.texture) surface.map = entry.texture
    return {
      ready: entry.ready,
      release: () => {
        if (!entry.users.delete(surface)) return
        surface.map = null
        if (entry.users.size) return
        this.entries.delete(source)
        entry.texture?.dispose()
      },
    }
  }

  private async load(source: TextureSource, entry: Entry) {
    let texture: Texture
    try {
      const result = source()
      // 캔버스는 첫 프레임부터 표시하고 파일 로딩 중에는 기본색을 유지한다.
      texture = result instanceof Texture ? result : await result
    } catch {
      entry.failed = true
      return
    }
    // 같은 구역이 재진입해도 이전 요청은 새 항목의 소유자가 될 수 없다.
    if (this.entries.get(source) !== entry) {
      texture.dispose()
      return
    }
    entry.texture = texture
    for (const user of entry.users) {
      user.map = texture
      user.needsUpdate = true
    }
  }

  snapshot() {
    let textureRefs = 0,
      pending = 0,
      failed = 0
    for (const e of this.entries.values()) {
      textureRefs += e.users.size
      if (e.failed) failed++
      else if (!e.texture) pending++
    }
    return { textures: this.entries.size - pending - failed, textureRefs, pending, failed }
  }
}
