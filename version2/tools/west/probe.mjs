// 시험판을 Chrome으로 열어 옛 서쪽 끝(X −150m)을 다섯 번 오간다. node tools/west/probe.mjs [지연 ms] [그림 폴더]
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { fileURLToPath } from 'node:url'
// 먼저 npx vite build --config tools/west/vite.config.mjs 로 dist-west를 만든다.

const delay = Number(process.argv[2] ?? 0),
  shots = process.argv[3]
const root = fileURLToPath(new URL('../../', import.meta.url))
const server = await preview({
  configFile: false,
  root,
  build: { outDir: 'dist-west' },
  preview: { host: '127.0.0.1', port: 4197 + (delay ? 1 : 0), strictPort: true },
})
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--no-proxy-server'] })
const errors = [],
  tiles = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/tile-/, async (route) => {
    const from = Date.now()
    if (delay) await new Promise((r) => setTimeout(r, delay))
    await route.continue()
    tiles.push({ from })
  })
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype,
      live = new Set()
    const { createBuffer, deleteBuffer } = gl
    gl.createBuffer = function () {
      const b = createBuffer.call(this)
      live.add(b)
      return b
    }
    gl.deleteBuffer = function (b) {
      live.delete(b)
      deleteBuffer.call(this, b)
    }
    window.buffers = () => live.size
    window.frames = []
    let last = performance.now()
    const tick = (now) => {
      window.frames.push(now - last)
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.notices = 0
    setInterval(() => {
      if (document.body?.innerText.includes('앞쪽 구역을 불러오고 있습니다')) window.notices++
    }, 50)
  })
  const position = async () => {
    const [x, z, w, h] = (await page.locator('.minimap svg').getAttribute('viewBox')).split(' ').map(Number)
    return { x: x + w / 2, z: z + h / 2 }
  }
  const openAt = async (x, z, yaw = 0) => {
    await page.goto(base + '#map')
    await page.getByRole('dialog').waitFor({ timeout: 30000 })
    await page.evaluate(async (point) => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open('seoul-sim.v2.lake')
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      await new Promise((resolve, reject) => {
        const tx = db.transaction('player', 'readwrite')
        tx.objectStore('player').put(point, 'south')
        tx.oncomplete = resolve
        tx.onerror = () => reject(tx.error)
      })
      db.close()
    }, { version: 1, x, z, yaw })
    await page.goto(base + '?at' + Math.random() + '#walk')
    await page.locator('.status').waitFor({ timeout: 30000 })
  }
  await openAt(-140, -100.6)
  const start = await position()
  await page.waitForTimeout(500)
  await page.evaluate(() => (window.frames = []))
  const buffers = []
  const go = async (key, done) => {
    await page.keyboard.down('Shift')
    await page.keyboard.down(key)
    const limit = Date.now() + 12000
    while (!done((await position()).x)) {
      if (Date.now() > limit) throw Error(key + ' 이동이 멈췄다 ' + JSON.stringify(await position()))
      await page.waitForTimeout(40)
    }
    await page.keyboard.up(key)
    await page.keyboard.up('Shift')
    await page.waitForTimeout(300)
  }
  for (let i = 0; i < 5; i++) {
    await go('a', (x) => x < -166)
    await go('d', (x) => x > -141)
    buffers.push(await page.evaluate(() => window.buffers()))
  }
  const { frames, notices } = await page.evaluate(() => ({ frames: window.frames, notices: window.notices }))
  frames.sort((a, b) => a - b)
  console.log(JSON.stringify({ delay, start, end: await position(), buffers, tileRequests: tiles.length, notices,
    frames: frames.length, p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1), max: +frames.at(-1).toFixed(1), errors }))
  if (shots) {
    for (const [name, x, z, yaw] of [['a-end', -140, -100.6, 90], ['b-under', -158, -99.4, 90], ['c-gate', -200, -90, 90], ['d-north', -185, -126, 90], ['e-back', -190, -97.4, -90]]) {
      await openAt(x, z, yaw)
      await page.waitForTimeout(900)
      await page.screenshot({ path: `${shots}/${name}.png` })
      console.log(name, JSON.stringify(await position()))
    }
    await page.keyboard.press('m')
    await page.getByRole('dialog').getByRole('button', { name: '전체', exact: true }).click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${shots}/f-map.png` })
  }
} finally {
  await browser.close()
  await server.close()
}
