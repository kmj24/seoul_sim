import type { WebGLRenderer } from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { dt } from '../../systems/physics/physics'
import { angles, stadium } from './track'
import { Runner, standard, type Gait, type Sample, type Trial } from '../../systems/animation/motion'
import type { Mapping } from '../../systems/animation/profile'
import type { Options } from '../../systems/animation/pivot'
import type { Character } from '../../systems/animation/character'

export type Setup = { file: Character; nuri: boolean; options?: Options; mapping?: Mapping }
export const config = { ...standard, bones: false, capsule: false, angle: angles[0] }
export type Config = typeof config
export function snapshot(r: Runner) {
  return {
    speed: r.speed,
    distance: r.distance,
    state: r.animation.state,
    clip: r.animation.clip,
    weights: { ...r.animation.weights },
    ground: r.grounded,
    up: r.rising,
    height: r.gap,
    phase: r.animation.phase,
    steps: r.steps,
    wall: r.point.z < -23.62 || r.point.z > 3.62,
  }
}
export type Status = ReturnType<typeof snapshot> & {
  gait: Gait
  trial: Trial | null
  paused: boolean
  progress: number
}
export function startMotion(
  renderer: WebGLRenderer,
  host: HTMLElement,
  setup: Setup,
  initial: Config,
  publish: (status: Status) => void,
  save: (sample: Sample) => void,
) {
  const runner = new Runner(setup.file, setup.nuri, setup.options, setup.mapping)
  const view = stadium(runner)
  const canvas = renderer.domElement
  const shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = true
  canvas.setAttribute('aria-label', '수변 트랙에서 캐릭터의 동작과 접지 관찰')
  canvas.tabIndex = -1
  host.append(canvas)
  let option = initial,
    gait: Gait = 'idle',
    trial: Trial | null = null,
    paused = false,
    jump = false,
    accumulator = 0,
    last = -Infinity,
    drag: { x: number; angle: number; id: number } | null = null,
    angle = initial.angle
  const keys = new Set<string>()
  const events = new AbortController(),
    { signal } = events
  function mode(): Gait {
    if (trial) return trial === 'jump' ? 'idle' : trial
    if (keys.has('KeyW') || keys.has('KeyS'))
      return keys.has('ShiftLeft') || keys.has('ShiftRight') ? 'run' : 'walk'
    return gait
  }
  function draw(show = true) {
    if (!host.clientWidth || !host.clientHeight) return
    view.pose(angle, host.clientWidth / host.clientHeight, option.bones, option.capsule)
    renderer.render(view.scene, view.camera)
    if (show)
      publish({
        ...snapshot(runner),
        gait: mode(),
        trial,
        paused,
        progress: trial
          ? Math.min(1, trial === 'jump' ? runner.steps / 75 : runner.distance / 10)
          : 0,
      })
  }
  function resize() {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(host.clientWidth, host.clientHeight, false)
    draw()
  }
  function step() {
    if (trial) {
      const sample = runner.trial(trial, option)
      if (sample) {
        save(sample)
        trial = null
        gait = 'idle'
      }
    } else runner.step(mode(), jump, option, keys.has('KeyS'))
    jump = false
  }
  const loop = new FrameLoop((sec, now) => {
    accumulator += Math.min(0.133, sec)
    let changed = false
    while (accumulator + 1e-9 >= dt) {
      step()
      accumulator -= dt
      changed = true
    }
    if (!changed) return
    const show = now - last >= 65
    if (show) last = now
    draw(show)
  })
  let hidden = false
  function sync() {
    if (document.hidden || paused || hidden) loop.stop()
    else loop.start()
  }
  function clear() {
    keys.clear()
    jump = false
  }
  window.addEventListener('blur', clear, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      clear()
      sync()
    },
    { signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        hidden ||
        trial ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        !['KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight', 'Space'].includes(e.code)
      )
        return
      if (
        e.code === 'Space' &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(':focus-visible')
      )
        return
      if (e.code === 'Space') e.preventDefault()
      if (e.code === 'KeyW' || e.code === 'KeyS') canvas.focus({ preventScroll: true })
      if (e.repeat) return
      if (e.code === 'Space') jump = true
      else {
        if (e.code === 'KeyW' || e.code === 'KeyS') gait = 'idle'
        keys.add(e.code)
      }
    },
    { signal },
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      drag = { id: e.pointerId, x: e.clientX, angle }
      canvas.setPointerCapture(e.pointerId)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag?.id === e.pointerId) {
        angle = drag.angle + (drag.x - e.clientX) * 0.45
        draw(false)
      }
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', () => (drag = null), { signal })
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  function reset(kind: Trial | null = null) {
    clear()
    runner.reset()
    trial = kind
    gait = 'idle'
    paused = false
    accumulator = 0
    last = -Infinity
    sync()
    draw()
  }
  function dispose() {
    loop.stop()
    observer.disconnect()
    events.abort()
    runner.dispose()
    view.dispose()
    renderer.shadowMap.enabled = shadows
    canvas.removeAttribute('tabindex')
    canvas.removeAttribute('aria-label')
    canvas.remove()
  }
  try {
    resize()
    sync()
  } catch (error) {
    dispose()
    throw error
  }
  return {
    reset,
    choose(value: Gait) {
      if (!trial) {
        clear()
        gait = value
        draw()
      }
    },
    leap() {
      if (!trial && runner.grounded) jump = true
    },
    pause() {
      paused = !paused
      sync()
      draw()
    },
    frame() {
      if (paused) {
        step()
        draw()
      }
    },
    block(value: boolean) {
      hidden = value
      clear()
      sync()
    },
    configure(value: Config) {
      if (trial && (option.rate !== value.rate || option.fade !== value.fade)) return
      option = value
      draw()
    },
    camera(value: number) {
      angle = value
      draw()
    },
    dispose,
  }
}
