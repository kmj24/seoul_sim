import { test, expect } from '@playwright/test'
test('두 장면 모드에서 전환·입력·정지·재생·초기화', async ({ page }) => {
  await page.goto('/')
  const canvas = page.locator('canvas')
  for (const empty of [false, true]) {
    if (empty) await page.getByRole('switch').click()
    await page.getByRole('button', { name: '10회 전환 테스트' }).click()
    await expect(page.getByRole('status')).toContainText('통과', { timeout: 12000 })
    await expect(canvas).toHaveCount(1)
    await expect(page.getByTestId('loops')).toHaveText('1')
    await canvas.click()
    await expect(page.getByTestId('clicks')).toHaveText(empty ? '2 / 2' : '1 / 1')
  }
  await page.getByRole('button', { name: '일시정지' }).click()
  await expect(page.getByTestId('loops')).toHaveText('0')
  await page.locator('.resume').click()
  await page.getByRole('button', { name: /탭 복귀와/ }).click()
  await expect(page.getByRole('dialog')).toContainText('첫 Δt 0ms')
  await page.getByRole('button', { name: '닫기' }).click()
  await page.getByRole('button', { name: '초기화' }).click()
  await expect(page.getByTestId('switches')).toHaveText('0회')
  await expect(page.getByTestId('clicks')).toHaveText('0 / 0')
})

test('전체 구역에서 다리와 양 끝 지점으로 이동한다', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '수직 보기' }).click()
  await page.getByRole('button', { name: '입체 보기' }).click()
  for (const name of [
    '석촌역',
    '석촌호수',
    '롯데월드타워',
    '잠실역',
    '잠실대교 남단',
    '잠실대교',
    '잠실대교 북단',
    '잠실새내역',
    '몽촌토성역',
    '잠실철교',
    '올림픽대교',
    '전체',
  ]) {
    const go = page.getByRole('button', { name, exact: true })
    await go.click()
    await expect(go).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('canvas')).toHaveCount(1)
  }
})
