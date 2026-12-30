import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { MaterialLibrary } from '../src/graphics/materials/library'
import { Paving, original, standard, full } from '../src/graphics/materials/paving'
import { generatePavers, type PaverData } from '../src/graphics/materials/paverData'

function scene(build: (signal: AbortSignal) => Promise<PaverData> = async () => generatePavers(128)) {
  const lib = new MaterialLibrary()
  const map = vi.fn(() => {
    const t = new T.Texture()
    t.anisotropy = 4
    return t
  })
  const base = lib.permanent({ create: () => new T.MeshLambertMaterial(), map })
  const paths = new T.Mesh(new T.PlaneGeometry(), base)
  const paving = new Paving(paths, lib, map, 4, build)
  paving.apply('B')
  return { lib, base, map, paths, paving }
}

describe('G05 포장', () => {
  it('시드가 고정되고 ORM과 노멀의 Y축이 아래쪽 줄눈과 일치한다', () => {
    const d = generatePavers(1024)
    expect(generatePavers(128).color.slice(0, 32)).toEqual(generatePavers(128).color.slice(0, 32))
    const at = (y: number) => 4 * (y * d.size + 32)
    expect(d.orm[at(0)]).toBeLessThan(d.orm[at(32)])
    expect(d.orm[at(32) + 2]).toBe(0)
    expect(d.normal[at(1) + 1]).toBeLessThan(128)
    expect(d.normal[at(1022) + 1]).toBeGreaterThan(128)
    expect(d.normal[at(32) + 2]).toBeGreaterThan(235)
  })
  it('기존 그림을 재사용하고 B의 필터를 바꿔도 광장과 A를 보존한다', async () => {
    const { map, paths, paving, base } = scene()
    await paving.setB(standard)
    expect(paths.material).toBeInstanceOf(T.MeshStandardMaterial)
    expect(paths.material.map).toBe(base.map)
    await paving.setB({ ...standard, filter: 1 })
    expect(paths.material.map).not.toBe(base.map)
    expect(paths.material.map?.anisotropy).toBe(1)
    expect(map).toHaveBeenCalledTimes(1)
    paving.apply('A')
    expect(paths.material).toBe(base)
    expect(base.map?.anisotropy).toBe(4)
  })
  it('ORM을 두 슬롯에 연결하고 마지막 반납 때 한 번 해제한다', async () => {
    const { lib, paving, paths } = scene()
    const ready = paving.setB(full)
    expect(lib.snapshot()).toMatchObject({ pending: 3, textureRefs: 5 })
    await ready
    const m = paths.material as T.MeshStandardMaterial
    expect(m.aoMap).toBe(m.roughnessMap)
    expect(m.roughness).toBe(1)
    expect(m.metalness).toBe(0)
    expect(m.map?.colorSpace).toBe(T.SRGBColorSpace)
    for (const texture of [m.normalMap, m.aoMap]) {
      expect(texture?.colorSpace).toBe(T.NoColorSpace)
      expect(texture?.channel).toBe(0)
      expect(texture?.anisotropy).toBe(4)
      expect(texture?.generateMipmaps).toBe(true)
      expect(texture?.minFilter).toBe(T.LinearMipmapLinearFilter)
      expect(texture?.wrapT).toBe(T.RepeatWrapping)
      expect(texture?.repeat.toArray()).toEqual([1, 1])
    }
    const drop = vi.spyOn(m.aoMap!, 'dispose')
    await paving.setB({ ...full, ao: false })
    expect(drop).not.toHaveBeenCalled()
    await paving.setB(original)
    expect(drop).toHaveBeenCalledTimes(1)
    expect(lib.snapshot()).toEqual({
      materials: 1,
      materialRefs: 1,
      textures: 1,
      textureRefs: 1,
      pending: 0,
      failed: 0,
    })
  })
  it('생성 실패 시 기본 거칠기와 평면을 유지하고 재시도한다', async () => {
    const build = vi.fn().mockRejectedValueOnce(Error('실패')).mockResolvedValue(generatePavers(128))
    const { lib, paving, paths } = scene(build)
    await paving.setB(full)
    expect(paths.material).toMatchObject({
      roughness: 0.8,
      map: null,
      normalMap: null,
      aoMap: null,
      roughnessMap: null,
    })
    expect(paths.material.color.getHex()).toBe(0xc9b8a7)
    expect(lib.snapshot().failed).toBe(3)
    await paving.setB(full)
    expect(lib.snapshot().failed).toBe(0)
    expect(build).toHaveBeenCalledTimes(2)
  })
  it('생성 도중 초기화하면 취소하고 늦은 응답이 기준 재질을 덮어쓰지 않는다', async () => {
    let finish!: (d: PaverData) => void
    const build = vi.fn(
      (_signal: AbortSignal) =>
        new Promise<PaverData>((resolve) => {
          finish = resolve
        }),
    )
    const { lib, paving, paths, base } = scene(build)
    const ready = paving.setB(full)
    await paving.setB(original)
    expect(build.mock.calls[0][0].aborted).toBe(true)
    finish(generatePavers(128))
    await ready
    expect(paths.material).toBe(base)
    expect(lib.snapshot()).toMatchObject({ pending: 0, textures: 1, textureRefs: 1 })
  })
})
