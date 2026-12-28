import { build } from 'vite'
import { readFile, readdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { runLoad } from './measure-load.mjs'

// 호환 패키지의 바인딩과 WASM은 유지하고 init에 넘기는 입력만 바꾼다.
export function splitRapier() {
  let count = 0
  return {
    name: 'd07-split-rapier',
    enforce: 'pre',
    async transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/@dimforge/rapier3d-compat/dist/rapier.mjs')) return
      const wasm = await readFile(new URL('./rapier_wasm3d_bg.wasm', import.meta.resolve('@dimforge/rapier3d-compat')))
      const input = /module_or_path:\w+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/.exec(code)
      assert(input && input[1] === wasm.toString('base64'), 'Rapier 내장 WASM과 분리 파일을 대조할 수 없음')
      count++
      return {
        code: "import d07WasmURL from './rapier_wasm3d_bg.wasm?url';\n" +
          code.replace(input[0], 'module_or_path:d07WasmURL'),
        map: null,
      }
    },
    buildEnd(error) {
      if (!error) assert.equal(count, 1, '분리 대상이 하나여야 함')
    },
  }
}

export const outDir = 'dist-d07'
// Vite preview의 기본 압축 대상에 WASM이 없어 두 번째 실험에서만 gzip을 적용한다.
export function gzipWasm() {
  return {
    name: 'd07-gzip-wasm',
    async configurePreviewServer(server) {
      const assets = outDir + '/assets/'
      const wasm = (await readdir(assets)).filter(name => name.endsWith('.wasm'))
      assert.equal(wasm.length, 1)
      const bytes = gzipSync(await readFile(assets + wasm[0]))
      const etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"'
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/assets/' + wasm[0] || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next()
        res.setHeader('Content-Type', 'application/wasm')
        res.setHeader('Content-Encoding', 'gzip')
        res.setHeader('Vary', 'Accept-Encoding')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('ETag', etag)
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304)
          return res.end()
        }
        res.setHeader('Content-Length', bytes.length)
        res.end(bytes)
      })
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await build({build:{outDir}, plugins:[splitRapier()], logLevel:'warn'})
  if (process.argv[2] !== '--build-only')
    await runLoad(outDir, process.argv[2], process.argv.includes('--gzip') ? [gzipWasm()] : [])
}
