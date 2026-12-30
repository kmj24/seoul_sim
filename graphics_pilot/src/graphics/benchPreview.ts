import { withOriginalTone } from './renderer/color'
import * as T from 'three'
import { Batch } from '../world/batch'
import { gradeStart, gradeEnd, ground } from '../world/terrain'
import { MaterialLibrary, vertexColors } from './materials/library'
import { addBenches, BenchDisplay, checker } from './materials/benches'

export const surfaces = ['flat', 'start', 'end'] as const
export type SurfaceView = (typeof surfaces)[number]

// 검사대는 산책 장면과 렌더러만 공유한다. 벤치는 평지에 두고 바닥만 경계에서 꺾는다.
export function benchPreview(renderer: T.WebGLRenderer, view: SurfaceView) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 16 / 9, 0.05, 32)
  const materials = new MaterialLibrary()
  const mode = view === 'flat' ? 'flat' : 'grade'
  const seam = view === 'end' ? gradeEnd : gradeStart
  const z = seam + (view === 'end' ? 0.55 : -0.55)
  const y = ground(mode, z)
  scene.background = new T.Color(0x14272d)
  scene.fog = new T.Fog(0x14272d, 5.5, 9)
  const sun = new T.DirectionalLight(0xfff2df, 2.1)
  sun.position.set(-3, 6, z - 2)
  sun.target.position.set(0, y, z)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 14 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.003
  scene.add(new T.HemisphereLight(0xeaf5ff, 0xb9cdd4, 1.7), sun, sun.target)

  const bench = new Batch(mode, 'meters')
  const ranges = addBenches(bench, [{ x: 0, z, yaw: 0 }])
  const mesh = bench.finish(scene, true, materials.permanent(vertexColors))
  const display = new BenchDisplay(materials)
  display.set('checker')
  const detach = display.attach(mesh, ranges)
  const floor = new Batch('flat', 'meters')
  floor.box(0xffffff, 0, -0.04, z, 8, 0.08, 8)
  const base = floor.finish(
    scene,
    false,
    materials.permanent({
      create: () => new T.MeshLambertMaterial({ vertexColors: true, color: 0x59747b }),
      map: () => checker(1),
    }),
    mode,
  )
  // 표시선은 양끝에만 그려 가운데 체크무늬를 가리지 않는다.
  const marks = new Batch('flat', 'none')
  for (const side of [-1, 1]) marks.box(0xffde76, side * 1.99, 0.004, seam, 1.12, 0.006, 0.028)
  const marker = marks.finish(
    scene,
    false,
    materials.permanent({ create: () => new T.MeshBasicMaterial({ vertexColors: true }) }),
  )
  marker.position.y = ground(mode, seam)
  function draw(yaw = 0.45, elevation = 0.42, distance = 3.55) {
    const radius = distance * Math.cos(elevation)
    camera.position.set(
      Math.sin(yaw) * radius,
      y + 0.47 + distance * Math.sin(elevation),
      z - Math.cos(yaw) * radius,
    )
    camera.lookAt(0, y + 0.47, z)
    withOriginalTone(renderer, () => renderer.render(scene, camera))
    const { calls, triangles } = renderer.info.render
    return { calls, triangles, groundVertices: base.geometry.getAttribute('position').count }
  }
  function dispose() {
    detach()
    for (const item of [mesh, base, marker]) item.geometry.dispose()
    sun.dispose()
    materials.dispose()
  }
  return { draw, dispose }
}
