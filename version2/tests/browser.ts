import { test as base } from '@playwright/test'

export { expect, type Page, type Route } from '@playwright/test'
// Playwright의 기본 창은 개인정보 보호 창과 같다. WebKit은 그 안에서 사진(Blob)을 저장하지 못하므로
// 일반 창처럼 디스크에 프로필을 두고 확인한다. 빈 경로를 주면 임시 폴더를 쓰고 끝나면 지운다.
export const test = base.extend({
  context: async ({ browserName, playwright, context, baseURL, viewport, hasTouch }, use) => {
    if (browserName !== 'webkit') return use(context)
    const normal = await playwright.webkit.launchPersistentContext('', { baseURL, viewport, hasTouch })
    await use(normal)
    await normal.close()
  },
})
