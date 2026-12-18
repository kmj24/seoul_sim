import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const journey = (page: Page) => page.locator('.journey dd')

test('노을 자유 플레이에서 두 길로 의뢰를 마치고 재접속 후 보상은 1회다', async ({ page }) => {
  test.setTimeout(180000)
  // 실험 장면(L16)에서 의뢰를 수락해도 자유 플레이 진행은 바뀌지 않는다.
  await page.goto('/#07-npc')
  await button(page, '안내원 하늘 · E 대화').click()
  await button(page, '의뢰 수락').click()
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()
  await expect(page.getByText('저장 완료')).toBeVisible()

  await page.getByRole('link', { name: '자유 플레이' }).click()
  const guide = button(page, '안내원 하늘 · E 대화')
  await expect(guide).toBeEnabled({ timeout: 30000 })
  await expect(page.getByText('사진 의뢰', { exact: true })).toBeVisible()
  await expect(page.getByText(/누리 · 대기/)).toBeVisible()
  await guide.click()
  await button(page, '의뢰 수락').click()
  await page.getByLabel('자동 보행 4배속').check()
  await button(page, '수변 길로 가기').click()
  await expect(journey(page).first()).toHaveText('수변 길', { timeout: 60000 })
  await expect(button(page, '타워 길로 돌아오기')).toBeEnabled({ timeout: 30000 })
  await page.keyboard.press('c')
  await expect(page.getByText('호수 전경 카메라')).toBeVisible()
  await expect(page.getByText('타워 상단 · 보임')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('img', { name: '타워와 호수를 촬영한 사진' })).toBeVisible()
  await button(page, '타워 길로 돌아오기').click()
  await expect(journey(page).nth(1)).toHaveText('타워 길', { timeout: 90000 })
  await expect(page.getByText('두 길 왕복')).toBeVisible()
  // 타워 길의 마지막 구간은 안내원 옆을 지난다. 자동 보행이 끝나 광장에서 북쪽을 바라본 뒤 대화한다.
  await expect(page.getByText(/^WASD 이동/)).toBeVisible({ timeout: 30000 })
  await expect(page.getByText(/X -25.0 .*Z 62.0/)).toBeVisible()
  await expect(guide).toBeEnabled({ timeout: 20000 })
  await guide.click()
  await button(page, '사진 보고').click()
  await expect(page.getByText('엽서 1장 · 100 EXP')).toBeVisible()
  await expect(page.getByText('저장 완료')).toBeVisible()

  // 재접속하면 저장한 안전 위치에서 시작한다. 지급 ID가 하나뿐이라 보상은 다시 늘지 않는다.
  await page.reload()
  await expect(page.getByText(/누리 · 대기/)).toBeVisible({ timeout: 30000 })
  await expect(page.getByText('엽서 1장 · 100 EXP')).toBeVisible()
  await expect(page.getByText('의뢰 완료 · 엽서와 경험치를 받았습니다.')).toBeVisible()
  await expect(page.getByText('두 길 왕복')).toBeVisible()

  await page.getByRole('link', { name: 'P7 NPC와 지도' }).click()
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()
  await expect(page.getByText('엽서 0장 · 0 EXP')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(1)
})

test('실험 설정 초기화와 자유 플레이 새로 시작은 서로의 기록을 지우지 않는다', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('/#play')
  const guide = button(page, '안내원 하늘 · E 대화')
  await expect(guide).toBeEnabled({ timeout: 30000 })
  await guide.click()
  await button(page, '의뢰 수락').click()
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()
  await expect(page.getByText('저장 완료')).toBeVisible()
  await page.evaluate(() => {
    localStorage.setItem('seoul-sim.pilot.L09.camera.v1', '{}')
    localStorage.setItem('other.app', 'keep')
    sessionStorage.setItem('seoul-sim.pilot.L11.last.v1', '{}')
  })
  await button(page, '실험 설정 초기화').click()
  await expect(page.getByRole('status')).toContainText('실험 설정 2개')
  expect(await page.evaluate(() => [localStorage.length, localStorage.getItem('other.app')])).toEqual([1, 'keep'])
  await page.reload()
  await expect(guide).toBeEnabled({ timeout: 30000 })
  await expect(page.getByText('의뢰 진행 중')).toBeVisible()

  await button(page, '자유 플레이 새로 시작').click()
  await button(page, '기록 삭제 후 새로 시작').click()
  await expect(guide).toBeEnabled({ timeout: 30000 })
  await expect(page.getByText('사진 의뢰', { exact: true })).toBeVisible()
  await expect(journey(page).first()).toHaveText('기록 없음')
  await page.reload()
  await expect(guide).toBeEnabled({ timeout: 30000 })
  await expect(page.getByText('사진 의뢰', { exact: true })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(1)
})

test('메뉴의 실험과 자유 플레이를 순서와 무관하게 오가도 캔버스와 루프가 하나다', async ({ page }) => {
  test.setTimeout(120000)
  await page.goto('/#play')
  await expect(button(page, '안내원 하늘 · E 대화')).toBeEnabled({ timeout: 30000 })
  const names = ['P0 잠실 지도', 'P1 좌표 실험', 'P2 이동 실험', 'P3 물리 실험', 'P4 가상 도시',
    'P5 빛 실험', 'P6 캐릭터', 'P7 NPC와 지도', 'P8 성능', '자유 플레이']
  for (const name of [...names, ...names.slice(0, -1).reverse(), '자유 플레이']) {
    await page.getByRole('link', { name }).click()
    await expect(page.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 30000 })
  }
  await expect(button(page, '안내원 하늘 · E 대화')).toBeEnabled({ timeout: 30000 })
  await expect(page.locator('canvas')).toHaveCount(1)
})
