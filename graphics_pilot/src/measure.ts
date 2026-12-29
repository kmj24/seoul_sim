import { duration, preset, route, shots, summary, type Variant } from './experiment'
import type { Stage } from './stage'
import { baseline, presets, type Quality } from './graphics/renderer/quality'

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))
export const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error('PNG 생성 실패'))), 'image/png'))
const fingerprint = async (blob: Blob) => {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
}
export const qualityRun = location.hash.startsWith('#quality=')
export let recorder: string | undefined = location.hash.match(/^#(?:record|quality)=([a-f0-9-]{36})$/)?.[1]
export function endRecording() {
  recorder = undefined
}
async function save(name: string, value: unknown) {
  if (!recorder) return
  const response = await fetch('/' + recorder + '/' + name, {
    method: 'POST',
    body: value instanceof Blob ? value : JSON.stringify(value, null, 2),
  })
  if (!response.ok) throw Error(name + ' 저장 실패')
}

function context(s: Stage) {
  const canvas = s.canvas
  const quality = s.quality.snapshot()
  const gl = canvas.getContext('webgl2')!
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    when: new Date().toISOString(),
    browser: navigator.userAgent,
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    viewport: [innerWidth, innerHeight],
    devicePixelRatio,
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    ratio: quality.scale,
    quality,
  }
}

// 시점 전환 후 돌아왔을 때도 동일한지 PNG 전체의 해시로 확인한다.
async function stills(s: Stage) {
  const photos = []
  for (const id of shots) {
    const pose = preset(id)
    await s.settle(pose)
    const versions = []
    for (const v of ['A', 'B'] as const) {
      s.draw(pose, v)
      const image = await png(s.canvas)
      versions.push({ v, quality: s.quality.snapshot(), hash: await fingerprint(image), ...s.view(), ...s.data() })
      await save(id + '-' + v + '.png', image)
    }
    photos.push({ id, pose, versions, equal: versions[0].hash === versions[1].hash, restored: false })
  }
  for (const photo of photos) {
    await s.settle(photo.pose)
    s.draw(photo.pose, 'A')
    photo.restored = photo.versions[0].hash === (await fingerprint(await png(s.canvas)))
  }
  await save('shots.json', photos)
  return photos
}

export async function benchmark(s: Stage, v: Variant, progress: (msg: string) => void, signal: AbortSignal) {
  s.draw(route(0), v)
  const env = context(s)
  let background = false
  const check = () => {
    signal.throwIfAborted()
    if (background || document.hidden)
      throw Error('탭이 숨겨져 측정을 중단했습니다. 화면을 열어 둔 채 다시 시도하세요.')
  }
  const hide = () => {
    if (document.hidden) background = true
  }
  document.addEventListener('visibilitychange', hide)
  try {
    check()
    progress('고정 장면 검증 중')
    const photos = await stills(s)
    const rounds = []
    for (let r = 1; r <= 3; r++) {
      const times: number[] = [],
        calls: number[] = [],
        triangles: number[] = [],
        boundary: number[] = []
      await s.settle(route(0))
      let start = await frame(),
        last = start,
        second = -1
      // 10초 예열 동안 출발점 구역에서 같은 동선을 재생한다.
      while (last - start < 10000) {
        check()
        s.draw(route((last - start) / 1000), v)
        const sec = Math.floor((last - start) / 1000)
        if (second !== sec) progress(r + '/3 · 준비 ' + (10 - sec) + '초')
        second = sec
        last = await frame()
      }
      await s.settle(route(0))
      s.draw(route(0), v)
      start = last = await frame()
      let crossing = -Infinity,
        x = route(0).x
      second = -1
      while (last - start < duration * 1000) {
        check()
        const t = (last - start) / 1000,
          p = route(t)
        if (p.x >= 0 && x < 0) crossing = t
        x = p.x
        s.draw(p, v)
        calls.push(s.info.render.calls)
        triangles.push(s.info.render.triangles)
        if (second !== Math.floor(t)) progress(r + '/3 · 측정 ' + Math.floor(t) + ' / 30초')
        second = Math.floor(t)
        const now = await frame()
        times.push(Math.round((now - last) * 1000) / 1000)
        if (t - crossing < 1) boundary.push(now - last)
        last = now
      }
      check()
      s.draw(route(duration), v)
      const result = {
        ms: summary(times),
        boundaryMs: summary(boundary),
        calls: summary(calls),
        triangles: summary(triangles),
        end: s.data(),
        elapsedMs: last - start,
        frameMs: times,
      }
      rounds.push(result)
      await save('round' + r + '.json', result)
    }
    progress('구역 5회 왕복 중')
    const resources = []
    for (let i = 0; i <= 5; i++) {
      check()
      for (const shot of i === 0 ? (['start'] as const) : (['finish', 'start'] as const)) {
        const p = preset(shot)
        await s.settle(p)
        s.draw(p, v)
        await frame()
      }
      resources.push(s.data())
    }
    check()
    const report = { env, variant: v, photos, resources, rounds }
    await save('report.json', report)
    return report
  } finally {
    document.removeEventListener('visibilitychange', hide)
  }
}

export async function loading(s: Stage) {
  const returning = sessionStorage.getItem('g01') === recorder
  const ready = performance.now()
  await s.settle(route(0))
  s.draw(route(0), 'A')
  await frame()
  const input = performance.now()
  s.draw(route(1 / 60), 'A')
  const moved = performance.now()
  await frame()
  const entries = [
    ...performance.getEntriesByType('navigation'),
    ...performance.getEntriesByType('resource'),
  ] as PerformanceResourceTiming[]
  const data = {
    ...context(s),
    readyMs: ready,
    inputMs: input,
    firstMoveMs: moved,
    transferBytes: entries.reduce((n, e) => n + e.transferSize, 0),
    files: entries.map((e) => [new URL(e.name).pathname, e.transferSize, e.encodedBodySize]),
  }
  await save(returning ? 'return.json' : 'first.json', data)
  if (!returning) {
    sessionStorage.setItem('g01', recorder!)
    location.reload()
    return false
  }
  sessionStorage.removeItem('g01')
  return true
}
export const logFailure = (e: unknown) => save('error.json', { error: String(e) })

// 기록 서버의 --quality 모드에서만 수행한다. 동일한 포즈를 유지하고 품질을 바꾼다.
export async function inspectQuality(s: Stage) {
  await save('sharing.json', await s.inspectSharing())
  const poses = { start: preset('start'), lake: preset('lake'), finish: preset('finish'), moving: route(14) }
  const settings: Record<string, Quality> = {
    Low: presets.Low,
    Medium: presets.Medium,
    High: presets.High,
    shadowOnly: { ...baseline, shadow: 0 },
    densityOnly: { ...baseline, density: 40 },
    scaleOnly: { ...baseline, scale: 0.75 },
  }
  const records = []
  for (const [id, pose] of Object.entries(poses)) {
    await s.settle(pose)
    async function sample(variant: Variant) {
      s.draw(pose, variant)
      return { hash: await fingerprint(await png(s.canvas)), view: s.view(), ...s.data(), ...s.quality.snapshot() }
    }
    const a = await sample('A')
    const checks = []
    for (const [name, q] of Object.entries(settings)) {
      s.quality.setB(q)
      const b = await sample('B')
      const back = await sample('A')
      const reapplied = await sample('B')
      s.quality.setB(baseline)
      const reset = await sample('B')
      checks.push({
        name,
        b,
        unchangedCamera: [b, back, reapplied, reset].every(
          (item) => JSON.stringify(item.view) === JSON.stringify(a.view),
        ),
        returned: back.hash === a.hash,
        retained: reapplied.hash === b.hash,
        restored: reset.hash === a.hash,
      })
    }
    records.push({ id, pose, a, checks })
  }
  await save('quality.json', records)
}
