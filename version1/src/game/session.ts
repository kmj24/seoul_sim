import * as T from 'three'
import { FrameLoop } from '../engine/FrameLoop'
import { constrainCamera } from '../systems/Walker'
import { initPhysics } from '../systems/physics/physics'
import { WalkControls } from '../systems/movement/controls'
import { bindOrbitInput } from '../systems/movement/orbitInput'
import { slots } from '../systems/animation/profile'
import { landscape } from '../world/landscape'
import { blocks, loadSite, ParkWalker, spawn, startPoint } from '../world/site'
import { ground, type Terrain } from '../world/terrain'
import { locate } from '../world/zones'
import { loadAvatar } from './avatar'
import { advanceCourse, course } from './course'
import { createMarker } from './marker'
import { Lookout, towerYaw, type Prompt } from './lookout'
import { createLookout, frameTower } from './lookoutView'
import { accept, active, cancel, newQuest, observed, stepQuest, viewIndex, type Quest } from './quest'
import { HostRange } from './host'
import { createHost } from './hostView'
import { WalkAlbum, captureFrame } from './album'
import { openSave } from './save'
import { WalkSound } from './sound'

export const initial = {
  ...spawn,
  prompt: 'away' as Prompt,
  visited: false,
  canTalk: false,
  next: -1,
  quest: newQuest as Quest,
  motion: '대기',
  meters: 0,
  edge: false,
  saved: '불러오는 중',
  tile: 1,
}
export type Stats = typeof initial

// 장면이 공유한 자원은 한 번만 반환한다. 누리의 스킨과 믹서는 별도로 정리한다.
function release(scene: T.Scene) {
  const items = new Set<{ dispose(): void }>()
  scene.traverse((node) => {
    if (node instanceof T.Mesh) {
      items.add(node.geometry)
      const materials: T.Material[] = Array.isArray(node.material) ? node.material : [node.material]
      for (const material of materials) {
        items.add(material)
        if ('map' in material && material.map instanceof T.Texture) items.add(material.map)
      }
    }
    if (node instanceof T.DirectionalLight) items.add(node)
  })
  items.forEach((resource) => resource.dispose())
  scene.clear()
}

export async function start(
  renderer: T.WebGLRenderer,
  signal: AbortSignal,
  report: (s: Stats) => void,
  mode: Terrain,
) {
  const clean: (() => void)[] = []
  const dispose = () => {
    while (clean.length) clean.pop()!()
  }
  try {
    const site = await loadSite(signal)
    clean.push(site.dispose)
    await initPhysics()
    signal.throwIfAborted()
    const solids = blocks(site.tiles, mode)
    const save = await openSave(solids, mode)
    clean.push(save.close)
    signal.throwIfAborted()
    const avatar = await loadAvatar(signal)
    clean.push(avatar.dispose)
    signal.throwIfAborted()

    const world = new ParkWalker(solids, save.point, mode)
    clean.push(() => world.dispose())
    const scene = new T.Scene()
    clean.push(() => release(scene))
    const marker = mode === 'flat' ? createMarker(scene) : null
    const lookoutMarker = mode === 'flat' ? createLookout(scene) : null
    const host = mode === 'flat' ? createHost(scene) : null
    const range = new HostRange()
    const sound = new WalkSound()
    clean.push(() => sound.dispose())
    let quest = save.quest
    let lookout = new Lookout(quest.phase === 'walk')
    const towerCamera = new T.PerspectiveCamera(40, 1, 0.06, 1700)
    let sceneMode: 'talk' | 'view' | null = null
    let next = -1
    const animate = landscape(scene, site.tiles, mode)
    scene.add(avatar.root)
    clean.push(() => scene.remove(avatar.root))
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.43, 24),
      new T.MeshBasicMaterial({
        color: 0x343743,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow)
    const camera = new T.PerspectiveCamera(60, 1, 0.06, 1700)
    const canvas = renderer.domElement
    const controls = new WalkControls()
    let yaw = save.point.yaw,
      pitch = 5,
      zoom = 5.65,
      distance = zoom
    let meters = 0,
      time = 0,
      lastReport = -Infinity,
      paused = false
    let status = save.available ? '자동 저장' : '임시 저장'
    let previous = save.point,
      previousQuest = quest,
      revision = 0
    avatar.root.rotation.y = T.MathUtils.degToRad(yaw)
    world.onStep = (d, g) => {
      next = advanceCourse(next, world.foot, g)
      const progressed = stepQuest(quest, world.foot, g)
      if (progressed !== quest) {
        quest = progressed
        flush()
        lastReport = -Infinity
      }
      meters += d
      const footfall = avatar.step(d, g)
      if (footfall) sound.step(footfall)
    }

    function flush() {
      const point = { ...world.checkpoint, yaw }
      if (
        status !== '임시 저장' &&
        previousQuest === quest &&
        Math.hypot(point.x - previous.x, point.z - previous.z) < 0.01 &&
        Math.abs(point.yaw - previous.yaw) < 0.05
      )
        return
      previous = point
      previousQuest = quest
      const stamp = ++revision
      if (status !== '임시 저장') status = '저장 중'
      function settled(message: string) {
        if (stamp !== revision || signal.aborted) return
        status = message
        lastReport = -Infinity
        if (paused && !document.hidden) draw(0, performance.now())
      }
      save.save(point, quest).then(
        () => settled('저장 완료'),
        () => settled('임시 저장'),
      )
    }
    function draw(seconds: number, now: number) {
      const dir = controls.vector(yaw)
      world.advance(seconds, dir)
      time += seconds
      const foot = world.display()
      avatar.root.position.copy(foot)
      avatar.root.position.y += 0.056
      if (dir.lengthSq()) avatar.root.rotation.y = Math.atan2(-dir.x, -dir.z)
      shadow.position.set(foot.x, ground(mode, foot.z) + 0.063, foot.z)
      shadow.rotation.x =
        -Math.PI / 2 - Math.atan((ground(mode, foot.z + 0.4) - ground(mode, foot.z - 0.4)) / 0.8)
      const cam = constrainCamera(world, foot, yaw, pitch, zoom, true, distance, seconds)
      distance = cam.distance
      camera.position.copy(cam.position)
      camera.position.y = Math.max(camera.position.y, ground(mode, camera.position.z) + 0.34)
      camera.lookAt(foot.x, Math.max(cam.origin.y, camera.position.y - distance * cam.dir.y), foot.z)
      const prompt = lookoutMarker
        ? lookout.update(world.foot, yaw, pitch, world.grounded, quest.phase === 'view')
        : 'away'
      const talking = sceneMode === 'talk'
      const viewing = sceneMode === 'view'
      const canTalk = !!host && range.update(world.foot, world.grounded)
      const portrait = host?.(camera, foot, time, talking, canvas.clientHeight <= 500 && camera.aspect > 1)
      const cinematic = viewing || talking
      avatar.root.visible = !cinematic && distance > 0.8
      shadow.visible = !cinematic && world.grounded
      const target = active(quest) ? quest.next : next
      const showGoldOnly = quest.phase === 'view' && (target === viewIndex || prompt !== 'away')
      marker?.(cinematic || showGoldOnly ? -1 : target, time)
      lookoutMarker?.(camera, time, prompt !== 'away', cinematic)
      if (viewing) frameTower(towerCamera, camera.aspect)
      animate(time)
      renderer.render(scene, viewing ? towerCamera : (portrait ?? camera))
      if (now - lastReport >= 80) {
        lastReport = now
        sound.move(foot)
        const { column, row } = locate(world.foot)
        const edge = Math.max(Math.abs(foot.x), Math.abs(foot.z)) > 48.5
        report({
          x: foot.x,
          z: foot.z,
          yaw,
          meters,
          next: target,
          quest,
          prompt,
          canTalk,
          visited: lookout.visited,
          edge,
          tile: 1 + column + row * 2,
          motion: slots[avatar.clip()],
          saved: status,
        })
      }
    }
    const loop = new FrameLoop(draw)
    const orbit = bindOrbitInput(canvas, {
      rotate(dx, dy) {
        if (!loop.running) return
        yaw = (yaw - dx * 0.24) % 360
        pitch = T.MathUtils.clamp(pitch + dy * 0.19, -26, 60)
      },
      zoom(delta) {
        if (loop.running) zoom = T.MathUtils.clamp(zoom + delta * 0.004, 3.8, 10)
      },
      change() {},
    })
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    function key(e: KeyboardEvent) {
      if (!loop.running || e.repeat || (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey))) return
      if (
        e.type === 'keydown' &&
        e.code === 'Space' &&
        !(e.target as HTMLElement)?.closest?.('button, a, input')
      ) {
        e.preventDefault()
        world.jump()
      }
      controls.key(e.code, e.type === 'keydown')
    }
    function visibility() {
      if (document.hidden || paused) {
        loop.stop()
        orbit.release()
        controls.clear()
        world.suspend()
        flush()
      } else loop.start()
      // 전망에서는 걸음이 멈춰도 물소리를 계속 듣는다.
      sound.play(!document.hidden && (!paused || sceneMode === 'view'))
    }
    function resize() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = w < h ? 70 : 60
      camera.updateProjectionMatrix()
      if (!loop.running) draw(0, performance.now())
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    window.addEventListener('keydown', key, opts)
    window.addEventListener('keyup', key, opts)
    window.addEventListener('blur', controls.clear, opts)
    window.addEventListener('pagehide', flush, opts)
    document.addEventListener('visibilitychange', visibility, opts)
    // 이동 키와 화면 버튼을 포함한 모든 입력이 소리를 켤 수 있다.
    for (const type of ['keydown', 'pointerup', 'click'])
      window.addEventListener(type, sound.unlock, { ...opts, capture: true })
    const timer = window.setInterval(() => {
      if (loop.running) flush()
    }, 1200)
    clean.push(() => {
      clearInterval(timer)
      loop.stop()
      controller.abort()
      observer.disconnect()
      orbit.dispose()
      flush()
    })
    resize()
    visibility()
    return {
      controls,
      sound,
      album:
        save.photos &&
        new WalkAlbum(save.photos, () => {
          if (
            sceneMode !== 'view' ||
            !paused ||
            document.hidden ||
            signal.aborted ||
            renderer.getContext().isContextLost()
          )
            throw Error('전망 감상 중에만 촬영할 수 있습니다.')
          // 정지된 전망을 촬영 순간에 한 번 더 그린다. preserveDrawingBuffer는 필요 없다.
          renderer.render(scene, towerCamera)
          return captureFrame(canvas)
        }),
      completedOnLoad: save.quest.phase === 'complete',
      dispose,
      tiles: site.tiles,
      jump: () => {
        if (loop.running) world.jump()
      },
      aimTower() {
        if (!lookoutMarker || !loop.running) return
        const state = lookout.update(world.foot, yaw, pitch, world.grounded, quest.phase === 'view')
        if (state !== 'left' && state !== 'right' && state !== 'up') return
        yaw = towerYaw(world.foot)
        pitch = 0
        lastReport = -Infinity
      },
      interact(): 'talk' | 'view' | null {
        if (!loop.running || document.hidden) return null
        if (host && range.update(world.foot, world.grounded)) {
          paused = true
          visibility()
          return 'talk'
        }
        if (
          !lookoutMarker ||
          !lookout.observe(true, world.foot, yaw, pitch, world.grounded, quest.phase === 'view')
        )
          return null
        quest = observed(quest)
        // React의 모달 반영을 기다리지 않고 입력과 이동을 즉시 멈춘다.
        paused = true
        visibility()
        return 'view'
      },
      pause(value: boolean, mode: 'view' | 'talk' | null) {
        const changed = sceneMode !== mode
        sceneMode = mode
        paused = value
        visibility()
        if (changed) {
          lastReport = -Infinity
          draw(0, performance.now())
        }
      },
      changeQuest(action: 'accept' | 'cancel') {
        if (!marker || !paused || sceneMode) return
        quest = action === 'accept' ? accept(quest, world.foot) : cancel(quest)
        flush()
        lastReport = -Infinity
        draw(0, performance.now())
      },
      toggleCourse() {
        if (!marker || !course.length || active(quest)) return
        next = next === -1 ? advanceCourse(0, world.foot, world.grounded) : -1
        lastReport = -Infinity
        draw(0, performance.now())
      },
      reset() {
        lookout = new Lookout()
        quest = cancel(quest)
        next = -1
        controls.clear()
        world.reset()
        pitch = 5
        yaw = startPoint(mode).yaw
        distance = zoom = 5.65
        meters = 0
        avatar.root.rotation.y = T.MathUtils.degToRad(yaw)
        lastReport = -Infinity
        flush()
        draw(0, performance.now())
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
export type Session = Awaited<ReturnType<typeof start>>
