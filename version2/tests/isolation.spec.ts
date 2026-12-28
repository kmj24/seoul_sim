import { expect, test } from '@playwright/test'

test('같은 출처에서 V2의 보행과 음량 변경이 V1 기록을 덮어쓰지 않는다', async ({ page }) => {
  await page.goto('/icon.svg')
  const legacy = { version: 1, x: 33, z: -371, yaw: 0 }
  const sound = JSON.stringify({ volume: 0.3, muted: true })
  await page.evaluate(({ legacy, sound }) => {
    localStorage.setItem('seoul-sim.v1.sound', sound)
    return new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('seoul-sim.v1.lake', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('player')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const tx = req.result.transaction('player', 'readwrite')
        tx.objectStore('player').put(legacy, 'south')
        tx.oncomplete = () => { req.result.close(); resolve() }
        tx.onabort = () => reject(tx.error)
      }
    })
  }, { legacy, sound })
  await page.goto('/#walk')
  await expect(page.getByRole('button', { name: '구역 지도' })).toBeVisible()
  await page.keyboard.down('w')
  await expect(page.locator('.status strong')).toContainText('걷기')
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  const volume = page.getByRole('slider', { name: '음량' })
  await expect(volume).toHaveValue('70')
  await volume.fill('80')
  await page.reload()
  await page.getByRole('button', { name: '일시정지' }).click()
  await expect(volume).toHaveValue('80')
  const saved = await page.evaluate(async () => {
    function read(name: string) {
      return new Promise<unknown>((resolve, reject) => {
        const req = indexedDB.open(name)
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const row = req.result.transaction('player').objectStore('player').get('south')
          row.onerror = () => reject(row.error)
          row.onsuccess = () => { req.result.close(); resolve(row.result) }
        }
      })
    }
    return {
      sound: localStorage.getItem('seoul-sim.v1.sound'),
      old: await read('seoul-sim.v1.lake'),
      current: await read('seoul-sim.v2.lake'),
    }
  })
  expect(saved.sound).toBe(sound)
  expect(saved.old).toEqual(legacy)
  expect(saved.current).toMatchObject({ version: 1 })
  expect(saved.current).not.toMatchObject({ z: legacy.z })
})
