import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'

let server, source
test.beforeAll(async () => {
  const html = await readFile(new URL('../../version1/public/export.html', import.meta.url))
  server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(html)
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  source = 'http://127.0.0.1:' + server.address().port + '/export.html'
})
test.afterAll(() => server?.close())

async function seed(page, version) {
  const old = JSON.parse(await readFile(new URL('old-saves.json', import.meta.url), 'utf8'))
  await page.evaluate(async ({ version, old }) => {
    const first = version === 1
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = first ? 'red' : 'blue'
    ctx.fillRect(0, 0, 300, 150)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'))
    localStorage.setItem('seoul-sim.v'+version+'.sound', JSON.stringify({ volume: first ? .3 : .8, muted: first }))
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('seoul-sim.v'+version+'.lake', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('player')
      req.onsuccess = () => {
        const tx = req.result.transaction('player', 'readwrite')
        const store = tx.objectStore('player')
        store.put(first ? old.walk.south : { ...old.view.south, yaw: 99 }, 'south')
        const id = first ? 'lake-round' : 'sky-tower'
        store.put({ version: 1, id }, 'south-stamp:'+id)
        store.put({ blob, width: 300, height: 150, takenAt: version }, 'south-photo')
        tx.oncomplete = resolve
        tx.onabort = reject
        req.result.close()
      }
    })
  }, { version, old })
}

async function snapshot(page, version) {
  return page.evaluate(async version => {
    const records = await new Promise(resolve => {
      const req = indexedDB.open('seoul-sim.v'+version+'.lake')
      req.onsuccess = () => {
        const tx = req.result.transaction('player')
        const store = tx.objectStore('player')
        const keys = store.getAllKeys(), values = store.getAll()
        tx.oncomplete = () => resolve(Object.fromEntries(keys.result.map((k,i) => [k,values.result[i]])))
        req.result.close()
      }
    })
    const p = records['south-photo']
    if (p) p.blob = Array.from(new Uint8Array(await p.blob.arrayBuffer()))
    return { ...records, sound: JSON.parse(localStorage.getItem('seoul-sim.v'+version+'.sound')) }
  }, version)
}
async function download(page) {
  const event = page.waitForEvent('download')
  await page.getByRole('button').click()
  return (await event).path()
}
const pick = (page, file) => page.locator('input[type=file]').setInputFiles(file)
const apply = page => page.getByText('선택 적용')

test('V1 파일 이전, 취소, 기존 값 선택, 동일 파일 재적용과 원본 보존', async ({ page, context }) => {
  const v1 = await context.newPage()
  await v1.goto(source)
  await seed(v1, 1)
  const original = await snapshot(v1, 1)
  const file = await download(v1)
  await page.goto('/?import')
  await seed(page, 2)
  const before = await snapshot(page, 2)
  await pick(page, file)
  await expect(page.getByText('파일　1장', {exact:false})).toBeVisible()
  await expect(page.getByText(/· 충돌/)).toHaveCount(4)
  await expect(page.locator('input:checked')).toHaveCount(0)
  await page.getByText('취소').click()
  expect(await snapshot(page, 2)).toEqual(before)
  await pick(page, file)
  await apply(page).click()
  await expect(page.getByRole('status')).toContainText('가져왔습니다')
  expect(await snapshot(page, 2)).toEqual({ ...before, 'south-stamp:lake-round':original['south-stamp:lake-round'] })
  await pick(page, file)
  for (const name of ['위치','진행 의뢰','사진','소리']) await page.getByRole('checkbox',{name}).check()
  await apply(page).click()
  await expect(page.getByRole('status')).toContainText('가져왔습니다')
  const result = await snapshot(page, 2)
  expect(result).toEqual({ ...original, 'south-stamp:sky-tower':before['south-stamp:sky-tower'] })
  await page.reload()
  await pick(page, file)
  await expect(apply(page)).toBeDisabled()
  expect(await snapshot(page, 2)).toEqual(result)
  expect(await snapshot(v1, 1)).toEqual(original)
  await page.getByText('산책으로 돌아가기').click()
  await page.getByRole('button',{name:'일시정지'}).click()
  await page.getByText('산책 기록 가져오기').click()
  await expect(page.getByRole('heading',{name:'산책 기록 가져오기'})).toBeVisible()
})

test('빈 저장소에서 취소, 손상 사진 제외, 구형 완료와 중복 도장 통합', async ({page}) => {
  await page.goto(source)
  await page.getByRole('button').click()
  await expect(page.getByRole('status')).toContainText('내보낼 기록이 없습니다')
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([])
  await page.goto('/?import')
  const file = { name:'legacy.json', mimeType:'application/json', buffer: Buffer.from(JSON.stringify({
    format:'seoul-sim.lake', version:1, stamps:['lake-tower','lake-tower'],
    south:{version:1,x:-29,z:-14.3,yaw:5,quest:{id:'lake-tower',phase:'complete'}},
    photo:{jpeg:'/9j//9k=',width:1,height:1,takenAt:1}
  })) }
  await pick(page,file)
  await expect(page.getByText(/제외한 항목.*사진/)).toBeVisible()
  await page.getByText('취소').click()
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([])
  await pick(page,file)
  await apply(page).click()
  await expect(page.getByRole('status')).toContainText('가져왔습니다')
  expect(await snapshot(page,2)).toEqual({ south:{version:1,x:-29,z:-14.3,yaw:5},'south-stamp':{version:1,id:'lake-tower'}, sound:null })
})

test('미리보기 이후 다른 탭에서 변경한 기록 보호', async ({page,context}) => {
  await page.goto('/?import')
  await seed(page,2)
  await pick(page,{ name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
    format:'seoul-sim.lake',version:1,stamps:['lake-round']
  })) })
  await expect(apply(page)).toBeEnabled()
  const other = await context.newPage()
  await other.goto('/?import')
  await other.evaluate(() => localStorage.setItem('seoul-sim.v2.sound','{"volume":0,"muted":true}'))
  const changed = await snapshot(page,2)
  await apply(page).click()
  await expect(page.getByRole('status')).toContainText('다시 선택')
  expect(await snapshot(page,2)).toEqual(changed)
})

test('빈 V2에 실제 JPEG와 진행 기록을 적용하고 치수 위조는 거부한다', async ({page, context}) => {
  const v1 = await context.newPage()
  await v1.goto(source)
  await seed(v1,1)
  const path = await download(v1)
  const content = JSON.parse(await readFile(path,'utf8'))
  content.photo.width++
  await page.goto('/?import')
  await pick(page,{ name:'wrong.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(content)) })
  await expect(page.getByText(/제외한 항목.*사진/)).toBeVisible()
  await page.getByText('취소').click()
  await pick(page,path)
  await expect(page.locator('input:checked')).toHaveCount(4)
  await apply(page).click()
  await expect(page.getByRole('status')).toContainText('가져왔습니다')
  expect(await snapshot(page,2)).toEqual(await snapshot(v1,1))
})
