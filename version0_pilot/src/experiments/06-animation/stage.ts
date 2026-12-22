import * as T from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { dt } from '../../systems/physics/physics'
import { course, compare, tick, duration, floorAt, type Track } from './path'
import { discard, type Character } from '../../systems/animation/character'
import { studio } from './scene'
import { defaults, type Options } from '../../systems/animation/pivot'

export const views = [
  { title: '입체', angle: 147, pitch: 14 },
  { title: '정면', angle: 180, pitch: 3 },
  { title: '측면', angle: 90, pitch: 4 },
  { title: '계단 위', angle: 117, pitch: 12 },
]
export type Report = ReturnType<ReturnType<typeof studio>['pose']> & {
  view: number
  clip: number
  running: number
  progress: number
  distance: number
  contact: string
  result: ReturnType<typeof compare> | null
}
export function start(
  renderer: T.WebGLRenderer,
  host: HTMLElement,
  initial: Character,
  report: (r: Report) => void,
) {
  let character = initial
  let view = studio(initial.model)
  let mixer: T.AnimationMixer | null = null,
    clip = -1
  const { domElement: canvas, shadowMap } = renderer
  const shadows = shadowMap.enabled
  shadowMap.enabled = true
  canvas.setAttribute('aria-label', '캐릭터의 발 위치와 물리 캡슐')
  host.append(canvas)
  let w = course(),
    options = defaults,
    zoom = 1,
    selected = 0,
    angle = views[0].angle,
    pitch = views[0].pitch
  let running = 0,
    remaining = 0,
    log: Track[] = [],
    result: Report['result'] = null
  let drag: { x: number; y: number; id: number } | null = null
  function draw(publish = true) {
    if (!host.clientWidth || !host.clientHeight) return
    const settings = running
      ? { ...options, model: running === 1, capsule: true, bones: false }
      : options
    const data = view.pose(
      w.foot,
      settings,
      T.MathUtils.degToRad(angle),
      T.MathUtils.degToRad(pitch),
      zoom,
      host.clientWidth / host.clientHeight,
    )
    renderer.render(view.scene, view.camera)
    if (!publish) return
    const surface = w.face?.index ?? Math.round(floorAt(-w.foot.z) / 0.2)
    report({
      ...data,
      clip,
      view: selected,
      running,
      progress: running ? Math.round((log[running - 1].length / duration) * 100) : 0,
      distance: -w.foot.z,
      contact: surface === 4 ? '벽' : surface === 0 ? '평지' : surface + '단',
      result,
    })
  }
  function resize() {
    if (!host.clientWidth) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, host.clientHeight, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const events = new AbortController()
  const { signal } = events
  function resetWorld(stairs = false) {
    w.dispose()
    w = course(stairs)
  }
  function select(i: number) {
    selected = i
    angle = views[i].angle
    pitch = views[i].pitch
    zoom = 1
    resetWorld(i === 3)
    draw()
  }
  // 두 회차 모두 1/60초씩 똑같은 입력을 소비한다. 화면 시간은 2배속 재생에만 쓴다.
  let lastReport = 0
  const loop = new FrameLoop((seconds, now) => {
    if (mixer) {
      mixer.update(Math.min(0.1, seconds))
      draw(false)
      return
    }
    const pass = running
    remaining += Math.min(0.1, seconds) * 2
    while (remaining >= dt && running) {
      remaining -= dt
      const history = log[running - 1]
      history.push(tick(w))
      if (history.length === duration) {
        if (running === 1) {
          running = 2
          resetWorld()
        } else {
          loop.stop()
          result = compare(log[0], log[1])
          running = 0
          log = []
        }
      }
    }
    const publish = running !== pass || now - lastReport >= 100
    if (publish) lastReport = now
    draw(publish)
  })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) loop.stop()
      else if (running || mixer) loop.start()
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (running || !e.isPrimary) return
      canvas.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId || running) return
      angle -= (e.clientX - drag.x) * 0.5
      pitch = T.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.36, 1, 65)
      drag.x = e.clientX
      drag.y = e.clientY
      selected = -1
      draw()
    },
    { signal },
  )
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      drag = null
    },
    { signal },
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (running) return
      e.preventDefault()
      zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.7, 1.45)
      draw()
    },
    { passive: false, signal },
  )
  function stopClip() {
    if (!mixer) return
    loop.stop()
    mixer.stopAllAction()
    mixer.uncacheRoot(character.model)
    mixer = null
    clip = -1
  }
  resize()
  return {
    preview(index: number) {
      if (running) return
      stopClip()
      if (character.animations[index]) {
        mixer = new T.AnimationMixer(character.model)
        mixer.clipAction(character.animations[index]).play()
        clip = index
        loop.start()
      }
      draw()
    },
    replace(next: Character) {
      // 새 장면을 준비해 첫 렌더가 성공할 때까지 이전 모델과 물리 월드를 유지한다.
      let candidate: ReturnType<typeof studio>
      try {
        candidate = studio(next.model)
      } catch (error) {
        discard(next.model)
        throw error
      }
      stopClip()
      const previous = { view, character, result, options }
      view = candidate
      character = next
      result = null
      options = defaults
      try {
        draw()
      } catch (error) {
        view = previous.view
        character = previous.character
        options = previous.options
        result = previous.result
        candidate.dispose()
        draw()
        throw error
      }
      previous.view.dispose()
    },
    set(o: Options) {
      options = o
      draw()
    },
    select,
    compare() {
      stopClip()
      if (running) {
        loop.stop()
        running = 0
        log = []
        select(0)
        return
      }
      result = null
      remaining = 0
      log = [[], []]
      running = 1
      select(2)
      loop.start()
    },
    reset() {
      stopClip()
      result = null
      options = defaults
      select(0)
    },
    dispose() {
      stopClip()
      loop.stop()
      events.abort()
      observer.disconnect()
      w.dispose()
      view.dispose()
      shadowMap.enabled = shadows
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
