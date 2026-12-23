import { expect, test, type Page } from '@playwright/test'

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
      ['m', '동호 남측 지도'],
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
        const request = indexedDB.open('seoul-sim.v1.lake', 1)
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
    await open.click()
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
  const img = dialog.getByRole('img', { name: /동호에서 바라본/ })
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
        const request = indexedDB.open('seoul-sim.v1.lake', 1)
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
  const img = dialog.getByRole('img', { name: /동호에서 바라본/ })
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
  const img = dialog.getByRole('img', { name: /동호에서 바라본/ })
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
        const request = indexedDB.open('seoul-sim.v1.lake', 1)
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
  const img = dialog.getByRole('img', { name: /동호에서 바라본/ })
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
    .toEqual([500, 800])
  await dialog.getByText('대화로 돌아가기').click()
  await expect(page.locator('.quest-notice')).toHaveCount(0)
  await dialog.getByText('도장 보기').click()
  await expect(dialog.getByText('동호 산책 도장')).toHaveCount(1)
  await expect(dialog.getByText('의뢰 수락')).toHaveCount(0)
})

test('첫 입력 뒤에만 소리를 켜고 멈춘 화면에서는 정지하며 음소거를 복원한다', async ({ page }) => {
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
