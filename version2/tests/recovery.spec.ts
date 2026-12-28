import type { BrowserContext } from '@playwright/test'
import { test, expect, type Page } from './browser'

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

// 새 탭에서 의뢰를 받은 뒤 먼저 열어 둔 탭으로 돌아온다.
async function returnToOld(page: Page, context: BrowserContext) {
  await walk(page)
  const active = await context.newPage()
  await walk(active)
  await accept(active)
  await expect(active.locator('.status')).toContainText('저장 완료')
  await active.close()
  await page.bringToFront()
}
const quest = (page: Page) => page.getByRole('button', { name: '의뢰 진행 상황' })

test('오래된 탭에서 걸어도 새 탭에서 받은 의뢰를 지우지 않는다', async ({ page, context }) => {
  test.setTimeout(120000)
  await returnToOld(page, context)
  await page.keyboard.down('d')
  await expect(page.locator('.status .warn')).toContainText('저장 불가')
  await page.keyboard.up('d')
  await page.reload()
  await expect(quest(page)).toBeVisible({ timeout: 30000 })
})

test('달리다가 새로고침해도 마지막 위치에서 이어진다', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Windows용 WebKit은 페이지가 닫힐 때의 저장을 마치지 못한다')
  const view = () => page.locator('.minimap svg').getAttribute('viewBox')
  await page.addInitScript(() =>
    addEventListener('pagehide', () => {
      sessionStorage.last = document.querySelector('.minimap svg')?.getAttribute('viewBox') ?? ''
    }),
  )
  await walk(page)
  await page.keyboard.down('Shift')
  await page.keyboard.down('d')
  // 자동 저장 간격은 1.2초다. 마지막 자동 저장에서 한참 지난 때에 새로고침한다.
  await page.waitForTimeout(2200)
  await page.reload()
  await page.keyboard.up('d')
  await page.keyboard.up('Shift')
  await expect(page.locator('.status')).toBeVisible({ timeout: 30000 })
  const [x, z] = (await view())!.split(' ').map(Number)
  const [lastX, lastZ] = (await page.evaluate(() => sessionStorage.last as string)).split(' ').map(Number)
  expect(Math.hypot(x - lastX, z - lastZ)).toBeLessThan(1)
})
