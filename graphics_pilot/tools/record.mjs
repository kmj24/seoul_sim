// npm run record 전용. 일반 dev/preview 빌드에는 쓰기 경로가 없다.
import { preview } from 'vite'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
const key = randomUUID()
const port = Number(process.env.G01_PORT ?? 4181)
const origin = 'http://127.0.0.1:' + port
const dir = join('measurements', new Date().toISOString().replace(/[:.]/g, '-'))
await mkdir(dir, { recursive: true })
const files =
  /^(?:(?:(?:start|lake|finish)-[AB]|color-(?:start|lake|finish|probes)-(?:none|09|10|11|12)|hdr-(?:off|added|balanced|dim|bright|turned|(?:start|lake|finish)-(?:off|balanced))|pbr-(?:original|grid|standard|stone|mild|raised|gloss|rough|ao|single|full)|uv-(?:flat|start|end))\.png|(?:first|return|quality|uv|pbr|hdr|color|sharing|report|shots|round[123]|error)\.json)$/
await preview({
  preview: { host: '127.0.0.1', port, strictPort: true },
  plugins: [
    {
      name: 'g01-local-recorder',
      configurePreviewServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.method !== 'POST') return next()
          const name = req.url.split('/').at(-1)
          if (req.headers.origin !== origin || req.url !== '/' + key + '/' + name || !files.test(name))
            return res.writeHead(403).end()
          try {
            const chunks = []
            let bytes = 0
            for await (const part of req) {
              if ((bytes += part.length) > 6000000) throw Error('too large')
              chunks.push(part)
            }
            const buf = Buffer.concat(chunks)
            if (name.endsWith('.json')) JSON.parse(buf.toString())
            else if (buf.toString('ascii', 1, 4) !== 'PNG') throw Error('invalid image')
            await writeFile(join(dir, name), buf, { flag: 'wx' })
            console.log(name, bytes)
            res.writeHead(201).end()
          } catch (error) {
            console.error(error)
            res.writeHead(400).end()
          }
        })
      },
    },
  ],
})
console.log(
  dir,
  origin +
    (process.argv.includes('--color')
      ? '/#color='
      : process.argv.includes('--hdr')
        ? '/#hdr='
        : process.argv.includes('--pbr')
          ? '/#pbr='
          : process.argv.includes('--uv')
            ? '/#uv='
            : process.argv.includes('--quality')
              ? '/#quality='
              : '/#record=') +
    key,
)
