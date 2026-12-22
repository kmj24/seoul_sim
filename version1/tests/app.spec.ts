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
  await expect(page.getByText(/저장 불가/)).toBeVisible()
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
    await expect(dialog.getByText('감상 완료')).toBeVisible()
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
