import { expect, test, type Page } from './browser'
import old from './old-saves.json' with { type: 'json' }

test('보행과 지도를 오가도 렌더러를 재사용하고 위치를 복원한다', async ({ page }) => {
  await page.goto('/#walk')
  await expect(page.getByRole('button', { name: '구역 지도' })).toBeVisible({ timeout: 30000 })
  const original = await page.locator('canvas').elementHandle()
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('m')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByText('산책 계속하기').click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await expect(page.locator('canvas')).toHaveCount(1)
  expect(await original!.evaluate((el) => el.isConnected)).toBe(true)
  const marker = page.getByRole('button', { name: '지도 크게 보기' }).locator('svg')
  const initial = await marker.getAttribute('viewBox')
  await page.keyboard.down('w')
  await expect(page.locator('.status strong')).toContainText('걷기')
  await page.keyboard.down('Shift')
  await expect(page.locator('.status strong')).toContainText('달리기')
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  await expect(page.locator('.status strong')).toContainText('대기')
  const moved = await marker.getAttribute('viewBox')
  expect(moved).not.toBe(initial)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.reload()
  await expect(marker).toHaveAttribute('viewBox', moved!, { timeout: 30000 })
})

test('저장소 접근 거부 시 임시 저장 안내와 지도 닫기', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('Denied')
      },
    }),
  )
  await page.goto('/#map')
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: '닫기' }).click()
  await expect(page.locator('.status .warn')).toContainText('저장 불가')
  await expect(page).toHaveURL(/#walk$/)
})

test('경사 시험과 평지의 위치를 분리하고 지도에 접점을 표시한다', async ({ page }) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await dialog.getByRole('button', { name: '내 주변' }).click()
  await expect(dialog.getByText('산책로 합류')).toBeVisible()
  const marker = page.locator('.minimap svg')
  const flat = await marker.getAttribute('viewBox')
  await dialog.getByRole('link', { name: '모의 경사 6% 시험하기' }).click()
  const height = page.locator('.altitude')
  await expect(height).toContainText('+0.00 m', { timeout: 30000 })
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await expect(height).toContainText(/\+0\.[1-9]/, { timeout: 15000 })
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await page.keyboard.press('m')
  await dialog.getByRole('link', { name: '평지 산책으로 돌아가기' }).click()
  await expect(marker).toHaveAttribute('viewBox', flat!, { timeout: 30000 })
  await expect(height).toHaveCount(0)
})

test('지도에서 호숫길 안내를 켜고 일시정지와 지도 왕복 후 종료한다', async ({ page }) => {
  await page.goto('/#map')
  await page.getByRole('button', { name: /호숫길 안내 시작/ }).click({ timeout: 30000 })
  const guide = page.getByRole('button', { name: '호숫길 코스 지도' })
  await expect(guide).toContainText('남은 거리')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '산책 계속하기' }).click()
  await guide.click()
  await page.getByRole('button', { name: '호숫길 안내 종료' }).click()
  await expect(guide).toHaveCount(0)
})

test.describe('전망 지점', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('터치로 시선을 맞추고 감상한 뒤 같은 위치의 산책으로 돌아간다', async ({ page }) => {
    await page.goto('/#map')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 30000 })
    await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85 })
    await page.reload()
    await dialog.getByRole('button', { name: '닫기' }).tap({ timeout: 30000 })
    await page.getByRole('button', { name: /시선 맞추기/ }).tap()
    const action = page.getByRole('button', { name: /롯데월드타워 감상하기/ })
    await expect(action).toBeVisible()
    const map = page.locator('.minimap svg')
    const before = await map.getAttribute('viewBox')
    for (const [key, name] of [
      ['m', '동호와 타워 앞 지도'],
      ['Escape', '산책 일시정지'],
    ]) {
      await page.keyboard.press(key)
      await expect(dialog).toHaveAccessibleName(name)
      await page.keyboard.press('e')
      await expect(dialog).toHaveAccessibleName(name)
      await dialog.getByRole('button', { name: '닫기' }).tap()
    }
    await action.tap()
    await expect(dialog).toHaveAccessibleName('롯데월드타워')
    await page.keyboard.press('w')
    await dialog.getByRole('button', { name: '산책으로 돌아가기' }).tap()
    await expect(dialog).toBeHidden()
    await expect(map).toHaveAttribute('viewBox', before!)
    await expect(action).toHaveCount(0)
    await page.keyboard.press('m')
    await expect(dialog.locator('.legend .seen')).toHaveText('감상 완료')
  })
})

test('의뢰 수락·보류·취소는 일반 코스와 분리하고 출발점 복귀 시 초기화한다', async ({ page }) => {
  await page.goto('/#walk')
  const open = page.getByRole('button', { name: '의뢰 일지' })
  const dialog = page.getByRole('dialog')
  const accept = dialog.getByRole('button', { name: '의뢰 수락' })
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await expect(open).toBeVisible({ timeout: 30000 })
  await page.keyboard.press('q')
  await dialog.getByText('나중에 하기').click()
  await expect(progress).toHaveCount(0)
  await page.keyboard.press('m')
  await dialog.getByRole('button', { name: /호숫길 안내 시작/ }).click()
  await open.click()
  await accept.click()
  await expect(progress).toContainText('타워 감상')
  await page.keyboard.press('Escape')
  await dialog.getByText('산책 계속하기').click()
  await progress.click()
  await dialog.getByRole('button', { name: '의뢰 취소' }).click()
  await expect(page.getByRole('button', { name: '호숫길 코스 지도' })).toBeVisible()
  await open.click()
  await accept.click()
  await page.keyboard.press('Escape')
  await dialog.getByText('출발점으로 돌아가기').click()
  await open.click()
  await expect(accept).toBeVisible()
  await page.goto('/?terrain=grade#walk')
  await expect(page.locator('.altitude')).toBeVisible({ timeout: 30000 })
  await page.keyboard.press('q')
  await expect(dialog).toBeHidden()
  await expect(open).toHaveCount(0)
})

async function seed(page: Page, snapshot: object) {
  // Playwright가 이 테스트에만 할당한 브라우저에 저장한 상태를 재현한다.
  await page.evaluate(
    (snapshot) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('seoul-sim.v2.lake')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('player', 'readwrite')
          tx.objectStore('player').put(snapshot, 'south')
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
    snapshot,
  )
}

test('같은 자리에서 수락·감상·취소한 직후 새로고침해도 최신 단계가 남는다', async ({ page }) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.goto('/#walk')
  await page.reload()
  const open = page.getByRole('button', { name: '의뢰 일지' })
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await open.click({ timeout: 30000 })
  await dialog.getByText('의뢰 수락').click()
  await expect(progress).toContainText('타워 감상')
  await page.reload()
  await expect(progress).toContainText('타워 감상', { timeout: 30000 })
  await page.getByRole('button', { name: /시선 맞추기/ }).click()
  await page.keyboard.press('e')
  await expect(dialog).toHaveAccessibleName('롯데월드타워')
  await page.reload()
  await expect(progress).toContainText('호숫길 도착', { timeout: 30000 })
  await expect(page.getByRole('button', { name: /롯데월드타워 감상하기/ })).toHaveCount(0)
  await progress.click()
  await dialog.getByText('의뢰 취소').click()
  await page.reload()
  await open.click({ timeout: 30000 })
  await expect(dialog.getByText('의뢰 수락')).toBeVisible()
})

test('완료 도장은 재접속과 출발점 복귀 후에도 유지하며 알림을 반복하지 않는다', async ({ page }) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, {
    version: 1,
    x: -5.83,
    z: -23.37,
    yaw: -85,
    quest: { id: 'lake-tower', phase: 'complete' },
  })
  await page.goto('/#walk')
  for (let i = 0; i < 2; i++) {
    await page.reload()
    const open = page.getByRole('button', { name: '의뢰 일지' })
    await expect(open).toBeVisible({ timeout: 30000 })
    await expect(page.locator('.quest-notice')).toHaveCount(0)
    // 남은 의뢰가 먼저 열린다. 끝낸 의뢰는 골라서 본다.
    await expect(open).toContainText('의뢰 1/3')
    await open.click()
    await expect(dialog.getByRole('heading')).toHaveText('구름에 닿는 탑')
    await dialog.getByRole('button', { name: /호수 너머의 탑/ }).click()
    await expect(dialog.getByText('동호 산책 도장')).toBeVisible()
    await expect(dialog.getByText('의뢰 수락')).toHaveCount(0)
    await dialog.getByText('산책 계속하기').click()
    if (i === 0) {
      await page.keyboard.press('Escape')
      await dialog.getByText('출발점으로 돌아가기').click()
    }
  }
})

test('다온과 대화하면 보행과 메뉴 입력이 멈추고 닫으면 기존 안내로 돌아간다', async ({ page }) => {
  await page.goto('/#walk')
  const talk = page.getByRole('button', { name: /다온과 대화하기/ })
  const dialog = page.getByRole('dialog')
  await expect(talk).toBeVisible({ timeout: 30000 })
  const location = page.locator('.minimap svg')
  const before = await location.getAttribute('viewBox')
  await page.keyboard.press('e')
  await expect(dialog).toHaveAccessibleName(/다온/)
  for (const k of ['w', 'e', 'q', 'h', 'm']) await page.keyboard.press(k)
  await expect(dialog.getByText(/반가워요/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(location).toHaveAttribute('viewBox', before!)
  await talk.click()
  await dialog.getByText('의뢰 살펴보기').click()
  await dialog.getByText('의뢰 수락').click()
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await expect(progress).toContainText('타워 감상')
  await page.reload()
  await talk.click({ timeout: 30000 })
  await expect(dialog.getByText(/호숫가의 금색 원/)).toBeVisible()
  await dialog.getByText('대화 마치기').click()
  await expect(progress).toContainText('타워 감상')
  await talk.click()
  await dialog.getByText('의뢰 진행 보기').click()
  await dialog.getByText('의뢰 취소').click()
  await page.keyboard.down('d')
  await expect(talk).toHaveCount(0)
  await page.keyboard.up('d')
  await page.keyboard.press('e')
  await expect(dialog).toBeHidden()
  await page.goto('/?terrain=grade#walk')
  await expect(page.locator('.altitude')).toBeVisible({ timeout: 30000 })
  await expect(talk).toHaveCount(0)
})

test.describe('안내원 터치 조작', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 667 } })
  test('저장된 도장은 다시 지급하지 않고 기존 일지로 연결한다', async ({ page }) => {
    await page.goto('/#map')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 30000 })
    await seed(page, {
      version: 1,
      x: -29,
      z: -14.3,
      yaw: -12,
      quest: { id: 'lake-tower', phase: 'complete' },
    })
    // 다온이 맡은 의뢰를 모두 끝내야 도장 이야기를 한다.
    await patch(page, 'south-stamp:lake-round', { version: 1, id: 'lake-round' })
    await page.reload()
    await dialog.getByRole('button', { name: '닫기' }).tap({ timeout: 30000 })
    await page.getByRole('button', { name: /다온과 대화하기/ }).tap()
    await dialog.getByText('전망 사진 보여주기').tap()
    await expect(dialog.getByText(/아직 찍은 사진이 없네요/)).toBeVisible()
    await dialog.getByText('대화로 돌아가기').tap()
    await dialog.getByText('도장 보기').tap()
    await expect(dialog.locator('.quest-stamp')).toHaveCount(1)
    await expect(dialog.getByText('의뢰 수락')).toHaveCount(0)
    await dialog.getByText('산책 계속하기').tap()
    await expect(page.locator('.quest-notice')).toHaveCount(0)
  })
})

test('전망 사진을 찍고 앨범을 왕복하면 UI가 없는 JPEG 한 장과 의뢰 진행이 복원된다', async ({ page }) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.reload()
  await dialog.getByRole('button', { name: '닫기' }).click({ timeout: 30000 })
  await page.keyboard.press('p')
  await page.keyboard.press('l')
  await expect(dialog.getByText('첫 사진을 남겨 보세요')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('q')
  await dialog.getByText('의뢰 수락').click()
  await page.getByRole('button', { name: /시선 맞추기/ }).click()
  await page.keyboard.press('e')
  const shoot = dialog.getByRole('button', { name: /사진 촬영/ })
  await expect(shoot).toBeEnabled()
  await page.keyboard.press('p')
  await expect(dialog.getByRole('status')).toContainText('앨범에 저장했어요')
  await page.keyboard.press('l')
  const img = dialog.getByRole('img', { name: /산책하며 찍은/ })
  await expect(img).toBeVisible()
  await expect(dialog.getByRole('link', { name: '사진 다운로드' })).toHaveAttribute('download', /\.jpg$/)
  const stamp = await dialog.locator('time').getAttribute('datetime')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveAccessibleName('롯데월드타워')
  await dialog.getByRole('button', { name: /다시 촬영/ }).click()
  await expect(dialog.getByRole('status')).toContainText('앨범에 저장했어요')
  await dialog.getByRole('button', { name: '앨범' }).click()
  await expect(dialog.locator('time')).not.toHaveAttribute('datetime', stamp!)
  const latest = await dialog.locator('time').getAttribute('datetime')
  await page.reload()
  await expect(page.getByRole('button', { name: '의뢰 진행 상황' })).toContainText('호숫길 도착', {
    timeout: 30000,
  })
  await page.getByRole('button', { name: '산책 앨범' }).click()
  await expect(dialog.locator('time')).toHaveAttribute('datetime', latest!)
  await expect(img).toHaveCount(1)
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await page.goto('/?terrain=grade#walk')
  await expect(page.locator('.altitude')).toBeVisible({ timeout: 30000 })
  await page.keyboard.press('l')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: '산책 앨범' })).toHaveCount(0)
})

// 저장된 기록에서 일부 값만 바꾼다. 나머지 필드는 유지한다.
async function patch(page: Page, key: string, value: object) {
  await page.evaluate(
    ([key, value]) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('seoul-sim.v2.lake')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('player', 'readwrite')
          const records = tx.objectStore('player')
          const prior = records.get(key)
          prior.onsuccess = () => records.put({ ...prior.result, ...value }, key)
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
    [key, value] as const,
  )
}

test('개인정보 보호 창에서 사진을 저장하지 못하면 멈추지 않고 알린다', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'webkit', 'WebKit의 개인정보 보호 창만 사진을 저장하지 못한다')
  const context = await browser.newContext({ baseURL })
  const page = await context.newPage()
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.reload()
  await dialog.getByRole('button', { name: '닫기' }).click({ timeout: 30000 })
  await page.getByRole('button', { name: /시선 맞추기/ }).click()
  await page.keyboard.press('e')
  await dialog.getByRole('button', { name: /사진 촬영/ }).click()
  await expect(dialog.getByRole('status')).toContainText('저장 실패')
  await page.keyboard.press('l')
  await expect(dialog.getByRole('img', { name: /산책하며 찍은/ })).toBeVisible()
  await expect(dialog.getByRole('link', { name: '사진 다운로드' })).toBeVisible()
  await context.close()
})

test('다온에게 저장한 사진을 보여주고 대화로 돌아와도 의뢰가 바뀌지 않는다', async ({ page }) => {
  await page.goto('/#walk')
  const talk = page.getByRole('button', { name: /다온과 대화하기/ })
  const dialog = page.getByRole('dialog')
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  const show = dialog.getByRole('button', { name: '전망 사진 보여주기' })
  await talk.click({ timeout: 30000 })
  await show.click()
  await expect(dialog.getByText(/아직 찍은 사진이 없네요/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(show).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await patch(page, 'south', { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.reload()
  await page.getByRole('button', { name: '의뢰 일지' }).click({ timeout: 30000 })
  await dialog.getByText('의뢰 수락').click()
  await page.getByRole('button', { name: /시선 맞추기/ }).click()
  await page.keyboard.press('e')
  await expect(dialog.getByRole('button', { name: /사진 촬영/ })).toBeEnabled()
  await page.keyboard.press('p')
  await expect(dialog.getByRole('status')).toContainText('앨범에 저장했어요')
  await patch(page, 'south', { x: -29, z: -14.3, yaw: -12 })
  await page.reload()
  await expect(progress).toContainText('호숫길 도착', { timeout: 30000 })

  await talk.click()
  await show.click()
  const img = dialog.getByRole('img', { name: /산책하며 찍은/ })
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(dialog.getByText(/사진으로 보니 새로워요/)).toBeVisible()
  for (const k of ['w', 'e', 'q', 'l', 'p', 'm', 'h']) await page.keyboard.press(k)
  await expect(img).toBeVisible()
  await expect(dialog).toHaveAccessibleName(/다온/)
  await dialog.getByText('대화로 돌아가기').click()
  await expect(dialog.getByText(/민트색 표식을 차례로/)).toBeVisible()
  await dialog.getByText('대화 마치기').click()
  await expect(progress).toContainText('호숫길 도착')
})

test('임시 사진은 다온 앞에서 다시 저장하고 읽을 수 없는 사진은 안내한다', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'south-photo' && document.documentElement.dataset.deny) throw Error('Denied')
      return put.call(this, value, key)
    }
  })
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.goto('/#walk')
  await page.reload()
  await page.getByRole('button', { name: /시선 맞추기/ }).click({ timeout: 30000 })
  await page.evaluate(() => (document.documentElement.dataset.deny = '1'))
  await page.keyboard.press('e')
  await expect(dialog.getByRole('button', { name: /사진 촬영/ })).toBeEnabled()
  await page.keyboard.press('p')
  await expect(dialog.getByRole('status')).toContainText('저장 실패')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.keyboard.press('Escape')
  await dialog.getByText('출발점으로 돌아가기').click()

  const talk = page.getByRole('button', { name: /다온과 대화하기/ })
  const show = dialog.getByRole('button', { name: '전망 사진 보여주기' })
  const img = dialog.getByRole('img', { name: /산책하며 찍은/ })
  await talk.click()
  await show.click()
  await expect(img).toBeVisible()
  await expect(dialog.getByText(/아직 앨범에 저장되지 않았어요/)).toBeVisible()
  await page.evaluate(() => delete document.documentElement.dataset.deny)
  await dialog.getByText('저장 다시 시도').click()
  await expect(dialog.getByText(/사진으로 보니 새로워요/)).toBeVisible()
  await expect(dialog.getByText('저장 다시 시도')).toHaveCount(0)
  await page.reload()
  await talk.click({ timeout: 30000 })
  await show.click()
  await expect(img).toBeVisible()

  // 형식은 맞지만 해독할 수 없는 JPEG
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.open('seoul-sim.v2.lake')
        request.onsuccess = () => {
          const tx = request.result.transaction('player', 'readwrite')
          const blob = new Blob(['x'], { type: 'image/jpeg' })
          tx.objectStore('player').put({ blob, takenAt: 1, width: 9, height: 9 }, 'south-photo')
          tx.oncomplete = () => {
            request.result.close()
            resolve()
          }
        }
      }),
  )
  await page.reload()
  await talk.click({ timeout: 30000 })
  await show.click()
  await expect(dialog.getByText(/사진이 열리지 않네요/)).toBeVisible()
  await expect(img).toHaveCount(0)

  // 기록 자체가 잘못되면 다시 불러올 수 있다.
  await patch(page, 'south-photo', { width: -1 })
  await page.reload()
  await talk.click({ timeout: 30000 })
  await show.click()
  await expect(dialog.getByText(/사진이 열리지 않네요/)).toBeVisible()
  await dialog.getByText('다시 불러오기').click()
  await expect(dialog.getByText(/사진이 열리지 않네요/)).toBeVisible()
  await dialog.getByText('대화로 돌아가기').click()
  await expect(dialog.getByText('의뢰 살펴보기')).toBeVisible()
})

test('완주한 뒤 다시 찍은 사진을 보여줘도 도장은 하나이고 완료 알림이 반복되지 않는다', async ({
  page,
}) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  const quest = { id: 'lake-tower', phase: 'complete' }
  await seed(page, { version: 1, x: -5.83, z: -23.37, yaw: -85, quest })
  await patch(page, 'south-stamp:lake-round', { version: 1, id: 'lake-round' })
  await page.goto('/#walk')
  await page.reload()
  await page.getByRole('button', { name: /시선 맞추기/ }).click({ timeout: 30000 })
  await page.keyboard.press('e')
  await dialog.getByRole('button', { name: /사진 촬영/ }).click()
  await expect(dialog.getByRole('status')).toContainText('앨범에 저장했어요')
  await page.setViewportSize({ width: 500, height: 800 })
  await dialog.getByRole('button', { name: /다시 촬영/ }).click()
  await expect(dialog.getByRole('status')).toContainText('앨범에 저장했어요')
  await patch(page, 'south', { x: -29, z: -14.3, yaw: -12 })
  await page.reload()

  await page.getByRole('button', { name: /다온과 대화하기/ }).click({ timeout: 30000 })
  await dialog.getByRole('button', { name: '전망 사진 보여주기' }).click()
  const img = dialog.getByRole('img', { name: /산책하며 찍은/ })
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
    .toEqual([500, 800])
  await dialog.getByText('대화로 돌아가기').click()
  await expect(page.locator('.quest-notice')).toHaveCount(0)
  await dialog.getByText('도장 보기').click()
  await expect(dialog.getByText('동호 한 바퀴 도장')).toHaveCount(1)
  await dialog.getByRole('button', { name: /호수 너머의 탑/ }).click()
  await expect(dialog.getByText('동호 산책 도장')).toHaveCount(1)
  await expect(dialog.getByText('의뢰 수락')).toHaveCount(0)
})

test('첫 입력 뒤에만 소리를 켜고 멈춘 화면에서는 정지하며 음소거를 복원한다', async ({ page }) => {
  test.skip(await page.evaluate(() => !('AudioContext' in window)), 'Windows용 WebKit에는 소리 기능이 없다')
  await page.addInitScript(() => {
    const w = window as unknown as { audio: AudioContext[]; taps: number; peak: () => number }
    w.audio = []
    w.taps = 0
    const Native = AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        w.audio.push(this)
      }
      createBufferSource() {
        w.taps++
        return super.createBufferSource()
      }
    }
    // 스피커로 나가는 신호를 실제로 잰다.
    const connect = AudioNode.prototype.connect as (...args: unknown[]) => AudioNode
    let meter: AnalyserNode | undefined
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        meter = new AnalyserNode(this.context, { fftSize: 8192 })
        connect.call(this, meter)
      }
      return connect.apply(this, args)
    } as typeof AudioNode.prototype.connect
    w.peak = () => {
      if (!meter) return 0
      const data = new Float32Array(meter.fftSize)
      meter.getFloatTimeDomainData(data)
      return Math.max(...data.map(Math.abs))
    }
  })
  const state = () =>
    page.evaluate(() => {
      const { audio } = window as unknown as { audio: AudioContext[] }
      return audio.map((ctx) => ctx.state).join()
    })
  const taps = () => page.evaluate(() => (window as unknown as { taps: number }).taps)
  const peak = () => page.evaluate(() => (window as unknown as { peak: () => number }).peak())
  const dialog = page.getByRole('dialog')
  const sound = page.getByRole('navigation').getByRole('button', { name: '소리' })
  await page.goto('/#walk')
  await expect(sound).toHaveAttribute('aria-pressed', 'true', { timeout: 30000 })
  expect(await state()).toBe('')

  // 물소리 하나로 시작하고, 걸으면 발소리가 더해진다.
  await page.keyboard.press('Shift')
  await expect.poll(state).toBe('running')
  await expect.poll(peak).toBeGreaterThan(0.005)
  expect(await taps()).toBe(1)
  await page.keyboard.down('d')
  await expect.poll(taps, { timeout: 15000 }).toBeGreaterThan(3)
  expect(await peak()).toBeLessThan(1)
  await page.keyboard.up('d')

  for (const [open, close] of [
    ['m', 'm'],
    ['Escape', 'Escape'],
    ['h', 'h'],
  ]) {
    await page.keyboard.press(open)
    await expect(dialog).toBeVisible()
    await expect.poll(state).toBe('suspended')
    await page.keyboard.press(close)
    await expect(dialog).toBeHidden()
    await expect.poll(state).toBe('running')
  }

  await page.keyboard.press('n')
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(state).toBe('suspended')
  await page.reload()
  await expect(sound).toHaveAttribute('aria-pressed', 'false', { timeout: 30000 })
  await page.keyboard.press('Shift')
  expect(await state()).toBe('')

  // 음소거 상태에서 음량을 올리면 다시 켜지고, 닫을 때까지는 확인음 뒤에 멈춘다.
  await page.keyboard.press('Escape')
  const volume = dialog.getByRole('slider', { name: '음량' })
  await expect(volume).toHaveValue('0')
  await volume.fill('80')
  await expect(dialog.getByText('80%')).toBeVisible()
  await expect.poll(state).toBe('suspended')
  await page.keyboard.press('Escape')
  await expect.poll(state).toBe('running')
  await page.reload()
  await page.getByRole('button', { name: '일시정지' }).click({ timeout: 30000 })
  await expect(volume).toHaveValue('80')
})

test('다온과 대화할 때는 조용하고 타워를 감상할 때는 물소리가 이어진다', async ({ page }) => {
  test.skip(await page.evaluate(() => !('AudioContext' in window)), 'Windows용 WebKit에는 소리 기능이 없다')
  await page.addInitScript(() => {
    const Native = AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        Object.assign(window, { audio: this })
      }
    }
  })
  const state = () =>
    page.evaluate(() => (window as unknown as { audio?: AudioContext }).audio?.state ?? 'none')
  const dialog = page.getByRole('dialog')
  await page.goto('/#walk')
  await page.getByRole('button', { name: /다온과 대화하기/ }).click({ timeout: 30000 })
  await expect(dialog).toBeVisible()
  await expect.poll(state).toMatch(/none|suspended/)
  await page.keyboard.press('n')
  await expect(dialog.getByText(/반가워요/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift')
  await expect.poll(state).toBe('running')

  await patch(page, 'south', { version: 1, x: -5.83, z: -23.37, yaw: -85 })
  await page.reload()
  await page.getByRole('button', { name: /시선 맞추기/ }).click({ timeout: 30000 })
  await page.keyboard.press('e')
  await expect(dialog.getByRole('button', { name: /사진 촬영/ })).toBeEnabled()
  await expect.poll(state).toBe('running')
  // 정지 예약 시간이 지난 뒤에도 이어지는지 본다.
  await page.waitForTimeout(400)
  expect(await state()).toBe('running')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

// 지도에서 저장 위치를 바꾼 뒤 다시 접속한다.
async function openAt(page: Page, x: number, z: number) {
  await page.goto('/#map')
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 30000 })
  await seed(page, { version: 1, x, z, yaw: 0 })
  await page.goto('/?at#walk')
  await expect(page.locator('.status')).toBeVisible({ timeout: 30000 })
}
const position = async (page: Page) => {
  const [x, z, w, h] = (await page.locator('.minimap svg').getAttribute('viewBox'))!.split(' ').map(Number)
  return { x: x + w / 2, z: z + h / 2 }
}

test('읽지 못한 구역 앞에서 멈추고 연결이 돌아오면 이어서 걷는다', async ({ page }) => {
  // 7번째 열은 X 200m에서 시작한다.
  await page.route(/tile-7-/, (route) => route.abort())
  // 시작 위치의 옆 칸까지는 반드시 읽어야 하므로 두 칸 앞에서 출발한다.
  await openAt(page, 148, -30)
  const notice = page.getByText('앞쪽 구역을 불러오고 있습니다')
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  await expect(notice).toBeVisible({ timeout: 35000 })
  await page.waitForTimeout(1000)
  const stopped = await position(page)
  expect(stopped.x).toBeGreaterThan(198)
  expect(stopped.x).toBeLessThan(200)
  await page.unroute(/tile-7-/)
  await expect(notice).toBeHidden({ timeout: 10000 })
  await expect.poll(async () => (await position(page)).x, { timeout: 15000 }).toBeGreaterThan(204)
  await page.keyboard.up('d')
  await page.keyboard.up('Shift')
})

test('구역 경계를 다섯 번 왕복해도 GPU 버퍼가 늘지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const live = new Set<unknown>()
    const { createBuffer, deleteBuffer } = gl
    gl.createBuffer = function () {
      const buffer = createBuffer.call(this)
      live.add(buffer)
      return buffer
    }
    gl.deleteBuffer = function (buffer) {
      live.delete(buffer)
      deleteBuffer.call(this, buffer)
    }
    Object.assign(window, { buffers: () => live.size })
  })
  // 5번째 열과 6번째 열의 경계는 X 100m다.
  await openAt(page, 97, -40)
  const counts: number[] = []
  const cross = async (key: 'a' | 'd') => {
    await page.keyboard.down(key)
    await expect
      .poll(async () => ((await position(page)).x - 100) * (key === 'd' ? 1 : -1), { timeout: 15000, intervals: [50] })
      .toBeGreaterThan(1.5)
    await page.keyboard.up(key)
    await page.waitForTimeout(300)
  }
  for (let i = 0; i < 5; i++) {
    await cross('d')
    // 물가가 화면에 들어오도록 같은 방향을 바라본 채 센다.
    await cross('a')
    counts.push(await page.evaluate(() => (window as unknown as { buffers(): number }).buffers()))
  }
  expect(counts[0]).toBeGreaterThan(10)
  expect(Math.max(...counts.slice(1)) - Math.min(...counts.slice(1)), counts.join()).toBeLessThanOrEqual(4)
  expect(counts.at(-1)! - counts[1], counts.join()).toBeLessThanOrEqual(0)
})

// 큰 지도에서 내 위치 표식의 중심을 지도 좌표로 되돌린다.
const marked = (page: Page) =>
  page.locator('.bigmap svg').evaluate((svg: SVGSVGElement) => {
    const me = svg.querySelector('.me')!.getBoundingClientRect()
    const p = new DOMPoint(me.x + me.width / 2, me.y + me.height / 2)
    const { x, y } = p.matrixTransform(svg.getScreenCTM()!.inverse())
    const map = svg.getBoundingClientRect()
    return {
      x,
      z: y,
      inside: p.x > map.left && p.x < map.right && p.y > map.top && p.y < map.bottom,
      metre: svg.getScreenCTM()!.a,
    }
  })

for (const [name, x, z] of [
  ['북', 36, -440],
  ['남', 220, 45],
  ['서', -145, 30],
  ['동', 390, -260],
] as const)
  test(`${name}쪽 끝에 저장한 위치를 복원하고 두 지도에 같은 곳을 표시한다`, async ({ page }) => {
    await openAt(page, x, z)
    const here = await position(page)
    expect(Math.hypot(here.x - x, here.z - z)).toBeLessThan(0.05)
    await page.keyboard.press('m')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toHaveAccessibleName('동호와 타워 앞 지도')
    for (const [button, label] of [
      ['전체', /^전체 지도/],
      ['내 주변', /^주변 지도/],
    ] as const) {
      await dialog.getByRole('button', { name: button, exact: true }).click()
      await expect(dialog.getByRole('img', { name: label })).toBeVisible()
      const at = await marked(page)
      expect(at.inside).toBe(true)
      // 화면에서 1.5픽셀 안쪽의 오차만 허용한다.
      expect(Math.hypot(at.x - x, at.z - z) * at.metre).toBeLessThan(1.5)
    }
  })

for (const [width, height] of [
  [1280, 720],
  [390, 844],
  [740, 360],
  [320, 568],
])
  test(`${width}×${height} 화면에서 지도 전체와 글자를 읽을 수 있다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#map')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible({ timeout: 30000 })
    const result = await dialog.evaluate((el) => {
      const box = (e: Element) => e.getBoundingClientRect()
      const map = box(el.querySelector('.bigmap')!)
      return {
        map: { left: map.left, top: map.top, right: map.right, bottom: map.bottom },
        sideways: el.scrollWidth - el.clientWidth,
        texts: [...el.querySelectorAll('.bigmap > svg text')].map((t) => box(t).height),
        bottom: box(el).bottom,
      }
    })
    expect(result.map.left).toBeGreaterThanOrEqual(0)
    expect(result.map.top).toBeGreaterThanOrEqual(0)
    expect(result.map.right).toBeLessThanOrEqual(width)
    expect(result.map.bottom).toBeLessThanOrEqual(result.bottom)
    expect(result.bottom).toBeLessThanOrEqual(height)
    expect(result.map.right - result.map.left).toBeGreaterThan(230)
    expect(result.sideways).toBe(0)
    expect(Math.min(...result.texts)).toBeGreaterThan(9)
    await dialog.getByRole('button', { name: '산책 계속하기' }).click()
    await expect(dialog).toBeHidden()
  })

for (const [label, key] of [
  ['시계 방향', 'd'],
  ['반시계 방향', 'a'],
] as const)
  test(`동호 한 바퀴를 ${label}으로 시작해 표식을 지나고 그만둔다`, async ({ page }) => {
    // 북쪽 산책로 위. 시계 방향이면 동쪽, 반시계 방향이면 서쪽으로 출발한다.
    await openAt(page, 150, -231)
    await page.keyboard.press('m')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('동호 한 바퀴', { exact: true })).toBeVisible()
    await dialog.getByRole('button', { name: label, exact: true }).click()
    const guide = page.getByRole('button', { name: '동호 한 바퀴 코스 지도' })
    await expect(guide).toContainText('한 바퀴 · 북측')
    const meters = async () => Number(/([\d.]+) m/.exec((await guide.textContent())!)![1])
    const before = await meters()
    expect(before).toBeGreaterThan(1150)
    const x = async (selector: string) => Number(await page.locator(selector).getAttribute('cx'))
    const target = await x('.minimap .next')
    if (key === 'd') expect(target).toBeGreaterThan(151)
    else expect(target).toBeLessThan(149)
    await page.keyboard.down('Shift')
    await page.keyboard.down(key)
    await expect.poll(() => x('.minimap .next'), { timeout: 20000 }).not.toBe(target)
    await page.keyboard.up(key)
    await page.keyboard.up('Shift')
    expect(await meters()).toBeLessThan(before - 5)
    await guide.click()
    await expect(dialog.locator('.bigmap .left')).toHaveCount(1)
    await dialog.getByRole('button', { name: '동호 한 바퀴 안내 종료' }).click()
    await expect(guide).toHaveCount(0)
    await expect(page.locator('.minimap .next')).toHaveCount(0)
  })

test('한 바퀴 도중 의뢰를 수락하고 취소하면 걷던 코스로 돌아온다', async ({ page }) => {
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '반시계 방향' }).click({ timeout: 30000 })
  const guide = page.getByRole('button', { name: '동호 한 바퀴 코스 지도' })
  await expect(guide).toContainText('출발점까지')
  await page.keyboard.press('q')
  await dialog.getByRole('button', { name: /수락/ }).click()
  await expect(page.getByRole('button', { name: '의뢰 진행 상황' })).toContainText('타워 감상')
  await expect(guide).toHaveCount(0)
  await page.keyboard.press('m')
  await expect(dialog.getByRole('button', { name: '시계 방향', exact: true })).toHaveCount(0)
  await page.keyboard.press('m')
  await page.keyboard.press('q')
  await dialog.getByRole('button', { name: /취소|그만/ }).click()
  await expect(guide).toContainText('출발점까지')
})

test('타워 동문까지 걸어가면 벽에서 멈추고 위치를 복원한다', async ({ page }) => {
  await openAt(page, 33, -368.6)
  await expect(page.locator('h1')).toContainText('롯데월드타워 앞')
  const from = await position(page)
  await page.keyboard.down('Shift')
  await page.keyboard.down('a')
  await expect.poll(async () => (await position(page)).x, { timeout: 20000 }).toBeLessThan(from.x - 15)
  // 벽에 닿은 뒤에는 더 나아가지 않는다.
  await page.waitForTimeout(3000)
  await page.keyboard.up('a')
  await page.keyboard.up('Shift')
  await expect(page.locator('.status strong')).toContainText('대기')
  const wall = await position(page)
  expect(wall.x).toBeGreaterThan(11)
  // 벽에 붙은 자리는 저장하지 않으므로 한 걸음 물러선다.
  await page.keyboard.down('d')
  await expect.poll(async () => (await position(page)).x).toBeGreaterThan(wall.x + 0.8)
  await page.keyboard.up('d')
  await expect(page.locator('.status strong')).toContainText('대기')
  const stand = await position(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('.status')).toContainText('저장 완료')
  await page.goto('/?back#walk')
  await expect(page.locator('.status')).toBeVisible({ timeout: 30000 })
  const back = await position(page)
  expect(Math.hypot(back.x - stand.x, back.z - stand.z)).toBeLessThan(0.1)
})

test('이전 버전에서 진행하던 의뢰를 이어서 끝내고 도장을 한 번만 알린다', async ({ page }) => {
  // D19 이전 코드가 저장한 기록에서 마지막 표식만 남겨 둔다.
  const { south } = old.walk
  const [, ...points]: [number, ...[number, number][]] = JSON.parse(south.quest.route)
  const [[ax, az], [bx, bz]] = points.slice(-2)
  const quest = { ...south.quest, next: points.length - 1 }
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { ...south, x: (ax + bx) / 2, z: (az + bz) / 2, yaw: 0, quest })
  await page.goto('/?old#walk')
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await expect(progress).toContainText('2/2 · 호숫길 도착', { timeout: 30000 })
  await page.keyboard.down('d')
  const notice = page.locator('.quest-notice')
  await expect(notice).toContainText('동호 산책 도장 보기', { timeout: 20000 })
  await page.keyboard.up('d')
  await expect(progress).toHaveCount(0)
  await notice.click()
  await expect(dialog.getByText('2 / 2')).toBeVisible()
  await expect(dialog.locator('.quest-stamp')).toContainText('두 목표를 모두 달성했어요.')
  await dialog.getByText('산책 계속하기').click()
  await expect(notice).toHaveCount(0)
  await expect(page.getByRole('button', { name: '의뢰 일지' })).toContainText('의뢰 1/3')
  await page.reload()
  await expect(page.getByRole('button', { name: '의뢰 일지' })).toContainText('의뢰 1/3', { timeout: 30000 })
  await expect(notice).toHaveCount(0)
})

test('마루와 다온은 각자의 이야기만 하고 의뢰 진행은 다온에게만 남는다', async ({ page }) => {
  // 다온의 의뢰를 진행하던 기록으로 타워 앞에서 시작한다.
  await page.goto('/#map')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible({ timeout: 30000 })
  await seed(page, { ...old.view.south, x: 33, z: -371, yaw: 0 })
  await page.goto('/?maru#walk')
  const maru = page.getByRole('button', { name: /마루와 대화하기/ })
  await expect(maru).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('button', { name: /다온과 대화하기/ })).toHaveCount(0)
  await page.keyboard.press('e')
  await expect(dialog).toHaveAccessibleName(/마루 타워 앞 안내원/)
  const line = dialog.locator('#host-line')
  await expect(line).toContainText('까치 마루')
  await expect(dialog.getByText('의뢰 살펴보기')).toBeVisible()
  await expect(dialog.getByRole('button', { name: /사진/ })).toHaveCount(0)
  await dialog.getByText('타워 이야기 듣기').click()
  await expect(line).toContainText('555m')
  await dialog.getByText('다른 이야기 듣기').click()
  await expect(line).toContainText('동문 앞')
  await dialog.getByText('대화 마치기').click()
  await expect(page.getByRole('button', { name: '의뢰 진행 상황' })).toContainText('타워 감상')
  // 다시 말을 걸면 인사부터 시작한다.
  await maru.click()
  await expect(line).toContainText('까치 마루')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.keyboard.press('m')
  for (const name of ['다온', '마루'])
    await expect(dialog.locator('title', { hasText: '산책 안내원 ' + name })).toHaveCount(1)
  // 출발점으로 돌아가 다온에게 말을 걸면 마루의 이야기가 남지 않는다.
  await seed(page, { ...old.view.south, x: -29, z: -14.3, yaw: -12 })
  await page.goto('/?daon#walk')
  await page.getByRole('button', { name: /다온과 대화하기/ }).click({ timeout: 30000 })
  await expect(dialog).toHaveAccessibleName(/다온 동호 산책 안내원/)
  await expect(line).toContainText('호숫가의 금색 원')
  await expect(dialog.getByText('이야기 듣기')).toHaveCount(0)
  await expect(dialog.getByText('전망 사진 보여주기')).toBeVisible()
})

// 저장한 위치와 진행 중인 의뢰를 읽는다.
type Saved = { x: number; z: number; quest: { id: string; phase: string; route: string; next: number } }
async function saved(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Saved>((resolve) => {
        const request = indexedDB.open('seoul-sim.v2.lake')
        request.onsuccess = () => {
          const get = request.result.transaction('player').objectStore('player').get('south')
          get.onsuccess = () => {
            request.result.close()
            resolve(get.result)
          }
        }
      }),
  )
}

test('마루의 의뢰를 먼저 끝내고 다온의 의뢰로 이어 가며 도장 두 개를 모은다', async ({ page }) => {
  await openAt(page, 33, -371)
  const dialog = page.getByRole('dialog')
  const open = page.getByRole('button', { name: '의뢰 일지' })
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await expect(open).toContainText('의뢰 0/3')
  await page.getByRole('button', { name: /마루와 대화하기/ }).click()
  await dialog.getByText('의뢰 살펴보기').click()
  await expect(dialog.getByRole('heading')).toHaveText('구름에 닿는 탑')
  await dialog.getByText('의뢰 수락').click()
  await expect(progress).toContainText('1/2 · 꼭대기 보기')

  // 진행 중에는 다른 의뢰를 받을 수 없고, 진행 중인 의뢰로 돌아갈 수 있다.
  await page.keyboard.press('q')
  const tabs = dialog.getByRole('group', { name: '의뢰 고르기' })
  await expect(tabs.getByRole('button')).toHaveText([
    /호수 너머의 탑.*받지 않음/,
    /구름에 닿는 탑.*진행 중/,
    /호수를 안은 길.*받지 않음/,
  ])
  await tabs.getByRole('button', { name: /호수 너머의 탑/ }).click()
  await expect(dialog.getByRole('status')).toContainText('‘구름에 닿는 탑’ 의뢰를 진행하고 있어요')
  await expect(dialog.getByText('의뢰 수락')).toHaveCount(0)
  await dialog.getByText('진행 중인 의뢰 보기').click()
  await expect(dialog.getByRole('heading')).toHaveText('구름에 닿는 탑')

  // 동문 앞에서 꼭대기를 감상한다. 창이 열려 게임이 멈춘 동안 저장 위치를 바꾼다.
  await patch(page, 'south', { x: 25, z: -370 })
  await page.reload()
  const aim = page.getByRole('button', { name: /시선 맞추기/ })
  await aim.click({ timeout: 30000 })
  await page.getByRole('button', { name: /꼭대기 올려다보기/ }).click()
  await expect(dialog).toHaveAccessibleName('롯데월드타워')
  await expect(dialog.getByText('롯데월드타워 동문 앞')).toBeVisible()
  await page.reload()
  await expect(progress).toContainText('2/2 · 호숫가 도착', { timeout: 30000 })
  await expect(aim).toHaveCount(0)

  // 마지막 표식 하나를 남긴 곳에서 이어 간다.
  const { route } = (await saved(page)).quest
  const next = JSON.parse(route).length - 2
  await patch(page, 'south', { x: 127, z: -233, yaw: 0, quest: { id: 'sky-tower', phase: 'down', route, next } })
  await page.reload()
  await expect(progress).toBeVisible({ timeout: 30000 })
  await page.keyboard.down('d')
  const notice = page.locator('.quest-notice')
  await expect(notice).toContainText('타워길 산책 도장 보기', { timeout: 20000 })
  await page.keyboard.up('d')
  await notice.click()
  await expect(dialog.locator('.quest-stamp')).toContainText('타워길 산책 도장')
  await dialog.getByText('산책 계속하기').click()
  await expect(open).toContainText('의뢰 1/3')

  // 이어서 다온의 의뢰를 받으면 호수를 돌아가는 길로 안내한다.
  await page.keyboard.press('q')
  await expect(dialog.getByRole('heading')).toHaveText('호수 너머의 탑')
  await dialog.getByText('의뢰 수락').click()
  await expect(progress).toContainText('1/2 · 타워 감상')
  await page.keyboard.press('m')
  await expect(dialog.locator('.bigmap .way')).toHaveCount(1)
  await patch(page, 'south', { quest: { id: 'lake-tower', phase: 'complete' } })
  await page.goto('/?both#walk')
  await expect(open).toContainText('의뢰 2/3', { timeout: 30000 })
  await page.keyboard.press('q')
  for (const name of ['호수 너머의 탑', '구름에 닿는 탑']) {
    await tabs.getByRole('button', { name: new RegExp(name) }).click()
    await expect(dialog.locator('.quest-stamp')).toHaveCount(1)
  }
})

test('호숫길을 끝내면 다온이 한 바퀴를 권하고 세 목표를 마치면 모든 의뢰가 끝난다', async ({ page }) => {
  await openAt(page, -29, -14.3)
  const dialog = page.getByRole('dialog')
  const open = page.getByRole('button', { name: '의뢰 일지' })
  const progress = page.getByRole('button', { name: '의뢰 진행 상황' })
  await page.keyboard.press('m')
  for (const id of ['lake-tower', 'sky-tower'])
    await patch(page, id === 'lake-tower' ? 'south-stamp' : 'south-stamp:' + id, { version: 1, id })
  await page.goto('/?round#walk')
  await expect(open).toContainText('의뢰 2/3', { timeout: 30000 })
  await page.getByRole('button', { name: /다온과 대화하기/ }).click()
  await expect(dialog.locator('#host-line')).toContainText('호숫길 끝까지 다녀오셨군요')
  await dialog.getByText('의뢰 살펴보기').click()
  await expect(dialog.getByRole('heading')).toHaveText('호수를 안은 길')
  await expect(dialog.getByRole('listitem')).toHaveCount(3)
  await dialog.getByText('의뢰 수락').click()
  await expect(progress).toContainText('1/3 · 동쪽 끝 감상')

  // 창이 열려 게임이 멈춘 동안 저장 기록을 다음 표식 앞으로 옮긴다.
  await page.keyboard.press('q')
  const { quest } = await saved(page)
  const [east, north, ...points] = JSON.parse(quest.route)
  const jump = async (at: [number, number], phase: string, next: number) => {
    await patch(page, 'south', { x: at[0], z: at[1], yaw: 0, quest: { ...quest, phase, next } })
    await page.reload()
  }
  await jump(points[east], 'east', east)
  await page.getByRole('button', { name: /호수와 타워는 .*시선 맞추기/ }).click({ timeout: 30000 })
  await page.getByRole('button', { name: /호수와 타워 감상하기/ }).click()
  await expect(dialog.getByText('석촌호수 동호 · 동쪽 끝')).toBeVisible()
  await expect(dialog.getByText('다음 목표는 타워길 앞까지 걷기')).toBeVisible()
  await page.reload()
  await expect(progress).toContainText('2/3 · 북쪽 물가 도착', { timeout: 30000 })

  await page.keyboard.press('q')
  await expect(dialog.locator('li.checked')).toHaveCount(1)
  await jump([points[north][0] + 10, points[north][1] - 1], 'north', north)
  await expect(progress).toContainText('2/3', { timeout: 30000 })
  await page.keyboard.down('a')
  await expect(progress).toContainText('3/3 · 다온에게 돌아가기', { timeout: 20000 })
  await page.keyboard.up('a')

  await page.keyboard.press('q')
  await expect(dialog.locator('li.checked')).toHaveCount(2)
  const last = points.length - 1
  await jump([points[last][0] - 10, points[last][1] + 0.7], 'home', last)
  await expect(progress).toContainText('3/3', { timeout: 30000 })
  await page.keyboard.down('d')
  const notice = page.locator('.quest-notice')
  await expect(notice).toContainText('동호 한 바퀴 도장 보기', { timeout: 20000 })
  await page.keyboard.up('d')
  await notice.click()
  await expect(dialog.locator('.quest-stamp')).toContainText('동호 한 바퀴 도장')
  for (const [name, stamp] of [
    ['호수 너머의 탑', '동호 산책 도장'],
    ['구름에 닿는 탑', '타워길 산책 도장'],
  ]) {
    await dialog.getByRole('button', { name: new RegExp(name) }).click()
    await expect(dialog.locator('.quest-stamp')).toContainText(stamp)
  }
  await expect(dialog.getByText('의뢰를 모두 마쳤어요!')).toBeVisible()
  await dialog.getByText('산책 계속하기').click()
  await expect(open).toContainText('의뢰 완료')
  await page.reload()
  await expect(open).toContainText('의뢰 완료', { timeout: 30000 })
  await expect(notice).toHaveCount(0)
})

test('R로 Shift를 누르지 않고 계속 달리고 창을 열었다 닫아도 유지한다', async ({ page }) => {
  await openAt(page, 60, -31.5)
  const status = page.locator('.status')
  const hint = page.locator('.hints .on')
  await page.keyboard.down('d')
  await expect(status).toContainText('걷기')
  await page.keyboard.press('r')
  await expect(status).toContainText('달리기')
  await expect(hint).toContainText('계속 달리기')
  await page.keyboard.up('d')
  await page.keyboard.press('q')
  await page.keyboard.press('r')
  await page.keyboard.press('q')
  await page.keyboard.down('d')
  await expect(status).toContainText('달리기')
  await page.keyboard.press('r')
  await expect(status).toContainText('걷기')
  await expect(hint).toHaveCount(0)
  await page.keyboard.up('d')
})

for (const [width, height] of [
  [320, 568],
  [740, 360],
])
  test(`${width}×${height} 화면에서 일지를 내리지 않아도 수락과 취소 단추가 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openAt(page, 33, -371)
    const dialog = page.getByRole('dialog')
    await page.keyboard.press('q')
    await dialog.getByRole('button', { name: /호수를 안은 길/ }).click()
    for (const name of ['의뢰 수락', '나중에 하기'])
      await expect(dialog.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
    // 고정한 단추가 마지막 목표를 가리지 않도록 끝까지 내릴 수 있다.
    const last = dialog.getByRole('listitem').last()
    await dialog.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    const [item, bar] = await Promise.all([last.boundingBox(), dialog.locator('.quest-actions').boundingBox()])
    expect(item!.y + item!.height).toBeLessThanOrEqual(bar!.y)
    await dialog.getByRole('button', { name: '의뢰 수락' }).click()
    await page.keyboard.press('q')
    await expect(dialog.getByRole('button', { name: '의뢰 취소' })).toBeInViewport({ ratio: 1 })
  })

test('꼭대기에 시선을 맞춘 뒤 걸으면 시선이 원래 높이로 돌아온다', async ({ page }) => {
  await openAt(page, 25, -370)
  const lookout = page.locator('.lookout')
  await page.getByRole('button', { name: /시선 맞추기/ }).click()
  await expect(lookout).toContainText('꼭대기 올려다보기')
  // 걷기 전에 마우스로 방향을 돌려 보는 일이 많다.
  await page.mouse.move(640, 300)
  await page.mouse.down()
  await page.mouse.move(800, 300, { steps: 4 })
  await page.mouse.move(640, 300, { steps: 4 })
  await page.mouse.up()
  await expect(lookout).toContainText('꼭대기 올려다보기')
  // 원 안에서 조금만 걷는다. 시선이 내려오면 다시 위쪽을 보라고 안내한다.
  await page.keyboard.down('a')
  await page.waitForTimeout(700)
  await page.keyboard.up('a')
  await expect(lookout).toContainText('꼭대기는 위쪽에 있어요')
})
