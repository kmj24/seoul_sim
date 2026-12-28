import { expect, test } from 'vitest'
import { unpack } from '../src/game/avatar'

const data = new TextEncoder().encode('glTF 누리 모델'.repeat(50))
const gzip = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()

test('압축한 모델은 풀고 이미 풀린 모델은 그대로 읽는다', async () => {
  const packed = await gzip(data)
  expect(packed.byteLength).toBeLessThan(data.length)
  expect(new Uint8Array(await unpack(packed))).toEqual(data)
  expect(await unpack(data.buffer)).toBe(data.buffer)
})

test('중간에 잘린 모델은 읽지 않고 실패한다', async () => {
  const packed = await gzip(data)
  await expect(unpack(packed.slice(0, packed.byteLength / 2))).rejects.toThrow()
})
