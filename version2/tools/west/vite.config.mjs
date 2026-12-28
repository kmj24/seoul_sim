// D13 시험판. 게임 코드는 그대로 두고 지도 파일만 서쪽으로 넓힌 것으로 바꾼다.
import { mergeConfig } from 'vite'
import base from '../../vite.config.ts'
import { write } from './build.mjs'

write()
const config = mergeConfig(base, {
  plugins: [
    {
      name: 'west-trial',
      enforce: 'pre',
      transform(code, id) {
        if (!/\/src\/(world|game)\/[\w]+\.ts/.test(id.replaceAll('\\', '/'))) return
        const next = code.replaceAll("'./east/", "'/tools/west/data/").replaceAll("'../world/east/", "'/tools/west/data/")
        if (next !== code) return { code: next, map: null }
      },
    },
  ],
  build: { outDir: 'dist-west' },
})
// 합치면 기존 검사까지 함께 돈다. 시험판의 검사만 남긴다.
config.test = { include: ['tools/west/*.test.ts'] }
export default config
