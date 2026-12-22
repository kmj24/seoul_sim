import type { WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { land } from '../../systems/city/district'
import { streets } from '../../systems/city/streets'
import { type Shot, type Pose, type Options, applyPose, inspectFrame, aspect } from '../../systems/city/framing'

export type Reading = ReturnType<typeof inspectFrame> & {
  pose: Pose
  trees: number
  lamps: number
  draws: number
}

export function startView(
  renderer: WebGLRenderer,
  host: HTMLElement,
  initial: Shot,
  show: (r: Reading) => void,
) {
  const district = land(initial.city)
  const view = streets(district)
  const { camera, scene } = view
  const { domElement: canvas, shadowMap } = renderer
  const oldShadows = shadowMap.enabled
  shadowMap.enabled = true
  // 3인칭 보행과 같은 거리 모형을 넓은 촬영 범위에 맞게 그린다.
  camera.far = 750
  if (scene.fog && 'density' in scene.fog) scene.fog.density = 0.0031
  canvas.setAttribute('aria-label', '도시 조망 카메라 · 드래그 회전, 휠 확대')
  host.append(canvas)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 5
  controls.maxDistance = 340
  controls.maxPolarAngle = Math.PI / 2
  controls.rotateSpeed = 0.58
  const treeCount = district.props.filter((p) => p.kind === 'tree').length
  function pose(): Pose {
    return { position: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov }
  }
  function draw() {
    renderer.render(scene, camera)
    show({
      ...inspectFrame(view, district),
      pose: pose(),
      trees: view.trees.visible ? treeCount : 0,
      lamps: view.lamps.visible ? district.props.length - treeCount : 0,
      draws: renderer.info.render.calls,
    })
  }
  function setPose(p: Pose) {
    controls.target.fromArray(p.target)
    applyPose(camera, p)
    controls.update()
    draw()
  }
  function applyOptions(o: Options) {
    view.trees.visible = o.trees
    view.lamps.visible = o.lamps
    view.trails.forEach(({ group, point }, i) => {
      group.visible = i === o.trail
      if (group.visible) point(o.back)
    })
  }
  function fov(value: number) {
    camera.fov = value
    camera.updateProjectionMatrix()
    draw()
  }
  function resize() {
    if (!host.clientWidth) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, Math.round(host.clientWidth / aspect), false)
    draw()
  }
  controls.target.fromArray(initial.pose.target)
  applyPose(camera, initial.pose)
  controls.update()
  applyOptions(initial.options)
  resize()
  const size = new ResizeObserver(resize)
  size.observe(host)
  // 정지된 구도를 비교하므로 프레임 루프 없이 카메라나 설정 변경 때만 그린다.
  controls.addEventListener('change', draw)
  return {
    setPose,
    pose,
    options(o: Options) {
      applyOptions(o)
      draw()
    },
    fov,
    dispose() {
      size.disconnect()
      controls.removeEventListener('change', draw)
      controls.dispose()
      view.dispose()
      shadowMap.enabled = oldShadows
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
