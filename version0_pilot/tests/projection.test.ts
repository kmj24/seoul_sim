import { expect, it } from 'vitest'
import { PerspectiveCamera, Vector3, type WebGLRenderer } from 'three'
import { defaults, aim, projectPoint } from '../src/experiments/01-basic-scene/projection'
import { makeProjectionScene } from '../src/experiments/01-basic-scene/scene'
const size = { width: 600, height: 360 }
const renderer = {
  render() {},
  info: { render: { calls: 0 } },
  domElement: size,
} as unknown as WebGLRenderer

it('부모 회전은 자식의 월드 위치만 바꾼다', () => {
  const scene = makeProjectionScene()
  const a = scene.draw(renderer, defaults, size)
  const b = scene.draw(renderer, { ...defaults, rotation: 90 }, size)
  expect(a.local.toArray()).toEqual([2, 0.6, 0])
  expect(b.local).toEqual(a.local)
  expect(a.world).toEqual(a.local)
  expect(b.world.distanceTo(new Vector3(0, 0.6, -2))).toBeLessThan(1e-9)
  expect(a.css).not.toEqual(b.css)
  scene.dispose()
})
it.each([
  [320, 480],
  [591, 329],
  [900, 400],
])('화면 %i × %i, 화각과 렌더 배율을 구분한다', (width, height) => {
  const scene = makeProjectionScene()
  const sample = (fov: number, scale: number) =>
    scene.draw(renderer, { ...defaults, fov, scale }, { width, height })
  const a = sample(35, 1),
    b = sample(90, 1)
  expect(a.view).toEqual(b.view)
  expect(a.css!.x).toBeGreaterThan(b.css!.x)
  expect(a.css).toEqual(sample(35, 2).css)
  expect(a.css!.x).toBeCloseTo(
    width / 2 + (a.view.x * height) / (-2 * a.view.z * Math.tan((35 * Math.PI) / 360)),
  )
  expect(a.css!.y).toBeCloseTo(
    height / 2 + (a.view.y * height) / (2 * a.view.z * Math.tan((35 * Math.PI) / 360)),
  )
  scene.dispose()
})
it('카메라 뒤 및 클리핑 영역 밖의 투영점을 제외한다', () => {
  const cam = new PerspectiveCamera(45, 1, 0.1, 80)
  for (const p of [
    [0, 0, 0],
    [0, 0, -0.01],
    [0, 0, -81],
    [80, 0, -3],
    [0, 80, -3],
  ])
    expect(projectPoint(new Vector3(...p), cam, size).css).toBeNull()
  aim(cam, { ...defaults, behind: true }, size)
  const result = projectPoint(new Vector3(2, 0.6, 0), cam, size)
  expect(result.view.z).toBeGreaterThan(0)
  expect(result.css).toBeNull()
})
