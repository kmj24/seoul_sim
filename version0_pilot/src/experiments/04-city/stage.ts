import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { citySize, type City, type Building } from '../../systems/city/city'
import { makeModel } from '../../systems/city/model'

export function startCity(
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  label: HTMLElement,
  select: (id: string) => void,
) {
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', '가상 도시 3D 모형 · 건물을 눌러 선택')
  host.append(canvas)
  const scene = new T.Scene()
  scene.background = new T.Color(0xe2effb)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1800)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.7
  controls.maxZoom = 4
  controls.minPolarAngle = 0.001
  controls.maxPolarAngle = Math.PI * 0.45
  controls.rotateSpeed = 0.75
  controls.zoomSpeed = 0.84
  const key = new T.DirectionalLight(0xfff6e6, 2.05)
  key.position.set(-180, 320, 110)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -230, right: 230, top: 260, bottom: -230, near: 1, far: 750 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 0.19
  key.shadow.bias = -0.00018
  const shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = true
  scene.add(key, new T.HemisphereLight(0xffffff, 0xc6daff, 1.68))
  const cube = new T.BoxGeometry()
  const outline = new T.LineSegments(
    new T.EdgesGeometry(cube),
    new T.LineBasicMaterial({ color: 0x1855ea, depthTest: false, transparent: true, opacity: 0.77 }),
  )
  cube.dispose()
  outline.renderOrder = 3
  scene.add(outline)
  let model: ReturnType<typeof makeModel> | undefined
  let selected: Building | undefined
  let towerHeight = 0
  const ray = new T.Raycaster()
  const pin = new T.Vector3()
  // 데이터, 시점, 선택이 바뀔 때만 렌더링한다. 정지된 모형에는 상시 루프가 필요 없다.
  function draw() {
    if (!model || !selected) return
    renderer.render(scene, camera)
    const { position: p, height } = selected
    pin.set(p.x, p.y + height, p.z).project(camera)
    const x = ((pin.x + 1) * host.clientWidth) / 2,
      y = ((1 - pin.y) * host.clientHeight) / 2
    label.hidden = Math.abs(pin.x) > 1 || Math.abs(pin.y) > 1
    label.style.left = Math.max(46, Math.min(host.clientWidth - 46, x)) + 'px'
    label.style.top = Math.max(x < 235 ? 94 : 43, y) + 'px'
  }
  function highlight(b: Building) {
    selected = b
    const { x, y, z } = b.position
    outline.position.set(x, y + b.height / 2, z)
    outline.scale.set(b.width + 0.5, b.height + 0.5, b.depth + 0.5)
    draw()
  }
  // 회전 시 대각선과 타워 꼭대기가 모두 들어오도록 직교 카메라의 시야 범위를 정한다.
  function fit() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const top = controls.getPolarAngle() < 0.05
    const span = citySize * (top ? 1.08 : 1.53)
    const padding = top ? 100 : 68
    const content = top ? citySize : 270 + (towerHeight - 128) * 0.86
    const half = (Math.max(span / w, content / Math.max(1, h - padding)) * h) / 2
    camera.top = half
    camera.bottom = -half
    camera.right = (half * w) / h
    camera.left = -camera.right
    camera.updateProjectionMatrix()
  }
  function view(top: boolean) {
    const offset = top ? 0 : 14 + (towerHeight - 128) * 0.48
    controls.target.set(0, offset, 0)
    camera.position.set(top ? 0 : 365, top ? 650 : 398 + offset, top ? 0.01 : 565)
    camera.zoom = 1
    controls.update()
    fit()
    draw()
  }
  function replace(city: City) {
    const next = makeModel(city)
    selected = undefined
    if (model) {
      scene.remove(model.mesh)
      model.dispose()
    }
    model = next
    scene.add(model.mesh)
    const height = city.buildings[0].height
    if (height !== towerHeight) {
      const top = towerHeight > 0 && controls.getPolarAngle() < 0.05
      towerHeight = height
      view(top)
    }
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    fit()
    draw()
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  resize()
  const events = new AbortController()
  const opts = { signal: events.signal }
  let press: { id: number; x: number; y: number } | undefined
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      press = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : undefined
    },
    opts,
  )
  canvas.addEventListener(
    'pointercancel',
    () => {
      press = undefined
    },
    opts,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      const start = press
      press = undefined
      if (
        !model ||
        !start ||
        start.id !== e.pointerId ||
        Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5
      )
        return
      const r = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new T.Vector2(
          (2 * (e.clientX - r.left)) / r.width - 1,
          1 - (2 * (e.clientY - r.top)) / r.height,
        ),
        camera,
      )
      const first = ray.intersectObject(model.mesh, false)[0]
      if (first?.instanceId !== undefined) {
        const id = model.ids[first.instanceId]
        if (id) select(id)
      }
    },
    opts,
  )
  controls.addEventListener('change', draw)
  return {
    replace,
    highlight,
    view,
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
      camera.updateProjectionMatrix()
      draw()
    },
    dispose() {
      size.disconnect()
      events.abort()
      controls.removeEventListener('change', draw)
      controls.dispose()
      model?.dispose()
      outline.geometry.dispose()
      outline.material.dispose()
      key.shadow.dispose()
      renderer.shadowMap.enabled = shadows
      scene.clear()
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
