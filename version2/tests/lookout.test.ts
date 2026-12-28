import { showAvatar } from '../src/game/avatar'
import { expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { Lookout, overlook, spots, towerYaw } from '../src/game/lookout'
import { frameTower } from '../src/game/lookoutView'
import { blocks, safe, shore, spawn, tower } from '../src/world/site'
import { towerHeight } from '../src/world/tower'
import { loadSouth } from './south'
import { course } from '../src/game/course'

const facing = towerYaw(overlook)
const east = (offset: number) => ({ x: overlook.x + offset, z: overlook.z })
it('코스에서 접근할 수 있고 호안까지 타워 방향으로 통로가 열려 있다', async () => {
  const site = await loadSouth()
  const solids = blocks(site)
  expect(course.some(({ point: [x, z] }) => Math.hypot(x - overlook.x, z - overlook.z) < 0.1)).toBe(true)
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36
    expect(
      safe(
        { x: overlook.x + Math.sin(a) * overlook.enter, z: overlook.z + Math.cos(a) * overlook.enter },
        solids,
      ),
    ).toBe(true)
  }
  for (let z = overlook.z; z > shore(overlook.x) + 1; z -= 0.1) {
    const x = overlook.x + ((tower[0] - overlook.x) * (z - overlook.z)) / (tower[1] - overlook.z)
    expect(safe({ x, z }, solids)).toBe(true)
  }
})
it('진입과 이탈 거리가 달라 경계에서 안내가 반복되지 않는다', () => {
  const v = new Lookout()
  const at = (r: number) => v.update(east(r), facing, 5, true)
  expect(at(2.4)).toBe('away')
  expect(at(2.1)).toBe('ready')
  expect(at(2.4)).toBe('ready')
  expect(at(3)).toBe('away')
  expect(at(2.4)).toBe('away')
})
it('시선 회전 방향, 각도 경계와 수직 기울기를 구분한다', () => {
  const v = new Lookout()
  const at = (angle: number, pitch = 5) => v.update(overlook, angle + facing, pitch, true)
  expect(at(-85)).toBe('left')
  expect(at(330)).toBe('left')
  expect(at(15)).toBe('right')
  expect(at(11)).toBe('ready')
  expect(at(15)).toBe('ready')
  expect(at(17)).toBe('right')
  expect(at(720, 40)).toBe('up')
  expect(at(-720)).toBe('ready')
})
it('정지·공중·먼 곳·잘못된 시선에서 입력을 거부하고 재진입 전에는 한 번만 처리한다', () => {
  const v = new Lookout()
  expect(v.observe(false, overlook, facing, 0, true)).toBe(false)
  expect(v.observe(true, spawn, facing, 0, true)).toBe(false)
  expect(v.update(overlook, facing, 0, false)).toBe('air')
  expect(v.observe(true, overlook, facing, 0, false)).toBe(false)
  expect(v.observe(true, overlook, 90, 5, true)).toBe(false)
  expect(v.visited).toBe(false)
  expect(v.observe(true, overlook, facing, 5, true)).toBe(true)
  expect(v.observe(true, overlook, facing, 5, true)).toBe(false)
  expect(v.update(east(2.5), facing, 5, true)).toBe('visited')
  expect(v.update(spawn, facing, 5, true)).toBe('away')
  expect(v.visited).toBe(true)
  expect(v.observe(true, overlook, facing, 5, true)).toBe(true)
})
it.each([16 / 9, 9 / 16])('감상 카메라 종횡비 %s에서 타워가 화면에 들어온다', (aspect) => {
  const camera = new PerspectiveCamera(40, 1, 0.06, 1700)
  frameTower(camera, aspect)
  camera.updateMatrixWorld()
  for (const y of [0, towerHeight]) {
    const p = new Vector3(tower[0], y, tower[1]).project(camera)
    expect(Math.abs(p.x)).toBeLessThan(0.01)
    expect(Math.abs(p.y)).toBeLessThan(0.88)
    expect(Math.abs(p.z)).toBeLessThan(1)
  }
})

it('높이 올려다봐 카메라가 가까워지면 누리를 숨기고 평소에는 벽에 붙었을 때만 숨긴다', () => {
  expect(showAvatar(5.65, spots.lake.aim)).toBe(true)
  expect(showAvatar(1.5, 5)).toBe(true)
  expect(showAvatar(0.7, 5)).toBe(false)
  // 카메라는 바닥 위 0.22m까지만 내려간다. 동문 앞의 시선 맞추기에서는 누리가 타워를 가리지 않는다.
  const reach = (pitch: number) => (1.24 - 0.22) / Math.sin((-pitch * Math.PI) / 180)
  for (const pitch of [spots.gate.aim, spots.gate.up, -58]) expect(showAvatar(reach(pitch), pitch)).toBe(false)
  expect(showAvatar(reach(-20), -20)).toBe(true)
})
