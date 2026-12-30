// node tools/verify-color.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import './verify-resources.mjs'

const read = (file) => readFileSync(join(process.argv[2], file))
const { bench, comparisons } = JSON.parse(read('color.json'))
const report = JSON.parse(read('report.json'))
const original = { mapping: 'None', exposure: 1, output: 'srgb' }
const aces = (exposure) => ({ mapping: 'ACES', exposure, output: 'srgb' })
assert.deepEqual(report.env.color, aces(1))
assert.equal(report.env.lighting.intensity, 0.7)
assert.equal(report.env.lighting.hemisphere, 0.85)
assert.equal(report.env.lighting.rotation, 0)
assert.equal(report.env.paving.color, 'stone')
assert.equal(bench.length, 2)
assert.equal(bench[0].hash, bench[1].hash)
assert.deepEqual(
  bench.map((x) => x.after),
  [original, aces(1)],
)
assert.deepEqual(
  comparisons.map((c) => c.id),
  ['start', 'lake', 'finish', 'probes'],
)
const names = ['none', '09', '10', '11', '12']
for (const { id, a, samples, back, again, reset, selected, medium } of comparisons) {
  const base = samples[0]
  assert.deepEqual(
    samples.map((s) => s.name),
    names,
  )
  assert.equal(new Set(samples.map((s) => s.hash)).size, 5)
  for (const s of samples) {
    const bytes = read('color-' + id + '-' + s.name + '.png')
    assert.equal(s.hash, createHash('sha256').update(bytes).digest('hex'))
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1280, 720])
    assert.equal(s.differences, 0)
    assert.equal(s.maxError, 0)
    assert.equal(s.probe, id === 'probes')
    assert.deepEqual(s.color, s.name === 'none' ? original : aces(Number(s.name) / 10))
    assert.deepEqual(s.lighting, report.env.lighting)
    assert.deepEqual(s.paving, report.env.paving)
    assert.deepEqual(s.quality, a.quality)
    assert.deepEqual(s.view, a.view)
    assert.equal(s.calls, base.calls)
    assert.equal(s.triangles, base.triangles)
    assert.deepEqual(s.managed, base.managed)
    if (id === 'finish') assert.deepEqual(s.regions.badge, base.regions.badge)
    if (id === 'start') {
      assert.equal(s.regions.bubble.p05, base.regions.bubble.p05)
      // 첫 G07 기록은 경계가 포함된 표본만 저장했다.
      if (base.regions.bubbleCore) assert.deepEqual(s.regions.bubbleCore, base.regions.bubbleCore)
    }
    if (id === 'lake') {
      assert(s.regions.tower.p95 > s.regions.tower.p05)
      assert.notDeepEqual(s.regions.sky.rgb, s.regions.tower.rgb)
    }
  }
  const targets = {
    start: ['helmet'],
    lake: ['sky', 'tower'],
    finish: ['grass', 'pavers'],
    probes: ['gray', 'glass'],
  }
  for (const key of targets[id]) {
    const values = samples.slice(1).map((s) => s.regions[key].mean)
    assert(
      values.every((value, i) => !i || value > values[i - 1]),
      id + ' ' + key,
    )
  }
  assert.deepEqual(a.color, original)
  assert.equal(a.hash, back.hash)
  assert.equal(again.hash, samples.at(-1).hash)
  assert.equal(reset.hash, base.hash)
  assert.equal(selected.hash, samples[2].hash)
  assert.deepEqual(medium.color, aces(1))
  if (id !== 'probes') assert.equal(a.hash, report.photos.find((p) => p.id === id).versions[0].hash)
}
for (const r of [...report.resources, ...report.rounds.map((r) => r.end)]) {
  assert.deepEqual(r.color, aces(1))
  assert.equal(r.probe, false)
}
console.log('G07 검산 통과 · 4시점 × 5개 출력, PNG 20장과 RGBA 일치, 노출 변화, 표식과 검사대, A/B 복원')
