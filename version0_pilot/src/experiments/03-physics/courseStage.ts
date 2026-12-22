import { MathUtils, type WebGLRenderer } from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { bindOrbitInput } from '../../systems/movement/orbitInput'
import { follow, initialRig, orbitDefaults, wrap } from '../../systems/movement/follow'
import type { Key } from '../../systems/movement/movement'
import { blocks, constrainCamera, CourseWorld, direction, lanes, skin } from './course'
import { makeView } from './courseView'

export const initialSettings = () => ({
  lane: 2,
  side: 1,
  step: 0.45,
  auto: true,
  ball: true,
  debug: false,
})
export type CourseSettings = ReturnType<typeof initialSettings>
export const emptyReport = () => ({
  settings: initialSettings(),
  grounded: true,
  height: 0,
  contact: '지면',
  slope: 0,
  steps: 0,
  dropped: 0,
  distance: 4.5,
  hit: '없음',
  contactDistance: null as number | null,
  running: false,
  turning: false,
  angle: 0,
  recoveries: 0,
  keys: [] as Key[],
})
const nameOf = (i: number) => lanes[blocks[i].lane]?.name ?? '지면'

export function startCourse(
  renderer: WebGLRenderer,
  host: HTMLElement,
  show: (m: ReturnType<typeof emptyReport>) => void,
) {
  let world = new CourseWorld()
  const view = makeView()
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '장애물 보행 실험')
  host.append(canvas)
  const config = initialSettings()
  const target = { ...orbitDefaults }
  const rig = initialRig()
  let distance = target.radius,
    paused = false,
    lastReport = 0,
    spin = 0,
    walk = 0
  const keys = new Set<Key>(),
    pad = new Map<number, Key>()
  const held = () => {
    const active = new Set([...keys, ...pad.values()])
    if (walk > 0) active.add('W')
    return active
  }
  function clear() {
    keys.clear()
    pad.clear()
    walk = 0
  }
  function draw(seconds: number, report: boolean) {
    const pos = world.display()
    follow(rig, pos, target, seconds)
    const cam = constrainCamera(
      world,
      pos,
      rig.yaw,
      rig.pitch,
      rig.radius,
      config.ball,
      distance,
      seconds,
    )
    distance = cam.distance
    view.camera.position.copy(cam.position)
    view.camera.lookAt(cam.origin)
    view.update(world, pos, cam.hit?.index, distance, config.debug)
    renderer.render(view.scene, view.camera)
    if (!report) return
    const face = world.face
    show({
      settings: { ...config },
      grounded: world.grounded,
      height: world.foot.y - skin < -0.02 ? world.foot.y - skin : Math.max(0, world.foot.y - skin),
      contact: face ? nameOf(face.index) : '없음',
      slope: face ? Math.round(MathUtils.radToDeg(Math.acos(MathUtils.clamp(face.normal.y, -1, 1)))) : 0,
      steps: world.steps,
      dropped: world.dropped,
      distance,
      hit: cam.hit ? nameOf(cam.hit.index) : '없음',
      contactDistance: cam.hit?.distance ?? null,
      running: walk > 0,
      turning: spin > 0,
      angle: Math.round(rig.yaw) % 360,
      recoveries: world.recoveries,
      keys: [...held()],
    })
  }
  const loop = new FrameLoop((seconds, now) => {
    const dir = direction(held(), rig.yaw)
    if (dir.lengthSq()) view.actor.rotation.y = Math.atan2(dir.x, dir.z)
    const recoveries = world.recoveries
    const before = world.steps
    world.advance(seconds, dir, walk || Infinity)
    walk = Math.max(0, walk - (world.steps - before))
    if (recoveries !== world.recoveries) clear()
    if (spin > 0) {
      const delta = Math.min(spin, seconds * 95)
      spin -= delta
      target.yaw = wrap(target.yaw + delta)
    }
    const report = now - lastReport > 80
    draw(seconds, report)
    if (report) lastReport = now
  })
  const input = bindOrbitInput(canvas, {
    rotate(dx, dy) {
      if (!loop.running) return
      spin = 0
      target.yaw = wrap(target.yaw - dx * 0.3)
      target.pitch = MathUtils.clamp(target.pitch + dy * 0.2, -12, 65)
    },
    zoom(delta) {
      if (loop.running) target.radius = MathUtils.clamp(target.radius + delta * 0.004, 2, 7)
    },
    change() {},
  })
  const events = new AbortController()
  const opts = { signal: events.signal }
  function key(e: KeyboardEvent) {
    if (!loop.running) return
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey)) return
    if (e.code === 'Space' && !(e.target as HTMLElement)?.closest?.('button,input,a,summary,dialog')) {
      e.preventDefault()
      if (e.type === 'keydown' && !e.repeat) world.jump()
    }
    if (!/^Key[WASD]$/.test(e.code) || e.repeat) return
    const k = e.code.slice(3) as Key
    if (e.type === 'keydown') {
      walk = 0
      keys.add(k)
    } else keys.delete(k)
  }
  function visibility() {
    if (paused || document.hidden) {
      const remaining = walk
      loop.stop()
      clear()
      walk = remaining
      input.release()
      world.suspend()
      draw(0, true)
    } else loop.start()
  }
  window.addEventListener('keydown', key, opts)
  window.addEventListener('keyup', key, opts)
  window.addEventListener('blur', clear, opts)
  document.addEventListener('visibilitychange', visibility, opts)
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    view.camera.aspect = w / h
    view.camera.updateProjectionMatrix()
    draw(0, true)
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  function configure(changes: Partial<CourseSettings>) {
    Object.assign(config, changes)
    world.setStep(config.auto ? config.step : 0)
    if (changes.lane !== undefined || changes.side !== undefined) {
      clear()
      spin = 0
      world.spawn(config.lane, config.side)
      Object.assign(target, orbitDefaults, { yaw: config.side === 1 ? 0 : 180 })
      Object.assign(rig, initialRig(), { yaw: target.yaw })
      view.actor.rotation.y = config.side === 1 ? Math.PI : 0
      distance = target.radius
    }
    draw(0, true)
  }
  resize()
  visibility()
  return {
    configure,
    pause(value: boolean) {
      paused = value
      visibility()
    },
    press(id: number, key?: Key) {
      if (key && loop.running) {
        walk = 0
        pad.set(id, key)
      } else pad.delete(id)
    },
    jump() {
      if (loop.running) world.jump()
    },
    drop() {
      if (loop.running) {
        clear()
        world.drop()
      }
    },
    walk() {
      if (!loop.running) return
      if (walk > 0) {
        walk = 0
        return
      }
      configure({ lane: config.lane })
      walk = 205
    },
    turn() {
      if (loop.running) {
        walk = 0
        spin = 360
      }
    },
    reset() {
      world.dispose()
      world = new CourseWorld()
      configure(initialSettings())
    },
    dispose() {
      loop.stop()
      events.abort()
      size.disconnect()
      input.dispose()
      view.dispose()
      world.dispose()
      canvas.removeAttribute('tabindex')
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
