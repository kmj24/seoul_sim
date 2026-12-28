import * as T from 'three'
import { FrameLoop } from '../engine/FrameLoop'
import { constrainCamera } from '../systems/Walker'
import { initPhysics } from '../systems/physics/physics'
import { WalkControls } from '../systems/movement/controls'
import { bindOrbitInput } from '../systems/movement/orbitInput'
import { slots } from '../systems/animation/profile'
import { landscape } from '../world/landscape'
import { Area } from '../world/area'
import { distantTrees, dress } from '../world/dressing'
import { fixedSolids, outerGap, ParkWalker, spawn, startPoint, type HostId } from '../world/site'
import { ground, type Terrain } from '../world/terrain'
import { locate } from '../world/zones'
import { loadAvatar, showAvatar } from './avatar'
import { advanceCourse, makeLap, south, type Turn } from './course'
import { createMarker } from './marker'
import { Lookout, spotIds, spots, towerYaw, type Prompt, type SpotId } from './lookout'
import { createLookout, frameTower } from './lookoutView'
import { accept, cancel, current, emptyJournal, looked, looking, observed, stepQuest } from './quest'
import { hostIds, HostRange } from './host'
import { createHost } from './hostView'
import { WalkAlbum, captureFrame } from './album'
import { openSave, SaveConflict } from './save'
import { WalkSound } from './sound'

export const initial = {
  ...spawn,
  prompt: 'away' as Prompt,
  // 지금 서 있거나 마지막으로 들른 전망 지점
  spot: 'lake' as SpotId,
  visited: [] as SpotId[],
  // 지금 말을 걸 수 있는 안내원
  host: null as HostId | null,
  track: south,
  next: -1,
  journal: emptyJournal,
  motion: '대기',
  meters: 0,
  edge: false,
  held: false,
  saved: '불러오는 중',
  saveError: '',
  tile: '1-1',
}
export type Stats = typeof initial

// 가장 높이 올려다볼 수 있는 각도
const lookUp = -58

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
    await initPhysics()
    signal.throwIfAborted()
    const world = new ParkWalker(fixedSolids(mode), startPoint(mode), mode)
    clean.push(() => world.dispose())
    const scene = new T.Scene()
    clean.push(() => release(scene))
    const distant = distantTrees(scene, mode)
    const area = new Area(world, (zone) => {
      const undress = dress(scene, zone, mode)
      const far = distant.get(zone)
      if (far) far.visible = false
      return () => {
        undress()
        if (far) far.visible = true
      }
    })
    clean.push(() => area.dispose())
    const save = await openSave(world.live, mode, (p) => area.load(p, signal))
    clean.push(save.close)
    signal.throwIfAborted()
    world.start(save.point)
    const avatar = await loadAvatar(signal)
    clean.push(avatar.dispose)
    signal.throwIfAborted()

    const marker = mode === 'flat' ? createMarker(scene) : null
    const hosts = mode === 'flat' ? hostIds.map((id) => ({ id, draw: createHost(scene, id) })) : []
    const range = new HostRange()
    const sound = new WalkSound()
    clean.push(() => sound.dispose())
    let journal = save.journal
    // 감상을 마치고 걷던 중이면 전망 안내를 다시 띄우지 않는다.
    const lookouts = (mode === 'flat' ? spotIds : []).map((id) => ({
      id,
      state: new Lookout(looked(journal, id), spots[id]),
      draw: createLookout(scene, spots[id]),
    }))
    let spot: SpotId = 'lake'
    // 전망 지점은 서로 멀어 한 번에 한 곳만 가까이 있다.
    function survey(): Prompt {
      let prompt: Prompt = 'away'
      for (const { id, state } of lookouts) {
        const seen = state.update(world.foot, yaw, pitch, world.grounded, looking(journal, id))
        if (seen !== 'away') [prompt, spot] = [seen, id]
      }
      return prompt
    }
    const towerCamera = new T.PerspectiveCamera(40, 1, 0.06, 1700)
    let sceneMode: 'talk' | 'view' | null = null
    let partner: HostId | null = null
    let track = south,
      next = -1
    const animate = landscape(scene, mode)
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
    // 시선 맞추기 전의 높이. 다시 걸으면 돌아가서 하늘만 보며 걷지 않게 한다.
    let level: number | null = null
    let meters = 0,
      time = 0,
      lastReport = -Infinity,
      paused = false
    let status = save.available ? '자동 저장' : '임시 저장'
    let saveError = save.available ? '' : '저장소 접근을 허용하고 다시 시도하세요.'
    let conflict = false
    let previous = save.point,
      previousJournal = journal,
      revision = 0
    avatar.root.rotation.y = T.MathUtils.degToRad(yaw)
    world.onStep = (d, g) => {
      next = advanceCourse(next, world.foot, g, track)
      const progressed = stepQuest(journal, world.foot, g)
      if (progressed !== journal) {
        journal = progressed
        flush()
        lastReport = -Infinity
      }
      meters += d
      const footfall = avatar.step(d, g)
      if (footfall) sound.step(footfall)
    }

    function flush(manual = false) {
      if (conflict || (!manual && status === '임시 저장')) return
      const point = { ...world.checkpoint, yaw }
      if (
        !manual &&
        previousJournal === journal &&
        Math.hypot(point.x - previous.x, point.z - previous.z) < 0.01 &&
        Math.abs(point.yaw - previous.yaw) < 0.05
      )
        return
      previous = point
      previousJournal = journal
      const stamp = ++revision
      status = '저장 중'
      function settled(message: string, error?: unknown) {
        if (stamp !== revision || signal.aborted) return
        status = message
        conflict = error instanceof SaveConflict
        saveError = conflict ? '다른 탭에서 기록이 바뀌었습니다. 새로고침하면 이 탭의 미저장 변경은 사라집니다.'
          : error instanceof DOMException && error.name === 'QuotaExceededError'
            ? '저장 공간이 부족합니다. 공간을 확보하고 다시 시도하세요.'
            : error ? '저장소 접근을 확인하고 다시 시도하세요.' : ''
        lastReport = -Infinity
        if (paused && !document.hidden) draw(0, performance.now())
      }
      save.save(point, journal).then(
        () => settled('저장 완료'),
        error => settled('임시 저장', error),
      )
    }
    // 부하 측정 페이지에서만 80ms HUD 갱신과 독립적으로 표시 좌표를 관찰한다.
    const frameProbe = (window as Window & {
      __seoulLoadFrame?: (x: number, z: number) => void
    }).__seoulLoadFrame
    function draw(seconds: number, now: number) {
      const dir = controls.vector(yaw)
      world.advance(seconds, dir)
      area.follow(world.foot, seconds)
      time += seconds
      const foot = world.display()
      avatar.root.position.copy(foot)
      avatar.root.position.y += 0.056
      if (dir.lengthSq()) avatar.root.rotation.y = Math.atan2(-dir.x, -dir.z)
      shadow.position.set(foot.x, ground(mode, foot.z) + 0.063, foot.z)
      shadow.rotation.x =
        -Math.PI / 2 - Math.atan((ground(mode, foot.z + 0.4) - ground(mode, foot.z - 0.4)) / 0.8)
      if (level !== null && dir.lengthSq()) {
        pitch += (level - pitch) * -Math.expm1(-7 * seconds)
        if (Math.abs(level - pitch) < 0.5) level = null
      }
      const cam = constrainCamera(world, foot, yaw, pitch, zoom, true, distance, seconds)
      distance = cam.distance
      camera.position.copy(cam.position)
      camera.position.y = Math.max(camera.position.y, ground(mode, camera.position.z) + 0.34)
      camera.lookAt(foot.x, Math.max(cam.origin.y, camera.position.y - distance * cam.dir.y), foot.z)
      const prompt = survey()
      const talking = sceneMode === 'talk'
      const viewing = sceneMode === 'view'
      const near = hosts.length ? range.update(world.foot, world.grounded) : null
      const short = canvas.clientHeight <= 500 && camera.aspect > 1
      let portrait: T.PerspectiveCamera | undefined
      for (const { id, draw } of hosts)
        portrait = draw(camera, foot, time, talking && id === partner, short) ?? portrait
      const cinematic = viewing || talking
      avatar.root.visible = !cinematic && showAvatar(distance, pitch)
      shadow.visible = !cinematic && world.grounded
      // 의뢰 중에는 의뢰의 코스를 안내한다. 걷던 코스는 의뢰가 끝나면 이어진다.
      const doing = current(journal)
      const target = doing ? doing.next : next
      const shown = doing ? doing.quest.track : track
      const showGoldOnly = doing?.step.kind === 'look' && (target === doing.step.at || (prompt !== 'away' && spot === doing.step.spot))
      marker?.(shown, cinematic || showGoldOnly ? -1 : target, time)
      for (const { id, draw } of lookouts) draw(camera, time, prompt !== 'away' && id === spot, cinematic)
      if (viewing) frameTower(towerCamera, camera.aspect, spot)
      animate(time, viewing ? towerCamera.position : foot)
      renderer.render(scene, viewing ? towerCamera : (portrait ?? camera))
      frameProbe?.(foot.x, foot.z)
      if (now - lastReport >= 80) {
        lastReport = now
        sound.move(foot)
        const { column, row } = locate(world.foot)
        report({
          x: foot.x,
          z: foot.z,
          yaw,
          meters,
          track: shown,
          next: target,
          journal,
          prompt,
          host: near,
          spot,
          visited: lookouts.filter(({ state }) => state.visited).map(({ id }) => id),
          edge: outerGap(foot) < 1.5,
          held: area.held(foot),
          tile: `${column + 1}-${row + 1}`,
          motion: slots[avatar.clip()],
          saved: status,
          saveError,
        })
      }
    }
    const loop = new FrameLoop(draw)
    const orbit = bindOrbitInput(canvas, {
      rotate(dx, dy) {
        if (!loop.running) return
        yaw = (yaw - dx * 0.24) % 360
        pitch = T.MathUtils.clamp(pitch + dy * 0.19, lookUp, 60)
        // 옆으로 돌리는 것만으로는 취소하지 않는다. 직접 시선을 내렸으면 그 높이를 따른다.
        if (level !== null && pitch >= level) level = null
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
    window.addEventListener('pagehide', () => flush(), opts)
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
      retrySave: () => flush(true),
      get conflict() { return conflict },
      doneOnLoad: save.journal.done,
      dispose,
      jump: () => {
        if (loop.running) world.jump()
      },
      aimTower() {
        if (!loop.running) return
        const state = survey()
        if (state !== 'left' && state !== 'right' && state !== 'up') return
        yaw = towerYaw(world.foot)
        level ??= pitch
        pitch = spots[spot].aim
        lastReport = -Infinity
      },
      // 말을 건 안내원을 돌려준다. 화면이 알고 있는 안내원은 한 박자 늦을 수 있다.
      interact(): HostId | 'view' | null {
        if (!loop.running || document.hidden) return null
        const near = hosts.length ? range.update(world.foot, world.grounded) : null
        if (near) {
          partner = near
          paused = true
          visibility()
          return near
        }
        const seen = lookouts.find(({ id, state }) =>
          state.observe(true, world.foot, yaw, pitch, world.grounded, looking(journal, id)),
        )
        if (!seen) return null
        spot = seen.id
        journal = observed(journal, spot)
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
      // 의뢰 id를 주면 수락하고 null이면 진행 중인 의뢰를 취소한다.
      changeQuest(id: string | null) {
        if (!marker || !paused || sceneMode) return
        journal = id ? accept(journal, id, world.foot) : cancel(journal)
        flush()
        lastReport = -Infinity
        draw(0, performance.now())
      },
      // 값이 없으면 안내를 끝낸다.
      guide(pick: 'south' | Turn | null) {
        if (!marker || journal.active) return
        track = pick === null || pick === 'south' ? south : makeLap(world.foot, pick)
        next = pick && track.stops.length ? advanceCourse(0, world.foot, world.grounded, track) : -1
        lastReport = -Infinity
        draw(0, performance.now())
      },
      reset() {
        for (const l of lookouts) l.state = new Lookout(false, spots[l.id])
        journal = cancel(journal)
        track = south
        next = -1
        controls.clear()
        world.reset()
        area.follow(world.foot, 0)
        level = null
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
