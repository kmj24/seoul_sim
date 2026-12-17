import * as T from 'three'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import nuri from '../public/models/nuri.glb?url&inline'
import moa from '../public/models/moa.glb?url&inline'
import {
  checkContainer,
  decodeCharacter,
  discard,
  fingerprint,
} from '../src/experiments/06-animation/character'
import { bindActor, defaults, release } from '../src/experiments/06-animation/pivot'
import { decode, encode, storageKey } from '../src/experiments/06-animation/profile'
import { start, type Report } from '../src/experiments/06-animation/stage'
import { initPhysics } from '../src/experiments/03-physics/physics'
import { FrameLoop } from '../src/engine/FrameLoop'
import { skin } from '../src/systems/Walker'

const buffer = (url: string) => Uint8Array.from(atob(url.split(',')[1]), (s) => s.charCodeAt(0)).buffer
const penguin = () => decodeCharacter(buffer(moa), 'moa.glb')
const robot = () => decodeCharacter(buffer(nuri), 'nuri.glb')
beforeAll(initPhysics)
afterEach(() => vi.unstubAllGlobals())
it('관절형 누리와 노드형 모아를 같은 로더에서 읽는다', async () => {
  const a = await robot(),
    b = await penguin()
  expect(a.info.joints).toHaveLength(18)
  expect(a.info.joints[0]).toEqual({ name: 'Hips', depth: 0 })
  expect(a.info.joints.at(-1)?.depth).toBeGreaterThan(1)
  expect(a.info.vertices).toBe(10420)
  expect(a.info.triangles).toBe(19164)
  expect(b.info.joints).toHaveLength(0)
  expect(b.info.clips.map((c) => c.name)).toEqual(['Wave', 'LookAround'])
  expect(b.info.clips[0].seconds).toBeCloseTo(1.92)
  expect(b.info.triangles).toBe(18720)
  expect(storageKey(a.info)).not.toBe(storageKey(b.info))
  discard(a.model)
  discard(b.model)
})
it('중심이 벗어난 모델도 XZ 중앙과 밑창을 맞춘다', async () => {
  const { model } = await penguin()
  model.position.set(4, 7, -3)
  const actor = bindActor(model)
  actor.root.position.y = skin
  actor.apply(defaults)
  actor.root.updateMatrixWorld(true)
  const b = new T.Box3().setFromObject(model, true)
  const mid = b.getCenter(new T.Vector3())
  expect(b.min.y).toBeCloseTo(0, 5)
  expect(b.max.y).toBeCloseTo(1.72, 5)
  expect(mid.x).toBeCloseTo(0, 5)
  expect(mid.z).toBeCloseTo(0, 5)
  discard(model)
})
it('잘린 파일과 잘못된 GLB 버전은 파싱 전에 막는다', () => {
  expect(() => checkContainer(buffer(moa).slice(0, -1))).toThrow('GLB')
  const invalid = buffer(nuri)
  new DataView(invalid).setUint32(4, 1, true)
  expect(() => checkContainer(invalid)).toThrow('GLB')
})
function container(fields: object) {
  const raw = JSON.stringify({ asset: { version: '2.0' }, meshes: [{}], ...fields })
  const bytes = new TextEncoder().encode(raw.padEnd(Math.ceil(raw.length / 4) * 4))
  const data = new ArrayBuffer(20 + bytes.length)
  const view = new DataView(data)
  ;[0x46546c67, 2, data.byteLength, bytes.length, 0x4e4f534a].forEach((v, i) =>
    view.setUint32(i * 4, v, true),
  )
  new Uint8Array(data, 20).set(bytes)
  return data
}
it('로컬 경로 및 원격 텍스처 참조를 막고 내장 data URI를 허용한다', () => {
  for (const uri of ['../side.bin', 'https://example.org/image.png', '//example.org/x', 'blob:fake']) {
    expect(() => checkContainer(container({ buffers: [{ uri }] }))).toThrow('외부 참조')
    expect(() => checkContainer(container({ images: [{ uri }] }))).toThrow('외부 참조')
  }
  expect(() =>
    checkContainer(container({ images: [{ uri: 'data:image/png;base64,AA==' }] })),
  ).not.toThrow()
  expect(() => checkContainer(container({ extensionsUsed: ['KHR_draco_mesh_compression'] }))).toThrow(
    '압축',
  )
})
it('잘못된 기본 장면을 거부한다', async () => {
  await expect(decodeCharacter(container({ scenes: [{ nodes: [] }] }), 'empty.glb')).rejects.toThrow(
    '메시',
  )
})
it('설정 파일 왕복은 키와 방향, 높이, 피벗, 동작 이름과 인덱스를 보존한다', async () => {
  const { info, model } = await penguin()
  const current = { ...defaults, turn: 90, lift: -7, feet: false, size: 112 }
  const text = encode(info, current, { idle: 1, jump: 0 })
  const saved = decode(text, { ...info, filename: 'copy.glb' })
  expect(saved.options.size).toBeCloseTo(112)
  expect(saved.options).toMatchObject({ turn: 90, lift: -7, feet: false })
  expect(saved.mapping).toEqual({ idle: 1, jump: 0 })
  expect(info.fingerprint).toBe(fingerprint(buffer(moa)))
  discard(model)
})
it('다른 모델, 설정 범위 오류와 동작 불일치를 거부한다', async () => {
  const { info, model } = await penguin()
  const text = encode(info, defaults, { idle: 0 })
  const raw = JSON.parse(text)
  expect(() => decode('{', info)).toThrow()
  for (const bad of [
    { id: 'other' },
    { version: 0 },
    { rotationY: 361 },
    { targetHeight: -1 },
    { footOffset: 4 },
    { pivot: 'p' },
    { animations: { idle: { index: 1, name: 'Wave' } } },
  ]) {
    expect(() => decode(JSON.stringify({ ...raw, ...bad }), info)).toThrow()
  }
  discard(model)
})
it('공유 재질·텍스처와 비트맵을 한 번씩 해제한다', () => {
  const g = new T.Group()
  const image = { close: vi.fn() }
  const map = new T.Texture()
  map.image = image
  const mat = new T.MeshStandardMaterial({ map, normalMap: map })
  const shape = new T.BoxGeometry()
  g.add(new T.Mesh(shape, mat), new T.Mesh(shape, mat))
  const disposed = [shape, map, mat].map((v) => vi.spyOn(v, 'dispose'))
  release(g)
  for (const fn of [...disposed, image.close]) expect(fn).toHaveBeenCalledOnce()
})
it('재생 중 교체와 렌더 실패 시 복구, 탭 종료 때 프레임과 메시를 정리한다', async () => {
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('requestAnimationFrame', () => 7)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const canvas = Object.assign(new EventTarget(), {
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    remove: vi.fn(),
  })
  const render = vi.fn()
  const renderer = {
    domElement: canvas,
    shadowMap: { enabled: false },
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    render,
  } as unknown as T.WebGLRenderer
  const host = { append: vi.fn(), clientWidth: 420, clientHeight: 390 } as unknown as HTMLElement
  const a = await penguin(),
    b = await robot(),
    c = await penguin()
  function spy(g: T.Group) {
    const mesh = g.getObjectByProperty('isMesh', true) as T.Mesh
    return vi.spyOn(mesh.geometry, 'dispose')
  }
  const old = spy(a.model),
    alive = spy(b.model),
    failed = spy(c.model)
  let m: Report | undefined
  const lab = start(renderer, host, a, (data) => (m = data))
  try {
    lab.preview(0)
    expect(FrameLoop.count).toBe(1)
    lab.replace(b)
    expect(old).toHaveBeenCalledOnce()
    expect(FrameLoop.count).toBe(0)
    expect(m?.bones).toBe(18)
    render.mockImplementationOnce(() => {
      throw Error('draw')
    })
    expect(() => lab.replace(c)).toThrow('draw')
    expect(m?.bones).toBe(18)
    expect(failed).toHaveBeenCalledOnce()
    expect(alive).not.toHaveBeenCalled()
  } finally {
    lab.dispose()
  }
  expect(alive).toHaveBeenCalledOnce()
  expect(renderer.shadowMap.enabled).toBe(false)
})
