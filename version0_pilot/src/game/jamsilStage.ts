import * as T from 'three'
import { FrameLoop } from '../engine/FrameLoop'
import { makeModel } from '../engine/model'
import { map } from '../engine/geography'
import { skin } from '../systems/Walker'
import { WalkControls } from '../systems/movement/controls'
import { bindOrbitInput } from '../systems/movement/orbitInput'
import type { Avatar } from '../systems/animation/avatar'
import { blocked, deckHeight, destinations, JamsilWalk } from './jamsil'

export type Position = { x: number; z: number; yaw: number; distance: number; motion: ReturnType<Avatar['clip']> }

export function startJamsil(renderer: T.WebGLRenderer, host: HTMLElement, avatar: Avatar,
  show: (p: Position) => void) {
  const walk = new JamsilWalk()
  const controls = new WalkControls()
  const model = makeModel(false, true)
  model.group.scale.setScalar(map.unitMeters)
  const scene = new T.Scene()
  scene.background = new T.Color(0xc7e6fb)
  scene.fog = new T.Fog(0xc7e6fb, 300, 1850)
  const camera = new T.PerspectiveCamera(64, 1, 0.06, 2400)
  const shadow = new T.Mesh(new T.CircleGeometry(0.46, 28),
    new T.MeshBasicMaterial({ color: 0x183660, transparent: true, opacity: 0.3 }))
  shadow.rotation.x = -Math.PI / 2
  scene.add(model.group, avatar.root, shadow)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '잠실 보행 · WASD 이동, Shift 달리기, 드래그 회전')
  host.append(canvas)

  let yaw = 0, pitch = 8, distance = 5, last = -Infinity
  const animate = (moved: number) => avatar.step(moved, true)
  const draw = (seconds: number, now: number) => {
    const dir = controls.vector(yaw)
    walk.advance(seconds, dir, animate)
    if (dir.lengthSq()) avatar.root.rotation.y = Math.atan2(-dir.x, -dir.z)
    const { x, z } = walk
    const y = deckHeight(x, z)
    avatar.root.position.set(x, y + skin + 0.08, z)
    shadow.position.set(x, y + 0.105, z)
    shadow.rotation.x = -Math.PI / 2 - Math.atan(deckHeight(x, z + 0.5) - deckHeight(x, z - 0.5))
    const a = T.MathUtils.degToRad(yaw), b = T.MathUtils.degToRad(pitch)
    const dx = Math.sin(a) * Math.cos(b), dz = Math.cos(a) * Math.cos(b)
    // 벽 뒤로 카메라가 넘어갈 때 캐릭터 쪽으로 당긴다.
    let r = distance
    for (let i = 0.2; i <= distance; i += 0.2) {
      if (blocked(x + dx * i, z + dz * i)) { r = Math.max(0.1, i - 0.2); break }
    }
    avatar.root.visible = r > 0.8
    camera.position.set(x + dx * r, Math.max(y + 1.55 + Math.sin(b) * r,
      deckHeight(x + dx * r, z + dz * r) + 0.24), z + dz * r)
    // 상향 회전 시 카메라를 지면 위에 두고 시선을 올려 타워 꼭대기까지 보이게 한다.
    camera.lookAt(x, camera.position.y - Math.sin(b) * r, z)
    renderer.render(scene, camera)
    if (now - last > 100) {
      last = now
      show({ x, z, yaw, distance: walk.distance, motion: avatar.clip() })
    }
  }
  const loop = new FrameLoop(draw)
  const orbit = bindOrbitInput(canvas, {
    rotate(dx, dy) {
      yaw -= dx * 0.28
      pitch = T.MathUtils.clamp(pitch + dy * 0.2, -27, 68)
    },
    zoom(delta) { distance = T.MathUtils.clamp(distance + delta * 0.005, 3.6, 12) },
    change() {},
  })
  function go(index: number) {
    controls.clear()
    walk.go(index)
    yaw = destinations[index].yaw
    pitch = index === 0 ? -4 : 8
    distance = 5
    avatar.root.rotation.y = T.MathUtils.degToRad(yaw)
    last = -Infinity
  }
  const events = new AbortController()
  const opts = { signal: events.signal }
  function key(e: KeyboardEvent) {
    if (!loop.running || e.repeat || (e.type === 'keydown' && (e.altKey || e.ctrlKey || e.metaKey))) return
    controls.key(e.code, e.type === 'keydown')
  }
  let paused = false
  function visibility() {
    if (paused || document.hidden) {
      loop.stop()
      controls.clear()
      orbit.release()
    } else loop.start()
  }
  window.addEventListener('keydown', key, opts)
  window.addEventListener('keyup', key, opts)
  window.addEventListener('blur', controls.clear, opts)
  document.addEventListener('visibilitychange', visibility, opts)
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host
    if (!(w && h)) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  })
  resize.observe(host)
  go(0)
  visibility()
  return {
    controls, go,
    pause(v: boolean) { paused = v; visibility() },
    dispose() {
      loop.stop()
      resize.disconnect()
      events.abort()
      orbit.dispose()
      avatar.dispose()
      model.dispose()
      shadow.geometry.dispose()
      shadow.material.dispose()
      canvas.removeAttribute('tabindex')
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
