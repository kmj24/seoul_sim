// node tools/verify-pbr.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import './verify-resources.mjs'
const read = (file) => readFileSync(join(process.argv[2], file))
const { a, samples, back, again, reset, comparisons } = JSON.parse(read('pbr.json'))
const report = JSON.parse(read('report.json'))
const base = { model: 'Lambert', color: 'original', normal: 0, roughness: 0.8, ao: false, filter: 4 }
const standard = { ...base, model: 'Standard' },
  stone = { ...standard, color: 'stone' },
  raised = { ...stone, normal: 0.7 }
const rough = { ...raised, roughness: 'map' },
  ao = { ...rough, ao: true }
const settings = {
  original: base,
  grid: { ...base, color: 'grid' },
  standard,
  stone,
  mild: { ...stone, normal: 0.4 },
  raised,
  gloss: { ...raised, roughness: 0.3 },
  rough,
  ao,
  single: { ...ao, filter: 1 },
  full: { ...ao, filter: 8 },
}
assert.deepEqual(
  samples.map((s) => s.name),
  Object.keys(settings),
)
const full = samples.at(-1)
for (const sample of samples) {
  const { name, hash, view, quality, paving, managed } = sample
  const { effectiveFilter, ...actual } = paving
  assert.deepEqual(actual, settings[name])
  assert.equal(effectiveFilter, Math.min(actual.filter, full.paving.effectiveFilter))
  assert.deepEqual(view, a.view)
  assert.deepEqual(quality, a.quality)
  assert.equal(
    hash,
    createHash('sha256')
      .update(read('pbr-' + name + '.png'))
      .digest('hex'),
  )
  assert.equal(sample.calls, a.calls)
  assert.equal(sample.triangles, a.triangles)
  const extra =
    Number(actual.color !== 'original' || actual.filter !== 4) +
    Number(actual.normal > 0) +
    Number(actual.roughness === 'map')
  assert.deepEqual(managed, {
    materials: name === 'original' ? 5 : 6,
    materialRefs: name === 'original' ? 13 : 14,
    textures: 3 + extra,
    textureRefs:
      name === 'original'
        ? 4
        : 5 + Number(actual.normal > 0) + Number(actual.roughness === 'map') + Number(actual.ao),
    pending: 0,
    failed: 0,
  })
}
assert.equal(new Set(samples.slice(0, 9).map((s) => s.hash)).size, 9)
if (full.paving.effectiveFilter > 1) assert.notEqual(full.hash, samples.at(-2).hash)
for (const item of [samples[0], back, reset]) assert.equal(item.hash, a.hash)
assert.equal(again.hash, full.hash)
assert.deepEqual(reset.managed, a.managed)
assert.equal(reset.textures, a.textures)
assert.deepEqual(report.env.paving, full.paving)
assert.deepEqual(
  comparisons.map((c) => c.id),
  ['start', 'lake', 'finish'],
)
for (const { id, a, b, medium } of comparisons) {
  assert.equal(a.hash, report.photos.find((p) => p.id === id).versions[0].hash)
  assert.notEqual(a.hash, b.hash)
  assert.deepEqual(a.view, b.view)
  assert.equal(a.calls, b.calls)
  assert.equal(a.triangles, b.triangles)
  assert.deepEqual(b.paving, full.paving)
  assert.deepEqual(medium.paving, full.paving)
}
console.log('G05 검산 통과 · 포장 11종, A/B 복원, 기준 3시점, ORM 공유와 반납')
