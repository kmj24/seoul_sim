import { test, expect, type Page } from '@playwright/test'

async function walk(page: Page) {
  await page.goto('/#walk')
  await expect(page.getByRole('button', { name: '일시정지' })).toBeVisible({ timeout: 30000 })
}
async function accept(page: Page) {
  await page.getByRole('button', { name: '의뢰 일지' }).click()
  await page.getByText('의뢰 수락').click()
}
async function pause(page: Page) {
  await page.getByRole('button', { name: '일시정지' }).click()
}

test('용량 부족 시 진행 재시도와 쓰기 중단 후 마지막 저장 복원', async ({page}) => {
  test.setTimeout(120000)
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key) {
      const fault = document.documentElement.dataset.fault
      if (key === 'south' && fault === 'quota') throw new DOMException('full','QuotaExceededError')
      const request = put.call(this, value, key)
      if (key === 'south' && fault === 'abort') this.transaction.abort()
      return request
    }
  })
  await walk(page)
  await page.evaluate(() => { document.documentElement.dataset.fault = 'quota' })
  await accept(page)
  await expect(page.locator('.status .warn')).toContainText('저장 불가')
  await pause(page)
  await expect(page.getByRole('alert')).toContainText('공간이 부족')
  await page.evaluate(() => { delete document.documentElement.dataset.fault })
  await page.getByText('진행 기록 다시 저장').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByText('산책 계속하기').click()
  await expect(page.locator('.status')).toContainText('저장 완료')
  await page.evaluate(() => { document.documentElement.dataset.fault = 'abort' })
  const progress = page.getByRole('button',{name:'의뢰 진행 상황'})
  await progress.click()
  await page.getByText('의뢰 취소').click()
  await expect(page.locator('.status .warn')).toContainText('저장 불가')
  await page.reload()
  await expect(progress).toBeVisible({timeout:30000})
})

test('오래 열린 산책 탭에서 새 진행을 덮어쓰지 않고 다시 불러온다', async ({page, context}) => {
  test.setTimeout(120000)
  await walk(page)
  const active = await context.newPage()
  await walk(active)
  await accept(active)
  await expect(active.locator('.status')).toContainText('저장 완료')
  await active.close()
  await page.bringToFront()
  await accept(page)
  await expect(page.locator('.status .warn')).toContainText('저장 불가')
  await pause(page)
  await expect(page.getByRole('alert')).toContainText('다른 탭')
  await page.getByText('최신 기록 다시 불러오기').click()
  await expect(page.getByRole('button',{name:'의뢰 진행 상황'})).toBeVisible({timeout:30000})
})
