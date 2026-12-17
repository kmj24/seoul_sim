import type { WebGLRenderer } from 'three'
import { MapView } from './MapView'
import { FrameLoop } from './FrameLoop'
import { makeScene, type SceneId } from './scene'

function initial() {
  return {
    id: 'A' as SceneId,
    empty: false,
    stop: -1,
    overhead: false,
    paused: false,
    running: false,
    frames: 0,
    fps: 0,
    commits: 0,
    loops: 0,
    canvases: 0,
    switches: 0,
    clicks: 0,
    handled: 0,
    history: [] as number[],
    resumeDelta: null as number | null,
    gap: 0,
    step: 0,
    checks: 0,
    result: 'idle' as 'idle' | 'testing' | 'pass' | 'fail',
  }
}
export const defaults = initial()
export type Stats = ReturnType<typeof initial>

export class Lab {
  private stats = initial()
  private view: MapView
  private scene: ReturnType<typeof makeScene>
  private loop = new FrameLoop((dt, now) => this.frame(dt, now))
  private size: ResizeObserver
  private events = new AbortController()
  private sleptAt: number | null = null
  private resumed = false
  private due = 0
  private valid = true
  private sampleStart = 0
  private sampleFrames = 0
  private lastPublish = 0
  private probe = false
  private dragged = false

  constructor(
    private host: HTMLElement,
    private publish: (s: Stats) => void,
    private renderer: WebGLRenderer,
  ) {
    this.view = new MapView(host)
    const canvas = this.renderer.domElement
    canvas.setAttribute('aria-label', '장면 관찰 영역')
    host.append(canvas)
    const options = { signal: this.events.signal }
    // 원본 클릭 계수와 장면 핸들러 호출 횟수를 독립적으로 측정한다.
    let startX = 0,
      startY = 0
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        startX = e.clientX
        startY = e.clientY ?? 0
        this.dragged = false
      },
      options,
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (e.buttons && Math.hypot(e.clientX - startX, (e.clientY ?? 0) - startY) > 4)
          this.dragged = true
      },
      options,
    )
    canvas.addEventListener(
      'click',
      (e) => {
        if (this.probe) return
        // 브라우저가 드래그 직후 생성한 click은 입력·처리 모두에서 제외한다.
        if (this.dragged) e.stopImmediatePropagation()
        else this.stats.clicks++
      },
      { ...options, capture: true },
    )
    this.scene = makeScene('A', false, canvas, this.handle, this.view, this.cameraChanged)
    this.size = new ResizeObserver(this.resize)
    this.size.observe(host)
    this.resize()
    document.addEventListener('visibilitychange', this.visibility, options)
    this.visibility()
  }
  private cameraChanged = () => {
    if (!this.loop.running) this.scene.draw(this.renderer, 0)
    if (this.stats.stop !== this.view.value.stop || this.stats.overhead !== this.view.value.overhead)
      this.report()
  }
  jump(i: number) {
    this.view.jump(i)
    this.cameraChanged()
  }
  toggleProjection() {
    this.view.toggleProjection()
    this.cameraChanged()
  }
  zoom(factor: number) {
    this.view.zoom(factor)
    this.cameraChanged()
  }
  private handle = () => {
    if (this.probe) this.stats.checks++
    else this.stats.handled++
  }
  private report() {
    this.stats.stop = this.view.value.stop
    this.stats.overhead = this.view.value.overhead
    this.stats.loops = FrameLoop.count
    this.stats.canvases = this.host.querySelectorAll('canvas').length
    this.stats.running = this.loop.running
    this.publish({ ...this.stats })
  }
  // React commit 뒤 ref를 통해 호출한다. 이 메서드는 React 상태를 변경하지 않는다.
  committed() {
    this.stats.commits++
  }
  private resize = () => {
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    if (!(w && h)) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    this.scene.resize(w / h)
    if (!this.loop.running) this.scene.draw(this.renderer, 0)
  }
  private visibility = () => {
    if (document.hidden || this.stats.paused) {
      this.sleptAt ??= performance.now()
      this.loop.stop()
      this.stats.fps = 0
    } else {
      if (this.sleptAt !== null) {
        this.stats.gap = performance.now() - this.sleptAt
        this.sleptAt = null
        this.resumed = true
      }
      this.sampleFrames = this.sampleStart = 0
      this.loop.start()
    }
    this.report()
  }
  togglePause() {
    this.stats.paused = !this.stats.paused
    this.visibility()
  }
  select(id: SceneId, empty = this.stats.empty) {
    if (this.stats.id === id && this.stats.empty === empty) return
    this.replace(id, empty)
    this.stats.result = 'idle'
    this.report()
  }
  private replace(id: SceneId, empty: boolean) {
    this.scene.dispose()
    this.scene = makeScene(
      id,
      empty,
      this.renderer.domElement,
      this.handle,
      this.view,
      this.cameraChanged,
    )
    if (this.stats.id !== id) this.stats.switches++
    this.stats.id = id
    this.stats.empty = empty
    this.resize()
  }
  test() {
    this.stats.result = 'testing'
    this.stats.step = this.stats.checks = this.due = 0
    this.valid = true
    this.stats.paused = false
    this.visibility()
  }
  private frame(dt: number, now: number) {
    const s = this.stats
    if (this.resumed) {
      s.resumeDelta = dt * 1000
      this.resumed = false
    }
    const advance = s.result === 'testing' && now >= this.due
    if (advance) {
      this.replace(s.id === 'A' ? 'B' : 'A', s.empty)
      this.due = now + 260
    }
    this.scene.draw(this.renderer, dt)
    s.frames++
    if (advance) {
      const before = s.checks
      this.probe = true
      this.renderer.domElement.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      this.probe = false
      this.valid &&=
        FrameLoop.count === 1 &&
        this.host.querySelectorAll('canvas').length === 1 &&
        s.checks - before === 1
      if (++s.step === 10) s.result = this.valid ? 'pass' : 'fail'
    }
    if (!this.sampleStart) this.sampleStart = now
    else this.sampleFrames++
    const ms = now - this.sampleStart
    if (ms >= 250) {
      s.fps = Math.round((this.sampleFrames * 1000) / ms)
      s.history = [...s.history.slice(-35), s.fps]
      this.sampleStart = now
      this.sampleFrames = 0
    }
    if (advance || now - this.lastPublish >= 250) {
      this.lastPublish = now
      this.report()
    }
  }
  reset() {
    this.view.jump(-1)
    this.replace('A', false)
    this.stats = initial()
    this.resumed = false
    this.sleptAt = null
    this.visibility()
  }
  dispose() {
    this.loop.stop()
    this.events.abort()
    this.size.disconnect()
    this.scene.dispose()
    this.renderer.domElement.remove()
  }
}
