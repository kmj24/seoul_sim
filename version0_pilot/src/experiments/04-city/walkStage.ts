import { makeActor } from '../03-physics/actor'
import { center } from '../03-physics/physics'
import { MathUtils, type Object3D, type WebGLRenderer } from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { constrainCamera, direction } from '../../systems/Walker'
import { bindOrbitInput } from '../02-character/orbitInput'
import { follow, initialRig, orbitDefaults, wrap } from '../02-character/follow'
import type { Key } from '../02-character/movement'
import { Walk, type District } from './routes'
import { streets } from './streets'

// 캡슐 대신 표시할 캐릭터. 물리 스텝마다 수평 이동량과 접지 상태를 받아 동작을 고른다.
export type Avatar = { root: Object3D; step(distance: number, grounded: boolean): void; dispose(): void }
export type WalkOptions = { view?: ReturnType<typeof streets>; avatar?: Avatar }

export function startWalk(
  renderer: WebGLRenderer,
  host: HTMLElement,
  district: District,
  show: (r: Report) => void,
  extend?: (scene: import('three').Scene, world: Walk) => {
    update(seconds: number, yaw: number, report: boolean): void
    interact(): void
    reset(): void
  },
  { view: given, avatar }: WalkOptions = {},
) {
  // 조명 장면처럼 밖에서 만든 화면을 받으면 해제도 만든 쪽이 맡는다.
  const world = new Walk(district),
    view = given ?? streets(district)
  const { actor, shadow, wire } = makeActor()
  wire.visible = false
  if (avatar) {
    for (const part of actor.children) part.visible = false
    // 캡슐 중심에서 발바닥으로 내리고, 정면이 -Z인 모델을 캡슐의 +Z 정면에 맞춘다.
    avatar.root.position.y = -center
    avatar.root.rotation.y = Math.PI
    actor.add(avatar.root)
  }
  shadow.material.opacity = 0.34
  view.scene.add(actor, shadow)
  const extension = extend?.(view.scene, world)
  let alternate: ((view: ReturnType<typeof streets>, world: Walk, yaw: number) => void) | undefined
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '도시 보행 · WASD 이동, 드래그 회전, 휠 확대')
  host.append(canvas)
  const shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = true
  const target = { ...orbitDefaults, pitch: 12, radius: 5.6, rate: 8 },
    rig = initialRig()
  const keys = new Set<Key>(),
    pad = new Map<number, Key>()
  const held = () => new Set([...keys, ...pad.values()])
  function clear() {
    keys.clear()
    pad.clear()
  }
  let distance = target.radius,
    paused = false,
    lastReport = 0,
    fast = false,
    marked = true
  function contact(i?: number) {
    if (i === undefined) return '없음'
    const j = i - district.floor.length
    if (j < 0) return '지면'
    return (
      district.buildings[j]?.id ??
      (district.props[j - district.buildings.length].kind === 'tree' ? '가로수' : '가로등')
    )
  }
  function draw(seconds: number, report: boolean) {
    const pos = world.display()
    follow(rig, pos, target, seconds)
    const cam = constrainCamera(world, pos, rig.yaw, rig.pitch, rig.radius, true, distance, seconds)
    distance = cam.distance
    view.camera.position.copy(cam.position)
    view.camera.lookAt(cam.origin)
    actor.position.copy(pos)
    actor.position.y += center
    actor.visible = distance > 0.7
    shadow.visible = world.grounded
    shadow.position.set(pos.x, 0.075, pos.z)
    view.trails.forEach((t, i) => (t.group.visible = marked && i === world.route && !world.free))
    extension?.update(seconds, rig.yaw, report)
    if (alternate) {
      actor.visible = shadow.visible = false
      alternate(view, world, rig.yaw)
    } else renderer.render(view.scene, view.camera)
    if (report)
      show({
        ...world.result(),
        x: world.foot.x,
        z: world.foot.z,
        yaw: rig.yaw,
        auto: world.auto,
        water: world.waterTest,
        free: world.free,
        next: world.next,
        recoveries: world.recoveries,
        grounded: world.grounded,
        keys: [...held()],
        face: contact(world.face?.index),
        hit: contact(cam.hit?.index),
        dropped: world.dropped,
      })
  }
  const loop = new FrameLoop((seconds, now) => {
    const dir = direction(held(), rig.yaw)
    const wasAuto = world.auto
    const next = world.next,
      before = world.recoveries
    const repeat = world.auto && fast && !dir.lengthSq() ? 4 : 1
    const steps = world.steps,
      fromX = world.foot.x,
      fromZ = world.foot.z
    for (let i = 0; i < repeat; i++) {
      world.advance(seconds, dir)
      if (!world.auto) break
    }
    const n = world.steps - steps
    if (avatar && n > 0) {
      const moved = before === world.recoveries ? Math.hypot(world.foot.x - fromX, world.foot.z - fromZ) : 0
      for (let i = 0; i < n; i++) avatar.step(moved / n, world.grounded)
    }
    if (before !== world.recoveries) clear()
    if (dir.lengthSq()) actor.rotation.y = Math.atan2(dir.x, dir.z)
    else if (world.auto) actor.rotation.y = Math.PI + MathUtils.degToRad(world.heading)
    // 자동으로 전망점에 도착하면 호수를 바라본다. 수동 보행 중에는 시점을 유지한다.
    if (wasAuto && !dir.lengthSq() && world.arrived && !world.back) {
      target.yaw = 180
      actor.rotation.y = 0
    }
    // NPC가 있는 장면에서 광장으로 돌아오면 북쪽의 안내원을 바라본다.
    if (wasAuto && !dir.lengthSq() && world.arrived && world.back && extension) {
      target.yaw = 0
      actor.rotation.y = Math.PI
    }
    if (next !== world.next && world.auto) {
      const p = world.points[world.next]
      target.yaw = MathUtils.radToDeg(Math.atan2(world.foot.x - p.x, world.foot.z - p.z))
    }
    const report = now - lastReport > 80
    draw(seconds, report)
    if (report) lastReport = now
  })
  const input = bindOrbitInput(canvas, {
    rotate(dx, dy) {
      if (!loop.running) return
      target.yaw = wrap(target.yaw - dx * 0.3)
      target.pitch = MathUtils.clamp(target.pitch + dy * 0.2, -45, 65)
    },
    zoom(delta) {
      if (loop.running) target.radius = MathUtils.clamp(target.radius + delta * 0.004, 2, 10)
    },
    change() {},
  })
  function start(route: number, back: boolean, mode: 'manual' | 'auto' | 'water') {
    clear()
    if (mode === 'water') world.testWater()
    else world.start(route, back, mode === 'auto')
    view.trails[world.route].point(world.back)
    Object.assign(target, { yaw: world.heading, pitch: 12, radius: 5.6 })
    Object.assign(rig, target)
    distance = target.radius
    actor.rotation.y = Math.PI + MathUtils.degToRad(world.heading)
    extension?.reset()
    draw(0, true)
  }
  function jump() {
    if (loop.running && !world.auto && !world.waterTest) world.jump()
  }
  function key(e: KeyboardEvent) {
    if (!loop.running || e.repeat) return
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey)) return
    if (e.type === 'keydown' && e.code === 'KeyE') extension?.interact()
    if (
      e.code === 'Space' &&
      e.type === 'keydown' &&
      !(e.target as HTMLElement)?.closest?.('button,input,a,summary,dialog')
    ) {
      e.preventDefault()
      jump()
    }
    if (!/^Key[WASD]$/.test(e.code)) return
    const k = e.code.slice(3) as Key
    if (e.type === 'keydown') keys.add(k)
    else keys.delete(k)
  }
  function visibility() {
    if (paused || document.hidden) {
      loop.stop()
      clear()
      input.release()
      world.suspend()
      draw(0, true)
    } else loop.start()
  }
  const events = new AbortController(),
    opts = { signal: events.signal }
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
  resize()
  start(0, false, 'manual')
  visibility()
  return {
    start,
    checkpoint: () => world.checkpoint,
    resume(x: number, z: number) {
      world.resume(x, z)
      draw(0, true)
    },
    setView(render?: typeof alternate) {
      alternate = render
      draw(0, true)
    },
    capture(render: NonNullable<typeof alternate>) {
      if (alternate) render(view, world, rig.yaw)
    },
    interact: () => extension?.interact(),
    jump,
    pause(v: boolean) {
      paused = v
      visibility()
    },
    options(speed: boolean, showTrail: boolean) {
      fast = speed
      marked = showTrail
      draw(0, true)
    },
    press(id: number, k?: Key) {
      if (k && loop.running) pad.set(id, k)
      else pad.delete(id)
    },
    dispose() {
      loop.stop()
      events.abort()
      size.disconnect()
      input.dispose()
      world.dispose()
      if (avatar) {
        actor.remove(avatar.root)
        avatar.dispose()
      }
      if (!given) view.dispose()
      renderer.shadowMap.enabled = shadows
      canvas.removeAttribute('tabindex')
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
export const emptyReport = {
  x: -25,
  z: 62,
  yaw: 0,
  route: 0,
  back: false,
  seconds: 0,
  distance: 0,
  contacts: 0,
  finished: false,
  auto: false,
  water: false,
  free: false,
  next: 1,
  recoveries: 0,
  grounded: true,
  keys: [] as Key[],
  face: '지면',
  hit: '없음',
  dropped: 0,
}
export type Report = typeof emptyReport
