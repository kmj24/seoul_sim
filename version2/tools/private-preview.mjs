import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { chromium, expect, request } from '@playwright/test'
import { args } from './measure-load.mjs'

// 로컬 시험 전용. 인증서와 암호는 실행 중에만 사용한다.
function certificate() {
  const gitSSL = 'C:/Program Files/Git/usr/bin/openssl.exe'
  const openssl = process.env.OPENSSL || (existsSync(gitSSL) ? gitSSL : 'openssl')
  const pem = execFileSync(openssl, ['req', '-x509', '-newkey', 'ec', '-pkeyopt',
    'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1',
    '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', '-', '-out', '-'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return { key: pem, cert: pem }
}

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
}
const sub = '/seoul-sim/'
const model = 'models/nuri-motion.glb.gz'

async function bundle() {
  const dir = await mkdtemp(join(tmpdir(), 'seoul-d03-'))
  try {
    await build({ base: './', build: { outDir: dir, emptyOutDir: false }, logLevel: 'error' })
    const files = new Map()
    for (const file of await readdir(dir, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue
      const path = join(file.parentPath, file.name)
      const name = path.slice(dir.length + 1).replaceAll('\\', '/')
      const bytes = await readFile(path)
      const type = mime[extname(name)] || 'application/octet-stream'
      const gzip = type.startsWith('text/') || type === 'application/wasm' ? gzipSync(bytes) : null
      const etag = 'W/"' + createHash('sha256').update(bytes).digest('hex') + '"'
      files.set(name, { bytes, gzip, etag, type })
    }
    return files
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

function serve(files, password) {
  const auth = 'Basic ' + Buffer.from('tester:' + password).toString('base64')
  let active = files
  const server = createServer(certificate(), (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    if (req.headers.authorization !== auth) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="D03"' }).end()
      return
    }
    const path = req.url.split('?')[0]
    if (path === sub.slice(0, -1)) {
      res.writeHead(308, { Location: sub }).end()
      return
    }
    const name = path.slice(path.startsWith(sub) ? sub.length : 1) || 'index.html'
    const asset = active.get(name)
    if (!asset) return res.writeHead(404).end()
    res.setHeader('Cache-Control', 'private, no-cache')
    res.setHeader('Vary', 'Accept-Encoding, Authorization')
    res.setHeader('ETag', asset.etag)
    if (req.headers['if-none-match'] === asset.etag) return res.writeHead(304).end()
    res.setHeader('Content-Type', asset.type)
    if (asset.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.setHeader('Content-Encoding', 'gzip')
      res.end(asset.gzip)
    } else res.end(asset.bytes)
  })
  return {
    server,
    breakRelease() { active = new Map(files); active.delete(model) },
    rollback() { active = files },
  }
}

async function inspect(browser, origin, credentials, base, hash) {
  const ctx = await browser.newContext({ httpCredentials: credentials, ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })
  try {
    const page = await ctx.newPage()
    const errors = [], paths = new Set()
    page.on('pageerror', e => errors.push(e.message))
    page.on('requestfailed', r => errors.push(r.url()))
    page.on('response', r => {
      const u = new URL(r.url())
      if (u.protocol === 'blob:' || u.protocol === 'data:') return
      if (u.origin !== origin || !u.pathname.startsWith(base) || r.status() >= 400)
        errors.push([u.pathname, r.status()])
      paths.add(u.pathname.slice(base.length))
    })
    await page.addInitScript(() => {
      for (const name of ['instantiate', 'instantiateStreaming']) {
        const original = WebAssembly[name]
        WebAssembly[name] = async (...args) => {
          const result = await original(...args)
          window.wasmReady = name
          return result
        }
      }
    })
    for (const reload of [false, true]) {
      const url = origin + base + '#' + hash
      if (reload) await page.reload()
      else await page.goto(url)
      await expect(page).toHaveURL(url)
      await expect(page.locator('.loading')).toHaveCount(0, { timeout: 30000 })
      if (hash === 'map') await expect(page.getByRole('dialog')).toBeVisible()
      else {
        await expect(page.locator('.status')).toBeVisible()
        await page.keyboard.down('w')
        await expect(page.locator('.status strong')).toContainText('걷기')
        await page.keyboard.up('w')
      }
      assert.equal(await page.evaluate(() => window.isSecureContext && window.wasmReady), 'instantiateStreaming')
      const icon = await page.evaluate(async () => {
        const res = await fetch(document.querySelector('link[rel=icon]').href)
        return [new URL(res.url).pathname, res.headers.get('content-type'), (await res.text()).includes('<svg')]
      })
      assert.deepEqual(icon, [base + 'icon.svg', 'image/svg+xml', true])
      assert.deepEqual(errors, [])
    }
    const tiles = [...paths].filter(p => p.startsWith('assets/tile-'))
    assert(tiles.length && paths.has(model) && [...paths].some(p => p.startsWith('assets/rapier-')))
    assert([...paths].some(p => p.endsWith('.wasm')))
    console.log(base + '#' + hash, 'direct + reload OK; tiles', tiles.length, 'GLB, SVG, Rapier WASM OK')
  } finally { await ctx.close() }
}

const files = await bundle()
const password = randomBytes(32).toString('hex')
const site = serve(files, password)
const { server } = site
await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
const origin = 'https://127.0.0.1:' + server.address().port
const credentials = { username: 'tester', password, origin, send: 'always' }
let browser, guest, client
try {
  guest = await request.newContext({ ignoreHTTPSErrors: true })
  client = await request.newContext({ ignoreHTTPSErrors: true, httpCredentials: credentials })
  for (const base of ['/', sub]) {
    for (const path of ['', ...files.keys()]) {
      const r = await guest.get(origin + base + path)
      assert.equal(r.status(), 401)
      assert.equal((await r.body()).length, 0)
    }
    const html = await client.get(origin + base, { headers: { 'Accept-Encoding': 'gzip' } })
    assert.equal(html.status(), 200)
    assert.equal(html.headers()['content-encoding'], 'gzip')
    const headers = { 'If-None-Match': html.headers().etag }
    assert.equal((await client.get(origin + base, { headers })).status(), 304)
    assert.equal((await guest.get(origin + base, { headers })).status(), 401)
    assert.equal((await client.get(origin + base + 'missing.js')).status(), 404)
    console.log(base, files.size + 1, 'guest requests blocked; gzip, ETag, missing file OK')
  }
  browser = await chromium.launch({ channel: 'chrome', args })
  console.log('Chrome', browser.version())
  for (const base of ['/', sub])
    for (const hash of ['walk', 'map']) await inspect(browser, origin, credentials, base, hash)

  const page = await browser.newPage({ ignoreHTTPSErrors: true, httpCredentials: credentials })
  site.breakRelease()
  const failure = page.waitForResponse(r => r.url().endsWith(model) && r.status() === 404)
  await page.goto(origin + sub + '#walk')
  await failure
  const retry = page.getByRole('button', { name: '다시 시도' })
  await expect(retry).toBeVisible()
  site.rollback()
  await retry.click()
  await expect(page.locator('.status')).toBeVisible({ timeout: 30000 })
  console.log('GLB 404 -> rollback -> retry OK')
} finally {
  await browser?.close()
  await guest?.dispose()
  await client?.dispose()
  server.close()
  server.closeAllConnections()
}
