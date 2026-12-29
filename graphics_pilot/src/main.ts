import '@fontsource-variable/pretendard/dynamic-subset.css'
import './style.css'
import { qualityControls } from './graphics/renderer/controls'
import { nameOf, presets } from './graphics/renderer/quality'
import { duration, preset, route, shots, type Shot, type Variant } from './experiment'
import { stage } from './stage'
import { qualityRun, inspectQuality, benchmark, loading, logFailure, png, recorder, endRecording } from './measure'

const el = (s: string) => document.querySelector<HTMLElement>(s)!
const buttons = [...document.querySelectorAll('button')]
const canvas = document.querySelector('canvas')!
const dialog = document.querySelector('dialog')!
const lifetime = new AbortController()
window.addEventListener('pagehide', () => lifetime.abort(), { once: true })
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
const message = (text: string) => {
  el('#message').textContent = text
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
async function main() {
  buttons.forEach((b) => (b.disabled = true))
  performance.setResourceTimingBufferSize(2000)
  const s = await stage(canvas, lifetime.signal)
  const controls = qualityControls((q) => {
    s.quality.setB(q)
    select('B')
  })
  const recording = !!recorder
  let variant: Variant = 'A',
    id: Shot = 'start',
    p = preset(id)
  let playing = false,
    start = 0,
    frame = 0,
    busy = false
  let stop: AbortController | undefined
  function lock(value: boolean) {
    busy = value
    controls.lock(value)
    buttons.forEach((b) => (b.disabled = value && !(stop && b.id === 'measure')))
    if (!value) message('')
  }
  function render() {
    s.draw(p, variant)
    const stats = s.data()
    const m = stats.managed
    el('#managedCount').textContent = '재질 ' + m.materials + ' · 텍스처 ' + m.textures
    el('#materialRefs').textContent = String(m.materialRefs)
    el('#textureRefs').textContent = String(m.textureRefs)
    el('#assetState').textContent = m.pending + ' · ' + m.failed
    el('#info').textContent =
      s.quality.snapshot().buffer.join(' × ') +
      '   ·   ' +
      stats.calls +
      ' calls   ·   ' +
      stats.triangles.toLocaleString() +
      ' tris'
  }
  function select(v: Variant) {
    variant = v
    el('#mode').textContent = v
    el('#label').textContent = v === 'A' ? 'G01 기준' : nameOf(s.quality.get('B'))
    for (const b of buttons) if (b.dataset.v) b.setAttribute('aria-pressed', String(b.dataset.v === v))
    render()
  }
  function halt() {
    playing = false
    cancelAnimationFrame(frame)
    el('#play span').textContent = '동선 재생'
    el('#play small').textContent = '30초'
    el('#rail div').style.width = '0'
  }
  async function go(next: Shot) {
    halt()
    lock(true)
    id = next
    p = preset(id)
    try {
      await s.settle(p)
      for (const b of buttons) if (b.dataset.id) b.setAttribute('aria-pressed', String(id === b.dataset.id))
      render()
      lock(false)
    } catch (e) {
      lock(false)
      message(String(e))
      return false
    }
    return true
  }
  function replay(now: number) {
    const t = Math.min(duration, (now - start) / 1000)
    p = route(t)
    render()
    el('#rail div').style.width = (100 * t) / duration + '%'
    el('#play small').textContent = Math.ceil(duration - t) + '초'
    if (t >= duration) void go('finish')
    else frame = requestAnimationFrame(replay)
  }
  async function play() {
    if (playing) return go(id)
    if (!(await go('start'))) return
    playing = true
    el('#play span').textContent = '재생 중지'
    buttons.filter((b) => b.dataset.id).forEach((b) => b.setAttribute('aria-pressed', 'false'))
    start = performance.now()
    frame = requestAnimationFrame(replay)
  }
  async function measure() {
    if (stop) {
      stop.abort()
      return
    }
    halt()
    stop = new AbortController()
    lock(true)
    el('#measure span').textContent = '측정 중지'
    let error = ''
    try {
      const report = await benchmark(s, variant, message, stop.signal)
      const { quality, buffer } = report.env
      const changed = report.photos.filter((photo) => !photo.equal).length
      const restored = report.photos.filter((photo) => photo.restored).length
      const rows = report.rounds
        .map(({ ms }, i) => `<tr><td>${i + 1}</td><td>${ms.median}</td><td>${ms.p95}</td><td>${ms.max}</td></tr>`)
        .join('')
      el('#result').innerHTML = `
        <p>${variant} · ${variant === 'A' ? 'G01 기준' : quality.preset} · ${buffer.join(' × ')}</p>
        <p>그림자 ${quality.shadowBuffer || '끔'} · 식생 ${quality.density}% · 단위 ms</p>
        <table><tr><th>회차</th><th>중앙값</th><th>p95</th><th>최대</th></tr>${rows}</table>
        <p>A/B 차이가 있는 시점 ${changed} / 3</p>
        <p>기준 시점 복원 ${restored} / 3 · 구역 5회 왕복</p>`
      el('#json').onclick = () =>
        download(
          new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
          'G03-' + variant + '-' + report.env.buffer.join('x') + '.json',
        )
      dialog.showModal()
    } catch (e) {
      if (!stop.signal.aborted) {
        error = String(e)
        await logFailure(e)
      }
    } finally {
      stop = undefined
      el('#measure span').textContent = '성능 측정'
      await go(id)
      if (recording) endRecording()
      if (error) message(error)
    }
  }
  el('#close').onclick = () => dialog.close()
  el('#measure').onclick = measure
  el('#play').onclick = play
  el('#reset').onclick = () => go(id)
  el('#capture').onclick = async () => {
    render()
    const { buffer, shadowBuffer, density } = s.quality.snapshot()
    const filename = `G03-${playing ? 'route' : id}-${variant}-${buffer.join('x')}-s${shadowBuffer}-d${density}.png`
    download(await png(canvas), filename)
  }
  for (const b of buttons) {
    if (b.dataset.id) b.onclick = () => go(b.dataset.id as Shot)
    if (b.dataset.v) b.onclick = () => select(b.dataset.v as Variant)
  }
  window.addEventListener('keydown', (e) => {
    if (busy || dialog.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.key.toLowerCase()
    if (['1', '2', '3'].includes(key)) void go(shots[Number(key) - 1])
    if (key === 'a' || key === 'b') select(key === 'a' ? 'A' : 'B')
    if (key === 'r') void go(id)
    if (key === 'p') el('#capture').click()
  })
  let from = [0, 0]
  canvas.onpointerdown = (e) => {
    from = [e.clientX, e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (busy || playing || !canvas.hasPointerCapture(e.pointerId)) return
    p.yaw -= (e.clientX - from[0]) * 0.22
    p.pitch = Math.min(55, Math.max(-38, p.pitch + (e.clientY - from[1]) * 0.16))
    from = [e.clientX, e.clientY]
    render()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (busy || playing) return
    p.zoom = Math.max(1.5, Math.min(8, p.zoom + e.deltaY * 0.006))
    render()
  }
  if (recording) {
    lock(true)
    if (await loading(s)) {
      history.replaceState(null, '', location.pathname)
      if (qualityRun) {
        message('G03 공유 자원과 품질 전환 검증 중')
        await inspectQuality(s)
        controls.change(presets.Medium)
      }
      await measure()
    }
  } else await go(id)
}
main().catch((e) => {
  message('초기화 실패 · ' + String(e))
  void logFailure(e).catch(console.error)
})
