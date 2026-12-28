import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: ['**/*.spec.ts', '**/*.spec.mjs'],
  workers: 1,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4178' },
  // WebKit은 Safari의 엔진만 같다. 실제 Safari를 확인한 것으로 치지 않는다.
  projects: [
    {
      name: 'chrome',
      use: { channel: 'chrome', launchOptions: { args: ['--enable-unsafe-swiftshader', '--no-proxy-server'] } },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'vite preview --host 127.0.0.1 --port 4178 --strictPort',
    url: 'http://127.0.0.1:4178',
  },
})
