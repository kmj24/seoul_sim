// 결과물 재검산. 사용법은 node tools/verify.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const dir = process.argv[2]
assert(dir, '실행 폴더를 지정하세요')
const read = (name) => readFileSync(join(dir, name))
const json = (name) => JSON.parse(read(name + '.json'))
const report = json('report')
const shots = json('shots')
assert.deepEqual(report.photos, shots)
assert.equal(report.variant, 'A')
assert.deepEqual(report.env.buffer, [1280, 720])
assert.deepEqual(
  shots.map((p) => p.id),
  ['start', 'lake', 'finish'],
)
for (const { id, versions, equal, restored } of shots) {
  assert(equal && restored, id + ' 시점 복원 또는 A/B 불일치')
  for (const { v, hash } of versions) {
    const image = read(id + '-' + v + '.png')
    assert.equal(image.readUInt32BE(16), 1280)
    assert.equal(image.readUInt32BE(20), 720)
    assert.equal(createHash('sha256').update(image).digest('hex'), hash)
  }
  assert.deepEqual(read(id + '-A.png'), read(id + '-B.png'))
}
assert.equal(new Set(shots.map((p) => p.versions[0].hash)).size, 3)
for (const name of ['first', 'return']) {
  const visit = json(name)
  assert.equal(
    visit.transferBytes,
    visit.files.reduce((n, f) => n + f[1], 0),
  )
  assert(visit.firstMoveMs >= visit.inputMs && visit.inputMs >= visit.readyMs)
}
assert.equal(report.rounds.length, 3)
for (const [index, r] of report.rounds.entries()) {
  assert.deepEqual(r, json('round' + (index + 1)))
  assert.equal(r.ms.count, r.frameMs.length)
  assert(r.elapsedMs >= 30000 && r.boundaryMs.count > 0)
  const timings = r.frameMs.slice().sort((a, b) => a - b)
  assert.equal(r.ms.p95, Number(timings[Math.ceil(0.95 * timings.length) - 1].toFixed(2)))
  assert.equal(r.end.failed, 0)
}
assert.equal(report.resources.length, 6)
for (const row of report.resources) {
  assert.equal(row.failed, 0)
  assert.equal(row.textures, report.resources[0].textures)
  assert.equal(row.geometries, report.resources[0].geometries)
  assert.equal(row.loaded - row.released, row.near + row.far)
}
console.log('G01 검증 통과 · 3개 시점, 6개 PNG, 최초·재방문, 30초 × 3회, 5회 왕복')
