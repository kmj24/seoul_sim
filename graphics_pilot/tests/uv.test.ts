import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { Batch } from '../src/world/batch'
import { drape } from '../src/world/drape'
import { gradeStart, gradeEnd, ground, slope } from '../src/world/terrain'
import { dress } from '../src/world/dressing'
import { MaterialLibrary } from '../src/graphics/materials/library'
import { BenchDisplay, checker } from '../src/graphics/materials/benches'

function finish(batch: Batch) {
  const material = new T.MeshLambertMaterial()
  const mesh = batch.finish(new T.Scene(), false, material)
  material.dispose()
  return mesh.geometry
}

describe('G04 배치', () => {
  it('원본 인덱스의 UV와 색을 같은 정점에 복사하고 비균일 변환의 법선을 보존한다', () => {
    const source = new T.PlaneGeometry(1, 1).rotateX(0.42)
    const colors = new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1], 3)
    source.setAttribute('color', colors)
    const batch = new Batch()
    const yaw = 0.67
    batch.add(source, 0xffffff, 0, 0, 0, 1, 2, 3, yaw)
    const geo = finish(batch)
    const normal = new T.Matrix3().getNormalMatrix(
      new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(1, 2, 3)),
    )
    for (let i = 0; i < source.index!.count; i++) {
      const j = source.index!.getX(i)
      for (const name of ['uv', 'color']) {
        const src = source.getAttribute(name)
        for (let k = 0; k < src.itemSize; k++)
          expect(geo.getAttribute(name).getComponent(i, k)).toEqual(src.getComponent(j, k))
      }
      const n = new T.Vector3().fromBufferAttribute(source.getAttribute('normal'), j).applyNormalMatrix(normal)
      expect(n.distanceTo(new T.Vector3().fromBufferAttribute(geo.getAttribute('normal'), i))).toBeLessThan(1e-6)
    }
    source.dispose()
    geo.dispose()
  })
  it.each([0, Math.PI / 2, 0.084])('회전 %f에서 상자 여섯 면의 미터 단위 UV가 실제 변 길이를 따른다', (yaw) => {
    const batch = new Batch('flat', 'meters')
    batch.box(0xabcdef, 5, 0.3, -20, 2.6, 0.09, 0.13, yaw)
    const geo = finish(batch),
      p = geo.getAttribute('position'),
      uv = geo.getAttribute('uv')
    for (let i = 0; i < 36; i++) {
      const j = i % 3 === 2 ? i - 2 : i + 1
      const length = new T.Vector3()
        .fromBufferAttribute(p, i)
        .distanceTo(new T.Vector3().fromBufferAttribute(p, j))
      expect(Math.hypot(uv.getX(i) - uv.getX(j), uv.getY(i) - uv.getY(j))).toBeCloseTo(length, 5)
    }
    geo.dispose()
  })
  it('기본 모드는 기하를 유지하고 한 구역의 벤치 세 개는 철재와 목재 두 그룹만 쓴다', () => {
    const scene = new T.Scene(),
      lib = new MaterialLibrary(),
      display = new BenchDisplay(lib)
    const attach = (zone: '2,8' | '3,8') => dress(scene, zone, 'flat', lib, () => () => {}, display)
    const remove = attach('2,8')
    const mesh = scene.children[0] as T.Mesh
    const g = mesh.geometry
    const original = mesh.material
    expect(g.groups.map((x) => x.start)).toEqual([0, 3 * 4 * 36, 3 * 11 * 36])
    expect(g.groups.reduce((n, r) => n + r.count, 0)).toBe(g.getAttribute('position').count)
    display.set('split')
    expect(lib.snapshot()).toMatchObject({ materials: 3, textures: 0 })
    display.set('checker')
    const [iron, wood, other] = mesh.material as T.MeshLambertMaterial[]
    expect(other).toBe(original)
    expect(iron.map).toBe(wood.map)
    expect(iron.map!.repeat.x).toBe(2.5)
    const drop = vi.spyOn(iron.map!, 'dispose')
    const removeSecond = attach('3,8')
    expect(lib.snapshot()).toMatchObject({ materials: 3, materialRefs: 6, textures: 1, textureRefs: 2 })
    removeSecond()
    expect(drop).not.toHaveBeenCalled()
    display.set('original')
    expect(mesh.geometry).toBe(g)
    expect(mesh.material).toBe(original)
    expect(drop).toHaveBeenCalledTimes(1)
    remove()
    display.set('checker')
    expect(lib.snapshot()).toMatchObject({ materials: 0, textures: 0 })
  })
  it('검사 무늬는 가로세로 방향으로 반복하고 축소 필터에 밉맵을 사용한다', () => {
    const t = checker(1)
    expect(t.wrapS).toBe(T.RepeatWrapping)
    expect(t.wrapT).toBe(T.RepeatWrapping)
    expect(t.generateMipmaps).toBe(true)
    expect(t.colorSpace).toBe(T.SRGBColorSpace)
    t.dispose()
  })
})

describe('평지와 6% 경사 경계', () => {
  it('두 경계를 가로지르는 삼각형에서 UV와 RGB를 함께 보간하고 면 방향을 유지한다', () => {
    const src = new T.PlaneGeometry(4, 30).rotateX(-Math.PI / 2)
    src.setAttribute('color', new T.Float32BufferAttribute([0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1], 3))
    expect(drape(src, 'flat')).toBe(src)
    const geo = drape(src, 'grade')
    const { position: p, normal, uv, color } = geo.attributes
    expect([normal.count, uv.count, color.count]).toEqual([p.count, p.count, p.count])
    for (const seam of [gradeStart, gradeEnd]) {
      let cuts = 0
      for (let i = 0; i < p.count; i += 3) {
        const z = [p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)]
        expect(Math.min(...z) < seam && Math.max(...z) > seam).toBe(false)
        if (z.includes(seam)) cuts++
      }
      expect(cuts).toBeGreaterThan(1)
    }
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i),
        u = p.getX(i) / 4 + 0.5,
        v = 0.5 - z / 30
      expect(p.getY(i)).toBeCloseTo(ground('grade', z), 5)
      expect(uv.getX(i)).toBeCloseTo(u)
      expect(uv.getY(i)).toBeCloseTo(v)
      expect(color.getX(i)).toBeCloseTo(u)
      expect(color.getY(i)).toBeCloseTo(v)
      expect(color.getZ(i)).toBe(1)
      expect(normal.getY(i)).toBeGreaterThan(0.99)
      if (z === 15 || z === -15) expect(normal.getZ(i)).toBeCloseTo(0)
      else if (normal.getZ(i) < -0.01) expect(normal.getZ(i) / normal.getY(i)).toBeCloseTo(-slope)
    }
    geo.dispose()
  })
})
