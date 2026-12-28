import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: ['**/*.spec.ts', '**/*.spec.mjs'],
  workers: 1,
  timeout: 60000,
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:4178', launchOptions: { args: ['--enable-unsafe-swiftshader', '--no-proxy-server'] } },
  webServer: {
    command: 'vite preview --host 127.0.0.1 --port 4178 --strictPort',
    url: 'http://127.0.0.1:4178',
  },
})
