import { test, expect } from '@playwright/test'
test('P1 투영과 단계 전환', async ({ page }, info) => {
  await page.goto('/#01-basic-scene')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByTestId('world')).toHaveText('2.00, 0.60, 0.00')
  await page.screenshot({ path: info.outputPath('rotation-0.png') })
  await button('부모 Y축 회전 90°').click()
  await expect(page.getByTestId('world')).toHaveText('0.00, 0.60, -2.00')
  await page.screenshot({ path: info.outputPath('rotation-90.png') })
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    for (const scale of [1, 2]) {
      await button('렌더 배율 ' + scale + '배').click()
      const canvas = page.locator('canvas')
      await expect
        .poll(async () =>
          canvas.evaluate((c, ratio) => (c as HTMLCanvasElement).width === c.clientWidth * ratio, scale),
        )
        .toBe(true)
      const rect = (await canvas.boundingBox())!
      const pin = (await page.getByTestId('cube-label').boundingBox())!
      const [x, y] = (await page.getByTestId('screen').innerText()).split(', ').map(Number)
      expect(Math.abs(pin.x + pin.width / 2 - rect.x - x)).toBeLessThan(1)
      expect(Math.abs(pin.y + pin.height / 2 - rect.y - y)).toBeLessThan(1)
    }
  }
  await button('뒤돌기').click()
  await expect(page.getByTestId('cube-label')).toHaveCount(0)
  await button('초기화').click()
  await button('기록 저장').click()
  await expect(page.getByRole('img', { name: '실험 장면과 측정값' })).toBeVisible()
  await button('닫기').click()
  await page.getByRole('link', { name: 'P0 잠실 지도' }).click()
  await expect(page.getByTestId('loops')).toHaveText('1')
  await expect(page.locator('canvas')).toHaveCount(1)
})
