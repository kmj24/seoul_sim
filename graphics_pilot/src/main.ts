import { colorControls } from './graphics/renderer/colorControls'
import { off, balanced } from './graphics/lighting/daylight'
import { daylightControls } from './graphics/renderer/daylightControls'
import { pavingControls } from './graphics/renderer/pavingControls'
import { original, full } from './graphics/materials/paving'
import { uvControls } from './graphics/renderer/uvControls'
import type { BenchMode } from './graphics/materials/benches'
import '@fontsource-variable/pretendard/dynamic-subset.css'
import './style.css'
import { qualityControls } from './graphics/renderer/controls'
import { nameOf, presets } from './graphics/renderer/quality'
import { duration, preset, route, shots, type Shot, type Variant } from './experiment'
import { stage } from './stage'
import {
  colorRun,
  inspectColor,
  hdrRun,
  inspectDaylight,
  pbrRun,
  inspectPaving,
  uvRun,
  inspectUV,
  qualityRun,
  inspectQuality,
  benchmark,
  loading,
  logFailure,
  png,
  recorder,
  endRecording,
} from './measure'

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
  const bench = document.querySelector<HTMLSelectElement>('#benchMode')!
  const uv = uvControls(s, halt, render, lifetime.signal)
  const tint = document.querySelector<HTMLInputElement>('#tint')!
  tint.onchange = () => {
    s.tint(tint.checked)
    render()
  }
  let probe = false
  function showProbes(value: boolean) {
    probe = value
    el('#tintRow').hidden = !value
    if (!value) {
      tint.checked = false
      s.tint(false)
    }
    el('#probe').setAttribute('aria-pressed', String(value))
  }
  el('#probe').onclick = () => {
    halt()
    const next = !probe
    closeup(false)
    showProbes(next)
    void go('start')
  }
  let low = false
  function closeup(on: boolean) {
    showProbes(false)
    low = on
    el('#low').setAttribute('aria-pressed', String(low))
  }
  el('#low').onclick = () => {
    closeup(!low)
    if (!playing && low && id !== 'start') void go('start')
    else render()
  }
  const lighting = daylightControls(
    s.daylight,
    () => select('B'),
    () => {
      if (!busy && !playing && !uv.open && !lifetime.signal.aborted) select(variant)
    },
  )
  const paving = pavingControls(
    s.paving,
    () => select('B'),
    () => {
      if (!busy && !playing && !uv.open && !lifetime.signal.aborted) render()
    },
  )
  const color = colorControls(
    canvas,
    (tone) => {
      s.color.setB(tone)
      select('B')
    },
    render,
  )
  el('#prepareColor').onclick = () => {
    void paving.change(full)
    void lighting.change(balanced)
  }
  bench.onchange = () => {
    s.setBenches(bench.value as BenchMode)
    select('B')
  }
  document.querySelector('#restore')!.addEventListener('click', () => {
    tint.checked = false
    s.tint(false)
    bench.value = 'original'
    s.setBenches('original')
    color.reset()
    void lighting.change(off)
    void paving.change(original)
  })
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
    color.lock(value)
    paving.lock(value)
    lighting.lock(value)
    bench.disabled = value
    tint.disabled = value
    buttons.forEach((b) => (b.disabled = value && !(stop && b.id === 'measure')))
    if (!value) message('')
  }
  function render() {
    s.draw(p, variant, low, probe)
    color.update()
    const stats = s.data()
    const m = stats.managed
    if (m.failed) paving.failed()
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
    const extra =
      color.label() +
      lighting.label() +
      paving.label() +
      (bench.value === 'original' ? '' : ' · ' + bench.selectedOptions[0].text)
    const quality = nameOf(s.quality.get('B'))
    const label = (extra && quality === '원본과 동일' ? '기본 품질' : quality) + extra
    el('#currentB').textContent = 'B · ' + label
    el('#label').textContent = v === 'A' ? 'G01 기준' : label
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
    showProbes(false)
    if (playing) return go(id)
    if (!(await go('start'))) return
    color.clear()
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
      await Promise.all([paving.ready(), s.daylight.ready()])
      if (s.data().lighting.failed) throw Error('HDR을 다시 적용하거나 기존 조명을 선택해 주세요.')
      stop.signal.throwIfAborted()
      if (s.data().managed.failed) throw Error('포장 맵을 다시 적용한 뒤 측정해 주세요.')
      const report = await benchmark(s, variant, message, stop.signal)
      const { quality, buffer } = report.env
      const changed = report.photos.filter((photo) => !photo.equal).length
      const restored = report.photos.filter((photo) => photo.restored).length
      const rows = report.rounds
        .map(({ ms }, i) => `<tr><td>${i + 1}</td><td>${ms.median}</td><td>${ms.p95}</td><td>${ms.max}</td></tr>`)
        .join('')
      el('#result').innerHTML = `
        <p>${variant} · ${variant === 'A' ? 'G01 기준' : el('#label').textContent} · ${buffer.join(' × ')}</p>
        <p>그림자 ${quality.shadowBuffer || '끔'} · 식생 ${quality.density}% · 단위 ms</p>
        <table><tr><th>회차</th><th>중앙값</th><th>p95</th><th>최대</th></tr>${rows}</table>
        <p>A/B 차이가 있는 시점 ${changed} / 3</p>
        <p>기준 시점 복원 ${restored} / 3 · 구역 5회 왕복</p>`
      el('#json').onclick = () =>
        download(
          new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
          'G07-' + variant + '-' + report.env.benches + '-' + report.env.buffer.join('x') + '.json',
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
    const output = s.data().color
    const filename =
      output.mapping +
      output.exposure.toFixed(1) +
      '-' +
      (probe ? (tint.checked ? 'tinted-' : 'probes-') : low ? 'low-' : '') +
      'hdr' +
      s.data().lighting.intensity +
      '-' +
      s.data().paving.model +
      '-' +
      `G07-${playing ? 'route' : id}-${variant}-${s.data().benches}-${buffer.join('x')}-s${shadowBuffer}-d${density}.png`
    download(await png(canvas), filename)
  }
  for (const b of buttons) {
    if (b.dataset.id)
      b.onclick = () => {
        closeup(false)
        void go(b.dataset.id as Shot)
      }
    if (b.dataset.v) b.onclick = () => select(b.dataset.v as Variant)
  }
  window.addEventListener('keydown', (e) => {
    if (busy || dialog.open || uv.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.key.toLowerCase()
    if (['1', '2', '3'].includes(key)) {
      closeup(false)
      void go(shots[Number(key) - 1])
    }
    if (key === 'a' || key === 'b') select(key === 'a' ? 'A' : 'B')
    if (key === 'r') void go(id)
    if (key === 'p') el('#capture').click()
  })
  let from = [0, 0],
    origin = [0, 0],
    dragged = false
  canvas.onpointerdown = (e) => {
    if (busy || playing) return
    dragged = false
    origin = from = [e.clientX, e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (busy || playing || !canvas.hasPointerCapture(e.pointerId)) return
    if (!dragged && Math.hypot(e.clientX - origin[0], e.clientY - origin[1]) < 3) return
    dragged = true
    p.yaw -= (e.clientX - from[0]) * 0.22
    p.pitch = Math.min(55, Math.max(-38, p.pitch + (e.clientY - from[1]) * 0.16))
    from = [e.clientX, e.clientY]
    render()
  }
  canvas.onpointerup = (e) => {
    if (!busy && !playing && !dragged && canvas.hasPointerCapture(e.pointerId)) color.pick(e.clientX, e.clientY)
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
        message('품질 전환과 재질 검증 중')
        await inspectQuality(s)
        if (colorRun) {
          message('G07 노출과 PNG 색상 검증 중')
          await inspectColor(s)
          await paving.change(full)
          await lighting.change(balanced)
          color.change(1)
        }
        if (hdrRun) {
          message('G06 환경광과 반사 방향 검증 중')
          await inspectDaylight(s)
          await paving.change(full)
          await lighting.change(balanced)
        }
        if (pbrRun) {
          await inspectPaving(s)
          await paving.change(full)
        }
        if (uvRun) {
          await inspectUV(s)
          bench.value = 'checker'
          s.setBenches('checker')
        }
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
