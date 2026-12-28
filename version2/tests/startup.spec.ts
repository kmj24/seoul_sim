import { expect, test, type Page, type Route } from './browser'

const start = '/#walk'
const wasm = '**/rapier_wasm3d_bg-*.wasm'
const model = '**/nuri-motion.glb.gz'
const retry = (page: Page) => page.getByRole('button', { name: '다시 시도' })

async function walk(page: Page) {
  await expect(page.locator('.status')).toBeVisible({ timeout: 30000 })
  await page.keyboard.down('w')
  await expect(page.locator('.status strong')).toContainText('걷기')
  await page.keyboard.up('w')
}

const failures: Record<string, (route: Route) => Promise<void>> = {
  '연결이 끊기면': (route) => route.abort(),
  '파일이 없으면': (route) => route.fulfill({ status: 404, body: '' }),
  'HTML이 오면': (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  '중간에 잘리면': async (route) => {
    const response = await route.fetch()
    const body = await response.body()
    await route.fulfill({
      contentType: response.headers()['content-type'],
      body: body.subarray(0, body.length / 2),
    })
  },
}

for (const [label, target] of [['물리 엔진', wasm], ['누리 모델', model]])
  for (const [when, fail] of Object.entries(failures))
    test(`${label} ${when} 안내하고 다시 시도로 산책을 시작한다`, async ({ page }) => {
      await page.route(target, fail)
      await page.goto(start)
      await expect(retry(page)).toBeVisible({ timeout: 30000 })
      await page.unroute(target)
      await retry(page).click()
      await walk(page)
    })

// React가 뜨기 전에 실패하는 묶음이다. 이때는 index.html의 안내만 남는다.
for (const chunk of ['index', 'three', 'rapier'])
  test(`${chunk} 묶음을 받지 못해도 빈 화면 대신 안내하고 다시 시도한다`, async ({ page }) => {
    const target = `**/assets/${chunk}-*.js`
    await page.route(target, (route) => route.abort())
    await page.goto(start)
    await expect(page.getByRole('status')).toContainText('시작에 필요한 파일을 받지 못했습니다')
    await expect(page.locator('progress')).toHaveCount(0)
    await page.unroute(target)
    await retry(page).click()
    await walk(page)
  })

test('기록 가져오기 화면을 받지 못해도 안내하고 다시 시도한다', async ({ page }) => {
  const target = '**/assets/ImportSave-*.js'
  await page.route(target, (route) => route.abort())
  await page.goto('/?import')
  await expect(page.getByRole('status')).toContainText('시작에 필요한 파일을 받지 못했습니다')
  await page.unroute(target)
  await retry(page).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('[data-start]')).toHaveCount(0)
})

test('시작 코드를 기다리는 동안 준비 안내가 먼저 보이고 뒤이어 산책을 시작한다', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/assets/three-*.js', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(start, { waitUntil: 'commit' })
  await expect(page.getByRole('status')).toContainText('산책로를 준비하고 있습니다')
  await expect(retry(page)).toBeHidden()
  release()
  await walk(page)
  await expect(page.locator('[data-start]')).toHaveCount(0)
})

test('서버가 모델 압축을 이미 풀어서 보내도 읽는다', async ({ page }) => {
  await page.route(model, (route) =>
    route.fulfill({ contentType: 'model/gltf-binary', path: 'public/models/nuri-motion.glb' }),
  )
  await page.goto(start)
  await walk(page)
})

test('새로고침하면 물리 엔진과 모델을 다시 내려받지 않는다', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '전송량을 직접 재는 도구가 Chrome에만 있다')
  const cdp = await page.context().newCDPSession(page)
  const names = new Map<string, string>()
  let bytes: number[] = []
  await cdp.send('Network.enable')
  cdp.on('Network.requestWillBeSent', (e) => names.set(e.requestId, e.request.url))
  cdp.on('Network.loadingFinished', (e) => {
    if (/\.wasm$|\.glb\.gz$/.test(names.get(e.requestId) ?? '')) bytes.push(e.encodedDataLength)
  })
  await page.goto(start)
  await walk(page)
  await expect.poll(() => bytes.length).toBe(2)
  expect(Math.min(...bytes)).toBeGreaterThan(100000)
  bytes = []
  await page.reload()
  await walk(page)
  await expect.poll(() => bytes.length).toBe(2)
  expect(Math.max(...bytes)).toBeLessThan(1000)
})
