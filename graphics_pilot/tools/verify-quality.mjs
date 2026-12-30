// node tools/verify-quality.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
assert(dir, 'G02 기록 폴더를 지정하세요')
const read = (file) => readFileSync(join(dir, file))
const json = (name) => JSON.parse(read(name + '.json'))
const checks = json('quality')
const report = json('report')
const experiment =
  report.env.color?.mapping === 'ACES'
    ? json('color')
    : report.env.lighting?.asset
      ? json('hdr')
      : report.env.paving?.color === 'stone'
        ? json('pbr')
        : report.env.benches === 'checker'
          ? json('uv')
          : undefined
const expected = {
  Low: [1, 1024, 40],
  Medium: [1.5, 2048, 70],
  High: [2, 4096, 100],
  shadowOnly: [1, 0, 100],
  densityOnly: [1, 2048, 40],
  scaleOnly: [0.75, 2048, 100],
}
function checkSettings(b, [scale, shadow, density]) {
  assert.deepEqual(b.buffer, [1280 * scale, 720 * scale])
  assert.deepEqual([b.scale, b.shadow, b.shadowBuffer, b.density], [scale, shadow, shadow, density])
}
assert.deepEqual(
  checks.map((c) => c.id),
  ['start', 'lake', 'finish', 'moving'],
)
for (const row of checks) {
  checkSettings(row.a, [1, 2048, 100])
  assert.deepEqual(
    row.checks.map((x) => x.name),
    Object.keys(expected),
  )
  for (const item of row.checks) {
    assert(item.returned && item.retained && item.restored && item.unchangedCamera, row.id + ' ' + item.name)
    checkSettings(item.b, expected[item.name])
    assert.deepEqual(item.b.view, row.a.view)
    if (item.b.density < 100) assert(item.b.triangles < row.a.triangles)
    if (item.name === 'scaleOnly' || item.name === 'High') assert.equal(item.b.triangles, row.a.triangles)
  }
}
assert.equal(report.variant, 'B')
checkSettings(report.env.quality, expected.Medium)
assert.deepEqual(report.photos, json('shots'))
assert.equal(report.photos.length, 3)
for (const { id, versions, equal, restored } of report.photos) {
  assert(!equal && restored)
  const row = checks.find((x) => x.id === id)
  for (const v of versions) {
    const buf = read(id + '-' + v.v + '.png')
    assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], v.quality.buffer)
    const hash = createHash('sha256').update(buf).digest('hex')
    assert.equal(hash, v.hash)
    const medium = experiment
      ? experiment.comparisons.find((c) => c.id === id).medium
      : row.checks.find((x) => x.name === 'Medium').b
    assert.equal(hash, v.v === 'A' ? row.a.hash : medium.hash)
  }
}
assert.equal(report.rounds.length, 3)
for (const [i, r] of report.rounds.entries()) {
  assert.deepEqual(r, json('round' + (i + 1)))
  assert(r.elapsedMs >= 30000 && r.boundaryMs.count > 0 && r.end.failed === 0)
  const frames = r.frameMs.slice().sort((a, b) => a - b)
  assert.equal(r.ms.p95, Number(frames[Math.ceil(0.95 * frames.length) - 1].toFixed(2)))
}
assert.equal(report.resources.length, 6)
for (const r of report.resources) {
  assert.equal(r.failed, 0)
  assert.equal(r.textures, report.resources[0].textures)
  assert.equal(r.geometries, report.resources[0].geometries)
}
console.log('G02 검산 통과 · 24개 설정 조합과 복원, PNG 6장, Medium 3회, 구역 5회 왕복')
