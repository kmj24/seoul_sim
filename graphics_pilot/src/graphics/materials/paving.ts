import * as T from 'three'
import type { Variant } from '../../experiment'
import type { TextureSource } from '../assets/textures'
import type { MaterialLibrary, Surface } from './library'
import type { PaverData } from './paverData'

export type PavingOptions = {
  model: 'Lambert' | 'Standard'
  color: 'original' | 'grid' | 'stone'
  normal: 0 | 0.4 | 0.7
  roughness: 0.3 | 0.8 | 'map'
  ao: boolean
  filter: 1 | 4 | 8
}
export const original: PavingOptions = {
  model: 'Lambert',
  color: 'original',
  normal: 0,
  roughness: 0.8,
  ao: false,
  filter: 4,
}
export const standard: PavingOptions = { ...original, model: 'Standard' }
export const full: PavingOptions = {
  ...standard,
  color: 'stone',
  normal: 0.7,
  roughness: 'map',
  ao: true,
  filter: 8,
}

function generate(signal: AbortSignal) {
  return new Promise<PaverData>((resolve, reject) => {
    const worker = new Worker(new URL('./paver.worker.ts', import.meta.url), { type: 'module' })
    function finish(data?: PaverData) {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
      if (data) resolve(data)
      else reject(Error('보도블록 생성 실패'))
    }
    const cancel = () => finish()
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = (event: MessageEvent<PaverData>) => finish(event.data)
    worker.onerror = worker.onmessageerror = cancel
  })
}
function tiled(t: T.Texture, filter: number, color: boolean) {
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = filter
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace
  t.needsUpdate = true
  return t
}
function grid() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * 256,
      y = (3 - Math.floor(i / 4)) * 256
    c.fillStyle = (x + y) % 512 === 0 ? '#195064' : '#d3eee0'
    c.fillRect(x, y, 256, 256)
    c.fillStyle = (x + y) % 512 === 0 ? '#fafff7' : '#093948'
    c.font = 'bold 78px sans-serif'
    c.fillText(String(i + 1).padStart(2, '0'), 72 + x, 147 + y)
    c.font = 'bold 32px sans-serif'
    c.fillText('V ↑', 18 + x, 46 + y)
    c.fillText('U →', 151 + x, 228 + y)
  }
  return new T.CanvasTexture(canvas)
}

// 생성한 바이트는 같은 실험 안에서 재사용한다. 필터를 바꿔도 A와 광장의 텍스처는 그대로 둔다.
export class Paving {
  private readonly base: Surface
  private candidate?: ReturnType<MaterialLibrary['acquire']>
  private job?: Promise<PaverData>
  private abort = new AbortController()
  private options = original
  private active: Variant = 'A'
  private sources?: ReturnType<Paving['makeSources']>
  constructor(
    private paths: T.Mesh<T.BufferGeometry, Surface>,
    private lib: MaterialLibrary,
    private source: TextureSource,
    private maxFilter: number,
    private build = generate,
  ) {
    this.base = paths.material
  }
  private makeSources(filter: number) {
    const data = (key: 'color' | 'normal' | 'orm') => async () => {
      const images = await (this.job ??= this.build(this.abort.signal))
      return tiled(new T.DataTexture(images[key], images.size, images.size), filter, key === 'color')
    }
    return {
      original: filter === 4 ? this.source : () => tiled(this.base.map!.clone(), filter, true),
      grid: () => tiled(grid(), filter, true),
      stone: data('color'),
      normal: data('normal'),
      orm: data('orm'),
    }
  }
  setB(options: PavingOptions) {
    const o = options.model === 'Lambert' ? { ...original, color: options.color, filter: options.filter } : options
    const previous = this.candidate
    const filter = Math.min(this.maxFilter, o.filter)
    if (!this.sources || this.options.filter !== o.filter || this.lib.snapshot().failed) {
      this.sources = this.makeSources(filter)
      if (this.lib.snapshot().failed) this.job = undefined
    }
    const maps = this.sources
    this.options = o
    const reset = o.model === 'Lambert' && o.color === 'original' && o.filter === 4
    this.candidate = reset
      ? undefined
      : this.lib.acquire({
          create: () =>
            o.model === 'Standard'
              ? new T.MeshStandardMaterial({
                  side: T.DoubleSide,
                  metalness: 0,
                  roughness: o.roughness === 'map' ? 0.8 : o.roughness,
                  normalScale: new T.Vector2(o.normal, o.normal),
                })
              : new T.MeshLambertMaterial({ side: T.DoubleSide }),
          map: maps[o.color],
          normalMap: o.normal ? maps.normal : undefined,
          roughnessMap: o.roughness === 'map' ? maps.orm : undefined,
          aoMap: o.ao ? maps.orm : undefined,
        })
    this.apply(this.active)
    previous?.release()
    if (reset) {
      this.abort.abort()
      this.abort = new AbortController()
      this.job = undefined
      this.sources = undefined
    }
    const next = this.candidate
    if (!next) return Promise.resolve()
    // 생성 중에는 흰색 깜빡임을 피하고, 실패한 맵의 상수 대체값을 유지한다.
    const m = next.material
    if (!m.map) m.color.setHex(0xc9b8a7)
    return next.ready.then(() => {
      if (next !== this.candidate) return
      if (m.map) m.color.setHex(0xffffff)
      if (m instanceof T.MeshStandardMaterial && m.roughnessMap) m.roughness = 1
    })
  }
  apply(v: Variant) {
    this.active = v
    this.paths.material = v === 'B' && this.candidate ? this.candidate.material : this.base
  }
  snapshot() {
    const o = this.active === 'B' ? this.options : original
    return { ...o, effectiveFilter: Math.min(o.filter, this.maxFilter) }
  }
  dispose() {
    this.setB(original)
  }
}
