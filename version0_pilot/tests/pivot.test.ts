import { beforeAll, it, expect, vi } from 'vitest'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { initPhysics, radius } from '../src/experiments/03-physics/physics'
import { skin } from '../src/systems/Walker'
import { align, bindActor, defaults, height, release } from '../src/experiments/06-animation/pivot'
import {
  course,
  tick,
  compare,
  duration,
  wall,
  floorAt,
  landing,
} from '../src/experiments/06-animation/path'
import { studio } from '../src/experiments/06-animation/scene'
import glb from '../public/models/nuri.glb?url&inline'

beforeAll(initPhysics)
async function readModel() {
  const bytes = Uint8Array.from(atob(glb.split(',')[1]), (c) => c.charCodeAt(0))
  return new GLTFLoader().parseAsync(bytes.buffer, '')
}

it('누리 GLB는 애니메이션용 관절 18개를 가진 스킨 메시다', async () => {
  const { scene, animations } = await readModel()
  const actor = bindActor(scene)
  expect(actor.sourceHeight).toBeCloseTo(1.6)
  expect(actor.joints.length).toBe(18)
  expect(animations).toHaveLength(0)
  const mesh = scene.getObjectByName('Nuri') as T.SkinnedMesh
  expect(mesh.isSkinnedMesh).toBe(true)
  expect(mesh.skeleton.getBoneByName('LeftToe')?.parent?.name).toBe('LeftFoot')
  expect(mesh.skeleton.getBoneByName('RightToe')?.parent?.name).toBe('RightFoot')
  release(scene)
})
it.each([75, 100, 125])('크기 %i%%에도 계단 위 최저 정점은 지면에 남는다', async (size) => {
  const { scene } = await readModel()
  const a = bindActor(scene)
  a.root.position.set(0, 0.4 + skin, -landing)
  a.apply({ ...defaults, size })
  a.root.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(scene, true)
  expect(box.min.y).toBeCloseTo(0.4, 5)
  expect(box.max.y - box.min.y).toBeCloseTo((height * size) / 100, 5)
  expect(scene.getWorldDirection(new T.Vector3()).z).toBeCloseTo(-1)
  release(scene)
})
it('보정 전 골반 기준이면 밑창이 73.1cm 잠기고 발바닥 기준으로 복원된다', async () => {
  const { scene } = await readModel()
  const a = bindActor(scene)
  a.root.position.y = skin
  a.apply({ ...defaults, feet: false })
  a.root.updateMatrixWorld(true)
  expect(new T.Box3().setFromObject(scene, true).min.y).toBeCloseTo(-0.731)
  const o = align({ ...defaults, lift: 20, feet: false, bones: true }, a.sourceHeight)
  expect(a.apply(o).scale).toBeCloseTo(1)
  expect(o.turn).toBe(0)
  expect(align(o)).toEqual({ ...defaults, bones: true })
  expect(a.apply(align(o)).sole).toBeCloseTo(-skin)
  release(scene)
})
it('숨긴 모델도 뼈대, 계단과 높이 차를 표시하고 GPU 자원을 정리한다', async () => {
  const { scene } = await readModel()
  const stage = studio(scene)
  const mesh = scene.getObjectByName('Nuri') as T.SkinnedMesh
  const dispose = vi.spyOn(mesh.skeleton, 'dispose')
  const m = stage.pose(
    new T.Vector3(0, 0.4 + skin, -landing),
    { ...defaults, bones: true, model: false, lift: 10 },
    1.1,
    0.2,
    1,
    1.5,
  )
  expect(m.gap).toBeCloseTo(0.1)
  expect(scene.visible).toBe(false)
  expect(stage.scene.getObjectsByProperty('isInstancedMesh', true)).toHaveLength(2)
  stage.dispose()
  expect(dispose).toHaveBeenCalledOnce()
})

function walk() {
  const w = course()
  try {
    return Array.from({ length: duration }, () => tick(w))
  } finally {
    w.dispose()
  }
}
it('표시와 숨김에서 10m를 지나 계단 세 단을 오르고 벽 앞 같은 곳에 선다', async () => {
  const { scene } = await readModel()
  const a = bindActor(scene)
  const tracks = [true, false].map((model) => {
    a.apply({ ...defaults, model })
    const w = course()
    try {
      return Array.from({ length: duration }, () => {
        const point = tick(w)
        a.root.position.copy(point.point)
        a.root.updateMatrixWorld(true)
        return point
      })
    } finally {
      w.dispose()
    }
  })
  const r = compare(tracks[0], tracks[1])
  expect(r.pass).toBe(true)
  expect(r.a).toEqual(r.b)
  expect(r.a.distance).toBeCloseTo(wall - radius - skin, 3)
  expect(r.a.rise).toBeCloseTo(0.6, 3)
  expect(r.delta).toBe(0)
  for (const i of [0, 1, 2, 3, 4]) expect(tracks[0].some((t) => t.surface === i)).toBe(true)
  release(scene)
})
it('마지막 위치가 같아도 도중의 접지와 위치 차이를 찾아낸다', () => {
  const a = walk(),
    b = walk()
  b[20].grounded = !a[20].grounded
  b[30].point.x += 0.01
  const r = compare(a, b)
  expect(r.pass).toBe(false)
  expect(r.delta).toBeCloseTo(0.01)
  expect(r.different).toBe(1)
})
it('계단 검사 시작점은 둘째 단의 가운데다', () => {
  const w = course(true)
  expect(floorAt(landing)).toBeCloseTo(0.4)
  expect(w.foot.y - skin).toBeCloseTo(0.4)
  expect(w.foot.z).toBeCloseTo(-landing)
  w.dispose()
})
