import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import './verify-resources.mjs'

const read = (file) => readFileSync(join(process.argv[2], file))
const { previews, comparisons } = JSON.parse(read('uv.json'))
const report = JSON.parse(read('report.json'))
assert.equal(report.env.benches, 'checker')
assert.deepEqual(
  previews.map((p) => p.view),
  ['flat', 'start', 'end'],
)
assert.equal(new Set(previews.map((p) => p.hash)).size, 3)
for (const p of previews) {
  const buf = read('uv-' + p.view + '.png')
  assert.equal(createHash('sha256').update(buf).digest('hex'), p.hash)
  assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], [1280, 720])
  assert.equal(p.calls, previews[0].calls)
  assert.equal(p.groundVertices, p.view === 'flat' ? 36 : 84)
  assert.equal(p.triangles - previews[0].triangles, (p.groundVertices - 36) / 3)
}
assert.deepEqual(
  comparisons.map((c) => c.id),
  ['start', 'lake', 'finish'],
)
for (const { id, a, split, checker, back, again, medium } of comparisons) {
  const [base, comparison] = report.photos.find((p) => p.id === id).versions
  assert.equal(a.hash, base.hash)
  assert.equal(medium.hash, comparison.hash)
  assert.deepEqual(
    [a, split, checker, back, again, medium].map((r) => r.benches),
    ['original', 'split', 'checker', 'original', 'checker', 'checker'],
  )
  assert.equal(split.hash, a.hash)
  assert.equal(back.hash, a.hash)
  assert.equal(again.hash, checker.hash)
  assert.deepEqual(back.managed, a.managed)
  assert.deepEqual(checker.managed, comparison.managed)
  assert.deepEqual(again.managed, checker.managed)
  assert.equal(split.managed.textures, a.managed.textures)
  assert.equal(checker.managed.textures, a.managed.textures + 1)
  if (id !== 'lake') assert.notEqual(checker.hash, a.hash)
  for (const v of [split, checker, back, again]) {
    assert.deepEqual(v.view, a.view)
    assert.equal(v.triangles, a.triangles)
    assert.equal(v.calls, a.calls + (v === back ? 0 : id === 'lake' ? 10 : 12))
  }
}
for (const r of report.resources) {
  assert.equal(r.loaded - r.released, r.near + r.far)
  assert.equal(r.benches, 'checker')
}
console.log('G04 검산 통과 · 확대 사진 3장, 벤치 재질 분리와 체크무늬, A 복원과 B 재적용, 구역별 호출 수')
