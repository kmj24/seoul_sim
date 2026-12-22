import { makeActor } from '../../systems/physics/actor'
import * as T from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { center, JumpWorld, prediction } from '../../systems/physics/physics'

// 두 기준 중력은 같은 축척을 쓴다. 큰 초속에서만 필요한 만큼 시야를 넓힌다.
export function scale(config: JumpWorld['config']) {
  const peak = prediction({ ...config, gravity: Math.min(config.gravity, 4.9) }).peak
  return Math.max(4.4, peak + 2)
}

function makeStage() {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 140)
  scene.background = new T.Color(0xcde7ff)
  scene.fog = new T.Fog(0xcde7ff, 31, 56)
  const sun = new T.DirectionalLight(0xfff4df, 2.65)
  sun.position.set(-5, 9, 5)
  scene.add(sun, new T.HemisphereLight(0xffffff, 0x9dbce4, 1.75))
  const grid = new T.GridHelper(120, 120, 0xb3c9e2, 0xc4d6eb)
  grid.rotation.y = 0.48
  const ground = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ color: 0xe6f0fc }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.01
  scene.add(grid, ground)
  function ring(inner: number, outer: number, y: number, color: number) {
    const mesh = new T.Mesh(new T.RingGeometry(inner, outer, 96), new T.MeshBasicMaterial({ color }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    scene.add(mesh)
  }
  ring(0, 1.42, 0.005, 0xf6fbff)
  ring(1.28, 1.42, 0.009, 0x4779ed)
  ring(0.84, 0.87, 0.009, 0xabc8fa)
  ring(1.57, 1.59, 0.009, 0x81a9e5)
  const { actor, wire, shadow } = makeActor()
  scene.add(shadow, actor)
  return { scene, camera, actor, wire, shadow }
}

export function startStage(
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  report: (value: ReturnType<JumpWorld['snapshot']>) => void,
) {
  const { scene, camera, actor, shadow, wire } = makeStage()
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '캡슐 점프 실험 · 스페이스로 점프')
  host.append(canvas)
  let world = new JumpWorld()
  let paused = false,
    lastReport = 0
  wire.visible = false
  function publish() {
    report(world.snapshot())
  }
  function draw() {
    actor.position.y = world.displayHeight + center
    shadow.material.opacity = 0.28 / (1 + world.displayHeight)
    renderer.render(scene, camera)
  }
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    // 직교 카메라의 내려다보는 각도로 짧아진 Y축을 보정해 HTML 눈금에 맞춘다.
    const angle = 0.24,
      span = scale(world.config)
    const half = (span * Math.cos(angle)) / (0.64 * 2)
    camera.top = half
    camera.bottom = -half
    camera.right = (half * width) / height
    camera.left = -camera.right
    const target = (span * 0.3) / 0.64
    camera.position.set(0, target + 30 * Math.sin(angle), 30 * Math.cos(angle))
    camera.lookAt(0, target, 0)
    camera.updateProjectionMatrix()
    draw()
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  const loop = new FrameLoop((seconds, now) => {
    const before = world.grounded
    world.advance(seconds)
    draw()
    if (now - lastReport >= 80 || before !== world.grounded) {
      lastReport = now
      publish()
    }
  })
  function visibility() {
    if (paused || document.hidden) {
      loop.stop()
      world.suspend()
      draw()
      publish()
    } else loop.start()
  }
  function jump() {
    if (loop.running) world.requestJump()
  }
  function key(e: KeyboardEvent) {
    if (e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || !loop.running) return
    if ((e.target as HTMLElement).closest('button,summary,a,dialog')) return
    e.preventDefault()
    if (!e.repeat) jump()
  }
  window.addEventListener('keydown', key)
  document.addEventListener('visibilitychange', visibility)
  resize()
  publish()
  visibility()
  return {
    jump,
    configure(config: JumpWorld['config']) {
      world.configure(config)
      resize()
      publish()
    },
    pause(value: boolean) {
      paused = value
      visibility()
    },
    toggle() {
      wire.visible = !wire.visible
      draw()
      return wire.visible
    },
    reset() {
      world.dispose()
      world = new JumpWorld()
      wire.visible = false
      resize()
      publish()
    },
    dispose() {
      loop.stop()
      size.disconnect()
      window.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', visibility)
      world.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      scene.clear()
      canvas.removeAttribute('tabindex')
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
