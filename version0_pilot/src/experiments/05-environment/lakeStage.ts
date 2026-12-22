import type { FogExp2, WebGLRenderer } from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { currentSettings } from '../../systems/city/city'
import { aspect, preset, presets, type Pose } from '../../systems/city/framing'
import { defaults, daylight } from '../../systems/environment/daylight'
import { lighting } from '../../systems/environment/lighting'
import { makeWater } from './water'
import { sampler, trials, type Result } from './benchmark'

const shore: Pose = { position: [-33, 7, 143], target: [0, 15, 55], fov: 65 }
export const views = ['호숫가', ...presets]
export const initial = { hour: 18, view: 0, waves: true, mirror: true, fog: true, shadow: true }
export type LakeOptions = typeof initial
export type Score = { pixels: string; results: Result[]; images: string[] }

export function lakeStage(
  renderer: WebGLRenderer,
  host: HTMLElement,
  progress: (index: number) => void,
  finish: (score: Score | null) => void,
) {
  const { domElement: canvas, shadowMap, info } = renderer
  const enabled = shadowMap.enabled,
    auto = info.autoReset
  shadowMap.enabled = true
  info.autoReset = false
  const base = defaults(currentSettings)
  const world = lighting(base.city, true)
  const { scene, camera } = world.view
  const water = makeWater()
  scene.add(water.mesh)
  canvas.setAttribute('aria-label', '도시와 호수의 실시간 반사')
  host.append(canvas)
  let options = initial,
    seconds = 0,
    dirty = true
  let trial = -1,
    record = sampler(),
    results: Result[] = [],
    images: string[] = []
  function apply(o: LakeOptions) {
    dirty = true
    const pose = o.view === 0 ? shore : preset(o.view - 1, base.city)
    world.update({ ...base, pose, hour: o.hour, resolution: o.shadow ? 1024 : 0 })
    const fog = scene.fog as FogExp2
    if (!o.fog) fog.density = 0
    water.set(daylight(o.hour), fog, o.waves, o.mirror)
  }
  function restore(score: Score | null) {
    trial = -1
    apply(options)
    progress(-1)
    finish(score)
  }
  function next() {
    trial++
    if (trial === trials.length) {
      restore({ pixels: canvas.width + ' × ' + canvas.height, results, images })
      return
    }
    apply({ ...initial, ...trials[trial] })
    record = sampler()
    progress(trial)
  }
  const loop = new FrameLoop((dt, now) => {
    if (!dirty && trial < 0 && !options.waves) return
    dirty = false
    if (trial < 0) seconds += Math.min(dt, 0.1)
    water.time(trial < 0 ? seconds : 0)
    info.reset()
    renderer.render(scene, camera)
    if (trial < 0) return
    const result = record(now, info.render.calls)
    if (result) {
      // 표본을 모두 모은 뒤에만 복사한다. 다음 조건의 첫 간격은 준비 구간에 속한다.
      results.push(result)
      images.push(canvas.toDataURL('image/webp', 0.92))
      next()
    }
  })
  function cancel() {
    if (trial >= 0) restore(null)
  }
  function resize() {
    const w = host.clientWidth
    if (!w) return
    const ratio = Math.min(devicePixelRatio, 2)
    const h = Math.round(w / aspect)
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) cancel()
    dirty = true
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
  }
  function visibility() {
    if (document.hidden) {
      cancel()
      loop.stop()
    } else {
      dirty = true
      loop.start()
    }
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  resize()
  document.addEventListener('visibilitychange', visibility)
  visibility()
  return {
    set(o: LakeOptions) {
      options = o
      if (trial < 0) apply(o)
    },
    run() {
      if (trial < 0) {
        results = []
        images = []
        next()
      }
    },
    cancel,
    dispose() {
      loop.stop()
      document.removeEventListener('visibilitychange', visibility)
      size.disconnect()
      water.dispose()
      world.dispose()
      shadowMap.enabled = enabled
      info.autoReset = auto
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
