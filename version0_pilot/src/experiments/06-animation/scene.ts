import * as T from 'three'
import { extraScenes } from '../../systems/animation/character'
import { center } from '../../systems/physics/physics'
import { blocks, floorAt, wall } from './path'
import { bindActor, release, type Options } from '../../systems/animation/pivot'
import { outline, rigOverlay } from './helpers'

export function studio(model: T.Group) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xe1ecff)
  const camera = new T.OrthographicCamera(-2, 2, 1.5, -1.5, 0.01, 60)
  const actor = bindActor(model)
  const capsule = outline(),
    rig = rigOverlay(actor)
  const light = new T.DirectionalLight(0xfff6e7, 2.1)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  Object.assign(light.shadow.camera, { left: -3, right: 3, bottom: -3, top: 3, near: 0.1, far: 16 })
  light.shadow.normalBias = 0.009
  light.shadow.bias = -0.00025
  const rim = new T.DirectionalLight(0xc8e5ff, 1.55)
  rim.position.set(-4, 3, 3)
  scene.add(light, light.target, rim, new T.HemisphereLight(0xf8fbff, 0xc2d4ff, 1.78))
  actor.root.add(capsule, rig.group)
  scene.add(actor.root)
  model.traverse((obj) => {
    if (obj instanceof T.Mesh) obj.castShadow = true
  })
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const block = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, roughness: 0.85 }),
    )
    block.position.set(x, y, z)
    block.receiveShadow = true
    scene.add(block)
    return block
  }
  const solids = blocks.map(({ x, y, z, w, h, d }, i) =>
    box(x, y, z, w, h, d, i === 0 ? 0xc8def7 : i === 4 ? 0x375887 : 0x83aadd),
  )
  solids.slice(1, -1).forEach((_, i) => {
    const { x, y, z, w, h, d } = blocks[i + 1]
    box(x, y + h / 2 - 0.019, z, w, 0.04, d, 0xe7f1ff)
    box(x, y + h / 2 - 0.024, z + d / 2 + 0.001, w, 0.048, 0.01, 0x225ad2)
  })
  for (const x of [-1, 1]) {
    box(x * 1.57, 0.001, -5.3, 0.035, 0.002, 30, 0xf8fcff)
    box(x * 1.65, 0.001, -5.3, 0.018, 0.002, 30, 0x7ea6de)
  }
  const grid = new T.GridHelper(38, 76, 0x92b2d7, 0x9ab9df)
  grid.position.set(0, 0.002, -7)
  grid.material.transparent = true
  grid.material.opacity = 0.48
  scene.add(grid)
  for (let i = 0; i <= 10; i++) {
    for (const side of [-1, 1]) box(1.42 * side, 0.004, -i, 0.23, 0.005, 0.022, 0x5581bf)
  }
  // 지면 위 정렬 표시. 캡슐, 시각 발점, 모델의 앞 방향은 서로 독립적이다.
  const target = new T.Group()
  scene.add(target)
  function ring(inner: number, outer: number, color: number) {
    const disc = new T.Mesh(new T.RingGeometry(inner, outer, 96), new T.MeshBasicMaterial({ color }))
    disc.rotation.x = -Math.PI / 2
    target.add(disc)
  }
  ring(0.63, 0.641, 0x476fc1)
  ring(0.69, 0.696, 0xf5fbff)
  const pointer = new T.ArrowHelper(
    new T.Vector3(0, 0, -1),
    new T.Vector3(),
    0.98,
    0x1361ea,
    0.17,
    0.125,
  )
  // ArrowHelper의 공용 geometry는 장면별로 복사한다.
  pointer.line.geometry = pointer.line.geometry.clone()
  pointer.cone.geometry = pointer.cone.geometry.clone()
  target.add(pointer)
  const dot = new T.Mesh(
    new T.SphereGeometry(0.026, 18, 10),
    new T.MeshBasicMaterial({ color: 0xec4a26, depthTest: false, depthWrite: false, transparent: true }),
  )
  dot.renderOrder = 8
  actor.root.add(dot)
  const origin = new T.Mesh(
    new T.RingGeometry(0.041, 0.049, 32),
    new T.MeshBasicMaterial({ color: 0xf04e24, depthTest: false, depthWrite: false, transparent: true }),
  )
  origin.renderOrder = 7
  actor.root.add(origin)
  function pose(
    point: T.Vector3,
    o: Options,
    angle: number,
    pitch: number,
    zoom: number,
    aspect: number,
  ) {
    actor.root.position.copy(point)
    const metrics = actor.apply(o)
    capsule.visible = o.capsule
    rig.group.visible = o.bones
    if (o.bones) rig.update()
    const y = floorAt(-point.z)
    target.position.set(point.x, y + 0.007, point.z)
    pointer.setDirection(new T.Vector3(0, 0, 1).applyQuaternion(actor.pivot.quaternion))
    dot.position.copy(actor.pivot.position)
    origin.position.copy(dot.position)
    light.target.position.copy(point)
    light.position.copy(point).add(new T.Vector3(3.2, 5, -3.4))
    const span = Math.max(1.37, 1.12 / aspect) / zoom
    camera.top = span
    camera.bottom = -span
    camera.left = -span * aspect
    camera.right = span * aspect
    camera.updateProjectionMatrix()
    const look = point.clone().add(new T.Vector3(0, center - 0.045, 0))
    camera.position.setFromSphericalCoords(7, Math.PI / 2 - pitch, angle).add(look)
    camera.lookAt(look)
    origin.quaternion.copy(camera.quaternion)
    // 정면 카메라와 인물 사이에 놓인 끝 벽만 숨긴다. 물리 벽은 유지한다.
    solids[solids.length - 1].visible = !(camera.position.z < -wall && Math.cos(angle) < -0.45)
    return { ...metrics, bones: actor.joints.length, gap: point.y + metrics.sole - y }
  }
  return {
    scene,
    camera,
    pose,
    dispose() {
      light.shadow.dispose()
      release(scene, ...extraScenes(model))
    },
  }
}
