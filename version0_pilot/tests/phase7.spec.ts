import { test, expect } from '@playwright/test'

test('광장 대화, 시민 이동, 북쪽 보행과 재진입', async ({ page }) => {
  await page.goto('/#07-npc')
  const talk = page.getByRole('button', { name: '안내원 하늘 · E 대화' })
  await expect(talk).toBeEnabled()
  const citizen = page.locator('circle[aria-label="시민 봄"]')
  const start = await citizen.getAttribute('cy')
  await expect.poll(() => citizen.getAttribute('cy')).not.toBe(start)
  await page.keyboard.press('e')
  const dialog = page.getByRole('dialog', { name: '안내원 하늘' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(dialog).toBeHidden()
  const player = page.locator('.district-map g[aria-label="내 위치"]')
  const before = (await player.boundingBox())!
  await page.keyboard.down('w')
  await expect.poll(async () => (await player.boundingBox())?.y).toBeLessThan(before.y - 6)
  await page.keyboard.up('w')
  await page.getByRole('button', { name: '광장으로' }).click()
  await talk.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'P4 가상 도시' }).click()
  await page.getByRole('link', { name: 'P7 NPC와 지도' }).click()
  await expect(talk).toBeEnabled()
  await expect(page.locator('canvas')).toHaveCount(1)
})

for (const early of [false, true]) {
  test(early ? '선촬영 후 수락과 보고' : '의뢰 수락, 하늘 촬영 실패, 전경 촬영과 보상', async ({ page }) => {
    if (early) await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/#07-npc')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const guide = button('안내원 하늘 · E 대화')
    await expect(guide).toBeEnabled()
    if (!early) {
      await guide.click()
      await button('의뢰 수락').click()
      await expect(page.getByText('의뢰 진행 중')).toBeVisible()
    }
    await button('호수 전망점').click()
    await page.keyboard.press('c')
    await expect(page.getByText('호수 전경 카메라')).toBeVisible()
    if (!early) {
      await page.getByRole('slider', { name: '상하' }).press('End')
      await button('촬영 · Space').click()
      await expect(page.getByRole('status')).toContainText('촬영 실패')
      await button('구도 초기화').click()
    }
    await expect(page.getByText('타워 상단 · 보임')).toBeVisible()
    await expect(page.getByText('수면 · 보임')).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.getByRole('img', { name: '타워와 호수를 촬영한 사진' })).toBeVisible()
    await expect(page.getByText('저장 완료')).toBeVisible()
    await page.reload()
    await expect(page.getByText(/X 38.0 .*Z 87.0/)).toBeVisible()
    await expect(page.getByRole('img', { name: '타워와 호수를 촬영한 사진' })).toBeVisible()
    await button('광장으로').click()
    await guide.click()
    if (early) await button('의뢰 수락').click()
    await button('사진 보고').click()
    await page.reload()
    await expect(page.getByText('엽서 1장 · 100 EXP')).toBeVisible()
    await guide.click()
    await expect(button('사진 보고')).toHaveCount(0)
    await expect(page.getByText(/덕분에 멋진 엽서/)).toBeVisible()
  })
}

test('IndexedDB 차단 시에도 퀘스트를 완료하고 같은 탭에서 유지한다', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Blocked', 'SecurityError') },
    })
  })
  await page.goto('/#07-npc')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByRole('alert')).toContainText('저장 실패')
  await button('안내원 하늘 · E 대화').click()
  await button('의뢰 수락').click()
  await button('호수 전망점').click()
  await button('촬영 모드 · C').click()
  await button('촬영 · Space').click()
  await button('광장으로').click()
  await button('안내원 하늘 · E 대화').click()
  await button('사진 보고').click()
  await expect(page.getByText('엽서 1장 · 100 EXP')).toBeVisible()
  await page.getByRole('link', { name: 'P4 가상 도시' }).click()
  await page.getByRole('link', { name: 'P7 NPC와 지도' }).click()
  await expect(page.getByText('엽서 1장 · 100 EXP')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('저장 실패')
})

test('호수 안에 저장된 위치만 복구하고 수락 기록은 보존한다', async ({ page }) => {
  await page.goto('/#07-npc')
  await page.getByRole('button', { name: '안내원 하늘 · E 대화' }).click()
  await page.getByRole('button', { name: '의뢰 수락' }).click()
  await expect(page.getByText('저장 완료')).toBeVisible()
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('seoul-sim.pilot.v0.rpg')
    req.onsuccess = () => {
      const tx = req.result.transaction('player', 'readwrite')
      tx.objectStore('player').put({ x: 0, z: 110 }, 'position')
      tx.oncomplete = () => { req.result.close(); resolve() }
      tx.onabort = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  }))
  await page.reload()
  await expect(page.getByText(/광장으로 복귀했습니다/)).toBeVisible()
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()
  await expect(page.getByRole('button', { name: '안내원 하늘 · E 대화' })).toBeEnabled()
})

test('첫 쓰기가 실패해도 이동할 때 수락 상태까지 다시 저장한다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'player' && key === 'accepted') {
        IDBObjectStore.prototype.put = original
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return original.call(this, value, key)
    }
  })
  await page.goto('/#07-npc')
  await page.getByRole('button', { name: '안내원 하늘 · E 대화' }).click()
  await page.getByRole('button', { name: '의뢰 수락' }).click()
  await expect(page.getByRole('alert')).toContainText('저장 실패')
  await page.getByRole('button', { name: '호수 전망점' }).click()
  await expect(page.getByText('저장 완료')).toBeVisible()
  await page.reload()
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()
  await expect(page.getByText(/X 38.0 .*Z 87.0/)).toBeVisible()
})
