import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { outline, rigOverlay } from './helpers'
import { release } from '../../systems/animation/pivot'
import { end, type Runner } from '../../systems/animation/motion'
import { extraScenes } from '../../systems/animation/character'

export const angles = [122, 90, 180, 0]
export function stadium(r: Runner) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.05, 130)
  scene.background = new T.Color(0xaddffb)
  scene.fog = new T.FogExp2(0xdff3ff, 0.028)
  const sun = new T.DirectionalLight(0xffefd2, 2.32)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 0.5, far: 25 })
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.00025
  const rim = new T.DirectionalLight(0xc0eaff, 1.25)
  rim.position.set(-4, 2, 5)
  scene.add(sun, sun.target, rim, new T.HemisphereLight(0xe5f6ff, 0xdcced3, 1.65))

  // 같은 재질의 고정 소품을 합쳐 트랙 길이와 무관하게 그리기 호출을 줄인다.
  const pieces: T.BufferGeometry[] = []
  function piece(g: T.BufferGeometry, c: number, x: number, y: number, z: number) {
    const v = new T.Color(c)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) v.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.translate(x, y, z)
    pieces.push(g)
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    piece(new T.BoxGeometry(w, h, d).rotateY(angle), c, x, y, z)
  }
  function round(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    piece(new T.SphereGeometry(1, 9, 6).scale(w, h, d), c, x, y, z)
  }
  function bake(cast: boolean) {
    const mesh = new T.Mesh(
      mergeGeometries(pieces),
      new T.MeshLambertMaterial({ vertexColors: true }),
    )
    mesh.receiveShadow = true
    mesh.castShadow = cast
    scene.add(mesh)
    pieces.forEach((g) => g.dispose())
    pieces.length = 0
  }
  const white = 0xfff9e9,
    navy = 0x254c77
  box(0x88c97e, 0, -0.16, -10, 17, 0.24, 80)
  box(0x56bace, 0, -0.47, -10, 110, 0.44, 140)
  box(0x3688ac, 0, -0.065, -10, 5.1, 0.12, 53)
  box(0x479aba, 0, -0.05, -10, 1.72, 0.1, 53)
  for (const s of [-1, 1]) {
    for (const x of [0.86, 2.47]) box(white, s * x, 0.002, -10, 0.046, 0.005, 53)
    box(0xdddccf, s * 2.57, 0, -10, 0.11, 0.075, 53)
    box(0xebe1c7, s * 3.28, -0.025, -10, 1.32, 0.045, 53)
  }
  for (let i = -12; i < 34; i++) {
    for (const s of [-1, 1]) {
      box(white, s * 0.73, 0.004, -i, 0.16, 0.006, 0.028)
      box(0x8ddbec, s * 1.62, 0.001, -i, 0.038, 0.004, 0.34)
      if (i % 4 === 2) box(0xb0edfa, s * 0.14, 0.005, -i, 0.36, 0.006, 0.068, -s * 0.6)
    }
    if (i % 10 === 0) {
      box(white, 0, 0.007, -i, 5, 0.004, 0.075)
      for (let k = 0; k < 40; k++)
        box(white, k * 0.124 - 2.417, 0.006, -i - 0.1 - (k % 2) * 0.12, 0.124, 0.005, 0.12)
    }
  }
  // 수변과 건너편 스카이라인
  const rand = (i: number) => 0.5 + 0.5 * Math.sin(78.23 * i + 3.4)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 46; j++) {
      const z = j * 2.7 - 71,
        x = s * (26 + rand(j) * 10),
        h = 2 + rand(j * 13) * 8
      round(0x83b8ba, 42 * s, 0, z, 8, 3 + rand(j) * 5, 9)
      box([0xa0bdcf, 0xc2cfde, 0x93b3d1, 0xabc6d0][j % 4], x, h / 2, z, 3.3, h, 2.3)
      box(0xd4dee8, x, h, z, 3.46, 0.19, 2.46)
      for (let l = 1; l < h; l += 1.5) box(0x7394bc, x - s * 1.658, l, z, 0.02, 0.31, 1.88)
      if (j % 4 === 0) round(0xfaffff, 24 * s, 11, z, 3, 1.3, 2)
    }
    for (let j = 0; j < 45; j++)
      box(0x90dfeb, s * (10 + rand(j) * 10), -0.239, j * 1.7 - 49, 0.12, 0.01, 1.8)
  }
  bake(false)
  for (const s of [-1, 1]) {
    for (let j = -36; j < 17; j += 2) box(navy, s * 4, 0.32, j, 0.054, 0.71, 0.054)
    for (const y of [0.27, 0.65]) box(y > 0.5 ? white : 0x567991, s * 4, y, -10, 0.09, 0.065, 52)
    for (let j = -36; j < 18; j += 3) {
      const x = s * (5.2 + rand(j) * 1.3),
        z = j + rand(j) * 1.5 + 1.65
      round(0x539c71, x, 0.18, z, 1.1, 0.48, 1.4)
      round(0x90c951, x - 0.6 * s, 0.17, z + 0.5, 0.64, 0.36, 0.84)
      if (j % 6 === 0) {
        const h = 2.6 + 0.9 * rand(j)
        box(0x87563a, x, 1, z, 0.22, 2, 0.22)
        round(0x388964, x, h - 0.5, z, 1.21, 1.15, 1.2)
        round(0x68b950, x - 0.23 * s, h, z, 0.98, 1.1, 1)
        round(0xadd858, x - 0.55 * s, h + 0.35, z + 0.33, 0.66, 0.78, 0.76)
      } else if (s < 0) {
        box(navy, x - 0.76 * s, 1.56, z, 0.063, 3.12, 0.063)
        box(0xff753a, x - 0.76 * s, 2.36, z + 0.28, 0.055, 1.32, 0.53)
        box(white, x - 0.76 * s, 2.83, z + 0.28, 0.06, 0.08, 0.53)
      }
    }
    for (let i = 0; i <= 20; i += 5) {
      const x = 2.19 * s
      box(navy, x, 0.021, -i, 0.32, 0.042, 0.32)
      piece(new T.CylinderGeometry(0.035, 0.137, 0.38, 12), 0xff6926, x, 0.228, -i)
      piece(new T.CylinderGeometry(0.072, 0.09, 0.064, 12), white, x, 0.262, -i)
    }
  }
  for (const z of [-end - 0.5, 4.5]) {
    box(navy, 0, 0.3, z, 5.12, 0.6, 1)
    box(white, 0, 0.59, z, 5.16, 0.08, 1.04)
    for (let i = -5; i <= 5; i++) box(0xff973d, i * 0.45, 0.32, z, 0.22, 0.27, 1.01)
  }
  bake(true)
  const { actor } = r
  const capsule = outline(),
    rig = rigOverlay(actor)
  actor.model.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true
  })
  actor.root.add(capsule, rig.group)
  scene.add(actor.root)
  function pose(angle: number, aspect: number, bones: boolean, body: boolean) {
    capsule.visible = body
    rig.group.visible = bones
    if (bones) rig.update()
    const a = T.MathUtils.degToRad(angle)
    const look = new T.Vector3(0, 0.77 + r.gap * 0.76, r.point.z)
    const distance = Math.max(5.06, 4 / aspect)
    camera.aspect = aspect
    camera.position.set(Math.sin(a) * distance, 0.68, Math.cos(a) * distance).add(look)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    sun.target.position.copy(look)
    sun.position.copy(look).add(new T.Vector3(4, 7, -3.3))
  }
  return {
    scene,
    camera,
    pose,
    dispose() {
      sun.shadow.dispose()
      release(scene, ...extraScenes(actor.model))
    },
  }
}
