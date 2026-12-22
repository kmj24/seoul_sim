import * as T from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { advance, displayPosition, initialMotion, requestJump, type Key } from '../../systems/movement/movement'

import { initialRig, orbitDefaults, follow, angleDelta, wrap, placeCamera } from '../../systems/movement/follow'
import { bindOrbitInput, type PointerMode } from '../../systems/movement/orbitInput'

export function settings() {
  return { speed: 4, limit: 0, ...orbitDefaults }
}
export function emptyReading() {
  return {
    x: 0,
    z: 0,
    distance: 0,
    dropped: 0,
    ms: 0,
    keys: [] as Key[],
    jumps: 0,
    config: settings(),
    mode: 'drag' as PointerMode,
    yaw: 0,
    error: 0,
    lag: 0,
    settledMs: null as number | null,
    measuring: false,
  }
}

function makeField() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(52, 1, 0.1, 90)
  scene.fog = new T.Fog(0xc2e5ff, 13, 39)
  scene.background = new T.Color(0xc2e5ff)
  const ground = new T.Group()
  const plane = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ color: 0xe1eaf6 }))
  plane.rotation.x = -Math.PI / 2
  plane.position.y = -0.012
  ground.add(plane, new T.GridHelper(100, 100, 0xa5b8d4, 0xbecde2))
  // 10m 간격의 표식은 지면과 함께 정수 타일 단위로 이동한다.
  const cones = new T.InstancedMesh(
    new T.ConeGeometry(0.29, 0.85, 10),
    new T.MeshStandardMaterial({ color: 0x14978c }),
    81,
  )
  for (let i = 0; i < 81; i++)
    cones.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(((i % 9) - 4) * 10 + 5, 0.425, (Math.floor(i / 9) - 4) * 10 + 5),
    )
  ground.add(cones)
  const start = new T.Mesh(new T.RingGeometry(0.87, 1, 60), new T.MeshBasicMaterial({ color: 0x4574ce }))
  start.rotation.x = -Math.PI / 2
  start.position.y = 0.012
  const person = new T.Group()
  const capsule = new T.Mesh(
    new T.CapsuleGeometry(0.36, 1, 8, 24),
    new T.MeshStandardMaterial({ color: 0xff8627 }),
  )
  capsule.position.y = 0.86
  const band = new T.Mesh(
    new T.CylinderGeometry(0.367, 0.367, 0.13, 32),
    new T.MeshStandardMaterial({ color: 0x244581 }),
  )
  band.position.y = 1.24
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.43, 32),
    new T.MeshBasicMaterial({ color: 0x344b69, transparent: true, opacity: 0.29 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.022
  // 등 쪽에 가방을 붙여 카메라가 돌아갈 때 이동 방향을 구별한다.
  const pack = new T.Mesh(
    new T.BoxGeometry(0.43, 0.5, 0.18),
    new T.MeshStandardMaterial({ color: 0x2853a1 }),
  )
  pack.position.set(0, 0.82, 0.35)
  const trim = new T.Mesh(
    new T.BoxGeometry(0.32, 0.064, 0.016),
    new T.MeshBasicMaterial({ color: 0xc9eaff }),
  )
  trim.position.set(0, 0.9, 0.446)
  const visor = new T.Mesh(
    new T.SphereGeometry(1, 20, 12),
    new T.MeshStandardMaterial({ color: 0x173768 }),
  )
  visor.scale.set(0.28, 0.116, 0.122)
  visor.position.set(0, 1.27, -0.302)
  person.add(capsule, band, pack, trim, visor)
  // 가까운 기둥과 먼 기둥의 크기 비율로 거리와 화각의 차이를 본다.
  const posts = new T.InstancedMesh(new T.BoxGeometry(0.48, 1, 0.48), new T.MeshStandardMaterial(), 49)
  for (let i = 0; i < 49; i++) {
    const height = i % 2 ? 2.1 : 3.3
    const matrix = new T.Matrix4().makeScale(1, height, 1)
    matrix.setPosition(((i % 7) - 3) * 16 + 3.8, height / 2, (Math.floor(i / 7) - 3) * 16 - 6)
    posts.setMatrixAt(i, matrix)
    posts.setColorAt(i, new T.Color(i % 2 ? 0x6191eb : 0x4b70c1))
  }
  const markers = new T.Group()
  markers.add(posts)
  scene.add(markers, shadow)
  const sun = new T.DirectionalLight(0xfff8df, 2.5)
  sun.position.set(-4, 7, 2)
  scene.add(ground, start, person, sun, new T.HemisphereLight(0xffffff, 0xaecef6, 1.7))
  return {
    scene,
    camera,
    person,
    ground,
    shadow,
    markers,
    dispose() {
      posts.dispose()
      cones.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      scene.clear()
    },
  }
}

export function startField(
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  report: (r: ReturnType<typeof emptyReading>) => void,
) {
  const field = makeField()
  const { camera, person, ground, shadow, markers, scene } = field
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', '이동 실험 3D 화면')
  canvas.tabIndex = 0
  host.append(canvas)
  const config = settings(),
    motion = initialMotion(),
    rig = initialRig()
  const keyboard = new Set<Key>(),
    pad = new Map<number, Key>(),
    input = new Set<Key>()
  let lastDraw: number | null = null,
    lastReport = 0,
    ms = 0,
    paused = false
  let mode: PointerMode = 'drag'
  let trialStart: number | null = null,
    settledMs: number | null = null
  let elapsed = 0,
    nextDraw = 0
  const error = () => Math.abs(angleDelta(rig.yaw, config.yaw))

  const rigPoint = new T.Vector3()
  function publish() {
    const { x, z, distance, dropped, jumps } = motion
    report({
      x,
      z,
      distance,
      dropped,
      jumps,
      ms,
      keys: [...input],
      config: { ...config },
      mode,
      yaw: rig.yaw,
      error: error(),
      lag: person.position.distanceTo(rigPoint.set(rig.x, rig.y, rig.z)),
      settledMs,
      measuring: trialStart !== null,
    })
  }
  function syncKeys() {
    input.clear()
    keyboard.forEach((k) => input.add(k))
    pad.forEach((k) => input.add(k))
    publish()
  }
  function clear() {
    keyboard.clear()
    pad.clear()
    motion.jumpPending = false
    controls.release()
    syncKeys()
  }
  function draw(dt = 0) {
    const displayed = displayPosition(motion)
    const { x, y, z } = displayed
    person.position.set(x, y, z)
    if (motion.x !== motion.prevX || motion.z !== motion.prevZ)
      person.rotation.y = Math.atan2(motion.prevX - motion.x, motion.prevZ - motion.z)
    shadow.position.set(x, 0.022, z)
    shadow.scale.setScalar(1 / (1 + 0.25 * y))
    ground.position.set(10 * Math.round(x / 10), 0, 10 * Math.round(z / 10))
    markers.position.set(16 * Math.round(x / 16), 0, 16 * Math.round(z / 16))
    follow(rig, displayed, config, dt)
    placeCamera(camera, rig, config.fov)
    renderer.render(scene, camera)
  }
  const loop = new FrameLoop((dt, now) => {
    // 입력은 목표 각도가 아니라 직전에 실제로 보여 준 카메라를 기준으로 해석한다.
    advance(motion, dt, input, config.speed, rig.yaw)
    elapsed += dt
    if (lastDraw === null || !config.limit || now + 0.5 >= nextDraw) {
      // 이전 호출이 조금 늦어져도 그 지연이 매 프레임 누적되지 않게 예정 시각을 기준으로 삼는다.
      if (config.limit) {
        const interval = 1000 / config.limit
        nextDraw = nextDraw === 0 || now - nextDraw >= interval ? now + interval : nextDraw + interval
      }
      ms = lastDraw === null ? 0 : now - lastDraw
      lastDraw = now
      // 버튼을 누르기 전에 이미 지난 시간은 첫 측정 프레임에서 제외한다.
      draw(trialStart === null ? elapsed : Math.min(elapsed, Math.max(0, now - trialStart) / 1000))
      elapsed = 0
      if (trialStart !== null && error() <= 1) {
        settledMs = Math.round(now - trialStart)
        trialStart = null
        publish()
      }
    }
    if (now - lastReport >= 250) {
      publish()
      lastReport = now
    }
  })
  function resize() {
    const width = host.clientWidth,
      height = host.clientHeight
    if (!(width && height)) return
    renderer.setDrawingBufferSize(width, height, Math.min(devicePixelRatio, 2))
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  resize()
  const events = new AbortController()
  const opts = { signal: events.signal }

  function cancelTrial() {
    trialStart = null
    settledMs = null
  }
  function configure(next: Partial<ReturnType<typeof settings>>, immediate = true) {
    if (
      next.yaw !== undefined ||
      next.timed !== undefined ||
      next.rate !== undefined ||
      next.limit !== undefined
    )
      cancelTrial()
    if (next.limit !== undefined) nextDraw = 0
    Object.assign(config, next)
    if (paused) {
      Object.assign(rig, { yaw: config.yaw, pitch: config.pitch, radius: config.radius })
      draw()
    }
    if (immediate || paused) publish()
  }
  const controls = bindOrbitInput(canvas, {
    rotate(dx, dy) {
      configure(
        { yaw: wrap(config.yaw - dx * 0.24), pitch: T.MathUtils.clamp(config.pitch + dy * 0.2, -5, 70) },
        false,
      )
    },
    zoom(delta) {
      configure({ radius: T.MathUtils.clamp(config.radius * Math.exp(delta * 0.0015), 1, 10) }, false)
    },
    change(next) {
      mode = next
      publish()
    },
  })

  function jump() {
    if (!paused && !document.hidden) requestJump(motion)
  }
  function key(e: KeyboardEvent) {
    if (e.type === 'keydown' && (paused || document.hidden || e.ctrlKey || e.metaKey || e.altKey)) return
    if (e.code === 'Space') {
      if (
        e.type === 'keydown' &&
        !(e.target as HTMLElement | null)?.closest?.('button,input,a,summary')
      ) {
        e.preventDefault()
        if (!e.repeat) jump()
      }
      return
    }
    if (!/^Key[WASD]$/.test(e.code) || e.repeat) return
    const k = e.code.slice(3) as Key
    if (e.type === 'keydown') keyboard.add(k)
    else keyboard.delete(k)
    syncKeys()
  }
  function visibility() {
    if (paused || document.hidden) {
      loop.stop()
      lastDraw = null
      nextDraw = ms = elapsed = 0
      if (trialStart !== null) cancelTrial()
      motion.remainder = 0
      motion.prevX = motion.x
      motion.prevY = motion.y
      motion.prevZ = motion.z
      if (!document.hidden) draw()
      clear()
    } else loop.start()
  }
  window.addEventListener('keydown', key, opts)
  window.addEventListener('keyup', key, opts)
  window.addEventListener('blur', clear, opts)
  document.addEventListener('visibilitychange', visibility, opts)
  visibility()
  return {
    configure,
    jump,
    toggleLock() {
      if (paused) return
      canvas.focus({ preventScroll: true })
      controls.toggle()
    },
    turn() {
      if (paused || document.hidden) return
      // 진행 중인 회전도 현재 표시된 각도에서 정확히 90°를 더한다.
      config.yaw = wrap(rig.yaw + 90)
      trialStart = performance.now()
      settledMs = null
      elapsed = 0
      publish()
    },
    pause(value: boolean) {
      paused = value
      visibility()
    },
    press(pointer: number, k?: Key) {
      if (k && !paused) pad.set(pointer, k)
      else pad.delete(pointer)
      syncKeys()
    },
    reset() {
      Object.assign(motion, initialMotion())
      Object.assign(config, settings())
      Object.assign(rig, initialRig())
      mode = 'drag'
      person.rotation.y = 0
      lastDraw = null
      nextDraw = ms = elapsed = 0
      cancelTrial()
      draw()
      clear()
    },
    dispose() {
      loop.stop()
      events.abort()
      controls.dispose()
      size.disconnect()
      field.dispose()
      canvas.removeAttribute('tabindex')
      canvas.remove()
    },
  }
}
