// node tools/verify-hdr.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import './verify-resources.mjs'

const read = (name) => readFileSync(join(process.argv[2], name))
const { samples, back, again, reset, reloaded, comparisons } = JSON.parse(read('hdr.json'))
const report = JSON.parse(read('report.json'))
const file = 'lighting/pretoria_gardens_1k.hdr'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
assert.equal(
  digest(readFileSync(join('public', file))),
  '5f58369dd2b1fd46898556aa5b2002f15ef6bce7a6fdefcaf75174bd2efc663f',
)
function png(sample, name) {
  const bytes = read('hdr-' + name + '.png')
  assert.equal(digest(bytes), sample.hash)
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1280, 720])
}
const settings = {
  off: [0, 1.74, 0],
  added: [0.7, 1.74, 0],
  balanced: [0.7, 0.85, 0],
  dim: [0.5, 0.85, 0],
  bright: [1, 0.85, 0],
  turned: [0.7, 0.85, 180],
  realigned: [0.7, 0.85, 0],
}
assert.deepEqual(
  samples.map((s) => s.name),
  Object.keys(settings),
)
const [off, added, balanced, dim, bright, turned, aligned] = samples
for (const s of samples) {
  const [intensity, hemisphere, rotation] = settings[s.name]
  assert.deepEqual(s.lighting, {
    intensity,
    hemisphere,
    rotation,
    asset: intensity ? file : null,
    pending: false,
    failed: false,
    resident: !!intensity,
  })
  assert.equal(s.probe, true)
  assert.deepEqual(s.view, off.view)
  assert.deepEqual(s.paving, off.paving)
  assert.deepEqual(s.quality, off.quality)
  assert.equal(s.textures, off.textures + Number(!!intensity))
  assert.equal(s.calls, off.calls)
  assert.equal(s.triangles, off.triangles)
  if (s.name !== 'realigned') png(s, s.name)
}
assert.equal(off.paving.color, 'stone')
assert(added.gray > off.gray && added.gray > balanced.gray)
assert(dim.gray < balanced.gray && balanced.gray < bright.gray)
assert.notEqual(turned.hash, balanced.hash)
for (const s of [again, reloaded, aligned]) {
  assert.equal(s.hash, balanced.hash)
  assert.equal(s.textures, balanced.textures)
}
assert.equal(back.lighting.asset, null)
assert.equal(back.gray, off.gray)
assert.equal(reset.hash, off.hash)
assert.equal(reset.textures, off.textures)
assert.deepEqual(reset.lighting, off.lighting)
assert.deepEqual(report.env.lighting, balanced.lighting)
assert.deepEqual(
  comparisons.map((c) => c.id),
  ['start', 'lake', 'finish'],
)
for (const { id, a, before, b, medium } of comparisons) {
  png(before, id + '-off')
  png(b, id + '-balanced')
  assert.equal(a.hash, report.photos.find((p) => p.id === id).versions[0].hash)
  assert.equal(a.lighting.asset, null)
  assert.deepEqual(before.lighting, off.lighting)
  assert.deepEqual(b.lighting, balanced.lighting)
  assert.deepEqual(b.paving, before.paving)
  assert.deepEqual(b.paving, balanced.paving)
  assert.deepEqual(b.view, before.view)
  assert.deepEqual(b.quality, before.quality)
  assert.equal(b.probe, false)
  assert.equal(b.textures, before.textures + 1)
  assert.equal(b.calls, before.calls)
  assert.equal(b.triangles, before.triangles)
  assert.notEqual(b.hash, before.hash)
  assert.deepEqual(medium.lighting, b.lighting)
}
for (const item of [...report.resources, ...report.rounds.map((r) => r.end)]) {
  assert.deepEqual(item.lighting, balanced.lighting)
  assert.equal(item.probe, false)
}
console.log('G06 검산 통과 · HDR 원본, 조명 사진 12장, 회색 구 밝기, 방향 복원, PMREM 해제·재적용')
