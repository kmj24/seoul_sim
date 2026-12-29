import { readFile, readdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const rapier = '@dimforge/rapier3d-compat'

// 호환 패키지는 WASM을 글자로 바꿔 JavaScript 안에 넣는다. 원래 파일로 떼어 준비 안내가 먼저 뜨게 한다.
// 엔진을 올려 내부 모양이 바뀌면 조용히 넘어가지 않고 빌드를 멈춘다.
export function splitRapier() {
  let split = false
  return {
    name: 'split-rapier',
    enforce: 'pre',
    // 개발 서버가 미리 묶은 사본에는 아래 변환이 적용되지 않는다.
    config: () => ({ optimizeDeps: { exclude: [rapier] } }),
    async transform(code, id) {
      if (!id.split('?')[0].replaceAll('\\', '/').endsWith(`/${rapier}/dist/rapier.mjs`)) return
      const wasm = await readFile(new URL('./rapier_wasm3d_bg.wasm', import.meta.resolve(rapier)))
      const input = /module_or_path:\w+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/.exec(code)
      if (input?.[1] !== wasm.toString('base64')) throw Error('Rapier에 들어 있는 WASM과 분리한 파일이 다릅니다.')
      split = true
      return {
        code: "import wasmURL from './rapier_wasm3d_bg.wasm?url';\n" + code.replace(input[0], 'module_or_path:wasmURL'),
        map: null,
      }
    },
    generateBundle() {
      if (!split) throw Error('Rapier WASM을 분리하지 못했습니다.')
    },
    // 정적 미리보기는 WASM을 압축하지 않는다. 호스팅이 하는 압축을 맞춰 크기와 시간을 비교한다.
    async configurePreviewServer(server) {
      const { root, build } = server.config
      const dir = resolve(root, build.outDir, 'assets')
      const files = new Map()
      for (const name of await readdir(dir).catch(() => [])) {
        if (!name.endsWith('.wasm')) continue
        const bytes = gzipSync(await readFile(join(dir, name)))
        files.set('/assets/' + name, { bytes, etag: '"' + createHash('sha256').update(bytes).digest('hex') + '"' })
      }
      server.middlewares.use((req, res, next) => {
        const file = files.get(req.url)
        if (!file || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next()
        res.setHeader('Content-Type', 'application/wasm')
        res.setHeader('Content-Encoding', 'gzip')
        res.setHeader('Vary', 'Accept-Encoding')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('ETag', file.etag)
        if (req.headers['if-none-match'] === file.etag) return res.writeHead(304).end()
        res.setHeader('Content-Length', file.bytes.length)
        res.end(file.bytes)
      })
    },
  }
}

// 호스팅은 GLB를 압축하지 않는다. public/models의 원본은 그대로 두고 압축본만 배포한다.
export function packModels() {
  let config
  const source = () => join(config.publicDir, 'models')
  const models = async () => (await readdir(source())).filter((name) => name.endsWith('.glb'))
  const pack = async (name) => gzipSync(await readFile(join(source(), name)), { level: 9 })
  return {
    name: 'pack-models',
    configResolved(resolved) {
      config = resolved
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const name = /^\/models\/([\w-]+\.glb)\.gz(?:\?|$)/.exec(req.url)?.[1]
        if (!name) return next()
        try {
          const bytes = await pack(name)
          res.setHeader('Content-Type', 'application/gzip')
          res.setHeader('Cache-Control', 'no-cache')
          res.end(bytes)
        } catch {
          res.writeHead(404).end()
        }
      })
    },
    async generateBundle() {
      for (const name of await models())
        this.emitFile({ type: 'asset', fileName: `models/${name}.gz`, source: await pack(name) })
    },
    async closeBundle() {
      if (config.command !== 'build') return
      for (const name of await models())
        await rm(resolve(config.root, config.build.outDir, 'models', name), { force: true })
    },
  }
}
