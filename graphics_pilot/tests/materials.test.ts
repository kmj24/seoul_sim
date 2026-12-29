import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { MaterialLibrary } from '../src/graphics/materials/library'
import { dress } from '../src/world/dressing'
import { ZoneManager } from '../src/world/zones'

const create = () => new T.MeshLambertMaterial({ color: 0x567891 })
function delayed() {
  let resolve!: (texture: T.Texture) => void
  const promise = new Promise<T.Texture>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const empty = { materials: 0, materialRefs: 0, textures: 0, textureRefs: 0, pending: 0, failed: 0 }
describe('G03 재질과 텍스처 수명', () => {
  it('두 구역의 같은 재질과 다른 색의 광장이 포장 한 장을 공유한다', () => {
    const lib = new MaterialLibrary()
    const texture = new T.Texture()
    const dispose = vi.spyOn(texture, 'dispose')
    const map = vi.fn(() => texture)
    const road = { create, map }
    const first = lib.acquire(road),
      second = lib.acquire(road)
    const plaza = lib.acquire({ create: () => new T.MeshLambertMaterial({ color: 0xffffff }), map })
    const drop = vi.spyOn(first.material, 'dispose')
    expect(first.material).toBe(second.material)
    expect(plaza.material).not.toBe(first.material)
    expect(plaza.material.map).toBe(texture)
    expect(map).toHaveBeenCalledTimes(1)
    expect(lib.snapshot()).toEqual({ ...empty, materials: 2, materialRefs: 3, textures: 1, textureRefs: 2 })
    first.release()
    first.release()
    expect(drop).not.toHaveBeenCalled()
    expect(second.material.map).toBe(texture)
    second.release()
    expect(drop).toHaveBeenCalledTimes(1)
    expect(dispose).not.toHaveBeenCalled()
    expect(plaza.material.map).toBe(texture)
    plaza.release()
    lib.dispose()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(lib.snapshot()).toEqual(empty)
  })

  it('이미 떠난 재질은 로딩 완료 후에도 다시 연결되지 않는다', async () => {
    const lib = new MaterialLibrary()
    const request = delayed()
    const map = vi.fn(() => request.promise)
    const a = lib.acquire({ create, map }),
      b = lib.acquire({ create, map })
    expect(lib.snapshot().pending).toBe(1)
    expect(map).toHaveBeenCalledTimes(1)
    expect(a.material.map).toBeNull()
    a.release()
    const texture = new T.Texture()
    const version = b.material.version
    request.resolve(texture)
    await b.ready
    expect(a.material.map).toBeNull()
    expect(b.material.map).toBe(texture)
    expect(b.material.version).toBeGreaterThan(version)
    b.release()
    expect(lib.snapshot()).toEqual(empty)
  })

  it('같은 키로 재진입한 뒤 도착한 이전 응답만 폐기한다', async () => {
    const lib = new MaterialLibrary()
    const request = delayed(),
      old = new T.Texture(),
      current = new T.Texture()
    const oldDrop = vi.spyOn(old, 'dispose'),
      newDrop = vi.spyOn(current, 'dispose')
    const spec = {
      create,
      map: vi.fn<() => Promise<T.Texture>>().mockReturnValueOnce(request.promise).mockResolvedValue(current),
    }
    const a = lib.acquire(spec)
    a.release()
    const b = lib.acquire(spec)
    await b.ready
    request.resolve(old)
    await a.ready
    expect(oldDrop).toHaveBeenCalledTimes(1)
    expect(newDrop).not.toHaveBeenCalled()
    expect(b.material.map).toBe(current)
    b.release()
    expect(newDrop).toHaveBeenCalledTimes(1)
  })

  it.each(['동기', '비동기'])('%s 로딩 실패 시 기본색 유지, 마지막 반납 후 재시도', async (kind) => {
    const lib = new MaterialLibrary()
    const texture = new T.Texture()
    const map = vi
      .fn<() => T.Texture | Promise<T.Texture>>()
      .mockImplementationOnce(() => {
        if (kind === '동기') throw Error('캔버스 오류')
        return Promise.reject(Error('파일 오류'))
      })
      .mockReturnValue(texture)
    const spec = { create, map }
    const a = lib.acquire(spec)
    await a.ready
    expect(a.material.map).toBeNull()
    expect(a.material.color.getHex()).toBe(0x567891)
    expect(lib.snapshot()).toMatchObject({ failed: 1, pending: 0, textures: 0 })
    a.release()
    const b = lib.acquire(spec)
    expect(b.material.map).toBe(texture)
    expect(lib.snapshot().failed).toBe(0)
    b.release()
  })

  it('종료 직후의 늦은 응답, 중복 종료와 뒤늦은 반납을 처리한다', async () => {
    const lib = new MaterialLibrary()
    const request = delayed()
    const texture = new T.Texture()
    const spec = { create, map: () => request.promise }
    const material = lib.permanent(spec)
    const lease = lib.acquire(spec)
    const drop = vi.spyOn(material, 'dispose'),
      discard = vi.spyOn(texture, 'dispose')
    lib.dispose()
    lib.dispose()
    lease.release()
    request.resolve(texture)
    await lease.ready
    expect(drop).toHaveBeenCalledTimes(1)
    expect(discard).toHaveBeenCalledTimes(1)
    expect(lib.snapshot()).toEqual(empty)
    expect(() => lib.acquire(spec)).toThrow()
  })
})
describe('구역 이동 중 텍스처 실패', () => {
  it('공유 이미지 실패가 다음 구역 진입과 이전 구역 정리를 막지 않는다', async () => {
    const lib = new MaterialLibrary()
    const spec = { create, map: () => Promise.reject(Error('파일 오류')) }
    const zones = new ZoneManager<undefined, ReturnType<MaterialLibrary['acquire']>>({
      fetch: async () => undefined,
      build: () => lib.acquire(spec),
      release: (_id, _level, lease) => lease.release(),
    })
    zones.update(
      new Map([
        ['2,8', 'near'],
        ['3,8', 'near'],
      ]),
    )
    await vi.waitFor(() => expect(lib.snapshot().failed).toBe(1))
    expect(lib.snapshot().materialRefs).toBe(2)
    zones.update(
      new Map([
        ['3,8', 'near'],
        ['4,8', 'near'],
      ]),
    )
    await vi.waitFor(() => expect(zones.settled()).toBe(true))
    expect(zones.counters).toMatchObject({ loaded: 3, released: 1, failed: 0 })
    expect(lib.snapshot()).toMatchObject({ materialRefs: 2, failed: 1 })
    zones.dispose()
    expect(lib.snapshot()).toEqual(empty)
  })
})
describe('동호 남측 실제 구역', () => {
  it('나무와 시설물의 재질은 공유하고 기하와 구독은 구역별로 해제한다', () => {
    const lib = new MaterialLibrary(),
      scene = new T.Scene()
    const unsubscribe = vi.fn()
    const remove = dress(scene, '2,8', 'flat', lib, () => unsubscribe)
    const first = scene.children[0] as T.Mesh<T.BufferGeometry, T.Material>
    const release = vi.spyOn(first.material, 'dispose')
    const geo = vi.spyOn(first.geometry, 'dispose')
    const removeNext = dress(scene, '3,8', 'flat', lib, () => () => {})
    expect(lib.snapshot()).toMatchObject({ materials: 1, materialRefs: 2 })
    remove()
    remove()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(geo).toHaveBeenCalledTimes(1)
    expect(release).not.toHaveBeenCalled()
    expect((scene.children[0] as T.Mesh).material).toBe(first.material)
    removeNext()
    expect(release).toHaveBeenCalledTimes(1)
    expect(lib.snapshot()).toEqual(empty)
    expect(scene.children).toHaveLength(0)
  })
  it('구역 초기화가 중간에 실패해도 메시와 재질이 남지 않는다', () => {
    const lib = new MaterialLibrary(),
      scene = new T.Scene()
    expect(() =>
      dress(scene, '2,8', 'flat', lib, () => {
        throw Error('구독 실패')
      }),
    ).toThrow('구독 실패')
    expect(scene.children).toHaveLength(0)
    expect(lib.snapshot()).toEqual(empty)
  })
})
