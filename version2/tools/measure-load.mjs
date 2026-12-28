import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { cpus, platform, release, totalmem } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const url = 'http://127.0.0.1:4175/#walk'
const viewport = { width: 1280, height: 720 }
// 프록시 자동 탐색은 새 컨텍스트마다 최대 21초를 기다려 빈 캐시 측정을 망친다.
export const args = ['--enable-unsafe-swiftshader', '--no-proxy-server']
// 전송량 차이가 시간에 주는 영향을 보는 보조 조건. 특정 통신망을 재현한 값은 아니다.
const slowNetwork = { offline: false, latency: 40, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 }
const ms = n => +n.toFixed(3)

function summarize(rows) {
  const result = {}
  for (const visit of ['cold', 'revisit']) {
    const runs = rows.filter(r => r.visit === visit)
    assert.deepEqual(runs.map(r => r.pair), [1, 2, 3, 4, 5])
    const medians = {}
    for (const r of runs) {
      assert(r.firstSceneMs > 0 && r.firstSceneMs <= r.inputMs && r.inputMs < r.movedMs)
      assert(Math.abs(r.movedMs - r.inputMs - r.responseMs) < 0.002)
      assert(Math.hypot(r.to.x - r.from.x, r.to.z - r.from.z) > 0.0001)
      assert.equal(r.bytes, r.requests.reduce((sum, req) => sum + req.bytes, 0))
      assert(r.requests.every(req => req.status >= 200 && req.status < 400))
    }
    for (const k of ['bytes', 'fcpMs', 'firstSceneMs', 'inputMs', 'movedMs', 'responseMs']) {
      assert(runs.every(r => Number.isFinite(r[k]) && r[k] >= 0))
      medians[k] = runs.map(r => r[k]).sort((a,b) => a - b)[2]
    }
    result[visit] = medians
  }
  return result
}

async function measure(context, pair, visit, slow) {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  const pending = new Map(), errors = []
  page.on('pageerror', e => errors.push(e.message))
  await cdp.send('Network.enable')
  if (slow) await cdp.send('Network.emulateNetworkConditions', slowNetwork)
  cdp.on('Network.requestWillBeSent', ({ requestId, request }) => {
    if (request.url.startsWith('http://127.0.0.1:4175/') && new URL(request.url).pathname !== '/icon.svg')
      pending.set(requestId, { path: new URL(request.url).pathname })
  })
  cdp.on('Network.responseReceived', ({ requestId, response }) => {
    const item = pending.get(requestId)
    if (item) Object.assign(item, { status: response.status,
      encoding: response.headers['Content-Encoding'] || response.headers['content-encoding'] || 'identity',
      diskCache: !!response.fromDiskCache })
  })
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const item = pending.get(requestId)
    if (item) item.bytes = encodedDataLength
  })
  await page.addInitScript(() => {
    const r = window.__loadRecord = {}
    let latest
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyW' && !r.inputMs && latest) {
        r.inputMs = performance.now()
        r.from = latest
      }
    }, true)
    window.__seoulLoadFrame = (x, z) => {
      if (r.movedMs) return
      if (!r.firstSceneMs) {
        if (document.querySelector('.loading')) return
        r.firstSceneMs = performance.now()
      }
      latest = { x, z }
      if (r.inputMs && Math.hypot(x - r.from.x, z - r.from.z) > 0.0001) {
        r.movedMs = performance.now()
        r.to = latest
      }
    }
  })
  await page.goto(url, { waitUntil: 'commit' })
  await page.waitForFunction(() => window.__loadRecord.firstSceneMs)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.__loadRecord.movedMs)
  await page.keyboard.up('w')
  await page.waitForLoadState('networkidle')
  // 이동 직후 바뀐 HUD 글꼴과 CDP의 마지막 완료 이벤트까지 기다린다.
  await page.evaluate(async () => { await document.fonts.ready })
  for (let i = 0; i < 100 && [...pending.values()].some(r => r.bytes == null); i++)
    await new Promise(resolve => setTimeout(resolve, 25))
  const data = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return { ...window.__loadRecord, fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      gpu: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      hidden: document.hidden, dpr: devicePixelRatio }
  })
  assert.deepEqual(errors, [])
  assert(!data.hidden && data.dpr === 1)
  const requests = [...pending.values()]
  assert(requests.length && requests.every(r => Number.isFinite(r.bytes)), JSON.stringify(requests.filter(r => r.bytes == null)))
  const bytes = requests.reduce((sum, r) => sum + r.bytes, 0)
  const row = { pair, visit, ...data, responseMs: ms(data.movedMs - data.inputMs), bytes, requests }
  for (const key of ['firstSceneMs', 'inputMs', 'movedMs']) row[key] = ms(row[key])
  console.log(pair, visit, bytes, row.firstSceneMs, row.movedMs, row.responseMs)
  await page.close()
  return row
}

async function runLoad(outDir, outputFile, slow) {
  const hash = createHash('sha256')
  for (const file of (await readdir(outDir, {recursive:true, withFileTypes:true}))
    .filter(f => f.isFile()).map(f => resolve(f.parentPath, f.name)).sort())
    hash.update(await readFile(file))
  const server = await preview({build:{outDir}, preview:{host:'127.0.0.1', port:4175, strictPort:true}})
  let browser
  try {
    browser = await chromium.launch({channel:'chrome', args})
    const info = { started:new Date().toISOString(), url, viewport, node:process.version, chrome:browser.version(),
      os:platform() + ' ' + release(), cpu:cpus()[0].model, logicalCpus:cpus().length,
      ramGiB:Math.round(totalmem()/2**30), network: slow ? 'loopback, 10Mbps down, 40ms latency' : 'loopback, unthrottled', args, buildSha256:hash.digest('hex') }
    const rows = []
    for (let pair = 1; pair <= 5; pair++) {
      const context = await browser.newContext({viewport, deviceScaleFactor:1})
      try {
        for (const visit of ['cold','revisit']) rows.push(await measure(context, pair, visit, slow))
      } finally { await context.close() }
    }
    assert.equal(new Set(rows.map(r => r.gpu)).size, 1)
    const medians = summarize(rows)
    console.table(medians)
    const output = outputFile || 'load-' + info.started.replaceAll(':','-') + '.json'
    await writeFile(output, JSON.stringify({ info, medians, rows },null,2) + '\n', {flag:'wx'})
    console.log(output)
  } finally {
    await browser?.close()
    await server.close()
  }
}
// 결과 파일, --slow, --dist=비교할 빌드 폴더
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = process.argv.slice(2)
  await runLoad(options.find(o => o.startsWith('--dist='))?.slice(7) ?? 'dist',
    options.find(o => !o.startsWith('--')), options.includes('--slow'))
}
