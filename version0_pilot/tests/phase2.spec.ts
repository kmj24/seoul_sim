import { test, expect } from '@playwright/test'
test('이동과 표시 제한을 바꾼 뒤 지도에 다시 진입한다', async ({ page }) => {
  await page.goto('/#02-character')
  await expect(page.getByTestId('walked')).toHaveText('0.00 m')
  await page.getByRole('button', { name: '30 Hz' }).click()
  await page.keyboard.down('w')
  await expect(page.getByTestId('walked')).not.toHaveText('0.00 m')
  await page.keyboard.up('w')
  await page.getByRole('button', { name: '초기화' }).click()
  await expect(page.getByTestId('walked')).toHaveText('0.00 m')
  await page.getByRole('link', { name: 'P0 잠실 지도' }).click()
  await expect(page.getByTestId('loops')).toHaveText('1')
  await expect(page.locator('canvas')).toHaveCount(1)
})

test('드래그와 휠, 회전 측정, 점프와 초기화', async ({ page }) => {
  await page.goto('/#02-character')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const canvas = page.locator('canvas')
  const bounds = (await canvas.boundingBox())!
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 100, y + 50, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('slider', { name: '수평 회전' })).not.toHaveValue('0')
  await expect(page.getByRole('slider', { name: '상하 회전' })).not.toHaveValue('19')
  await page.mouse.wheel(0, 150)
  await expect(page.getByRole('slider', { name: '추적 거리' })).not.toHaveValue('4.5')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('jumps')).toHaveText('1회')
  await button('90° 회전 측정').click()
  await expect(page.getByTestId('turn-time')).toContainText('ms')
  await button('초기화').click()
  await expect(page.getByTestId('jumps')).toHaveText('0회')
  await expect(page.getByTestId('rig-yaw')).toHaveText('0°')
})
