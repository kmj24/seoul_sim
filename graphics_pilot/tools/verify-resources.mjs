// node tools/verify-resources.mjs measurements/<실행 폴더>
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import './verify-quality.mjs'

const read = (file) => JSON.parse(readFileSync(join(process.argv[2], file), 'utf8'))
const probe = read('sharing.json')
const white = [255, 255, 255, 255],
  green = [0, 255, 0, 255],
  black = [0, 0, 0, 255],
  red = [255, 0, 0, 255]
assert.equal(probe.loads, 1)
assert.equal(probe.shared, true)
assert.deepEqual(probe.fallback, [...white, ...white])
assert.deepEqual(probe.both, [...green, ...green])
assert.deepEqual(probe.remaining, [...black, ...green])
assert.equal(probe.earlyDisposals, 0)
assert.equal(probe.materialsDisposed, 1)
assert.equal(probe.texturesDisposed, 1)
assert.deepEqual(probe.empty, {
  materials: 0,
  materialRefs: 0,
  textures: 0,
  textureRefs: 0,
  pending: 0,
  failed: 0,
})
assert.equal(probe.failed, 1)
assert.deepEqual(probe.afterFailure, [...black, ...red])

const report = read('report.json')
const start = report.resources[0].managed
for (const item of report.resources) assert.deepEqual(item.managed, start)
for (const { id, versions } of report.photos) {
  const expected = {
    ...probe.empty,
    materials: 5,
    materialRefs: id === 'finish' ? 12 : 13,
    textures: 3,
    textureRefs: 4,
  }
  // G05는 A로 전환해도 B 포장을 보관한다. 기준값 복원 시 반납은 verify-pbr에서 검사한다.
  if (report.env.paving?.color === 'stone') {
    Object.assign(expected, { materials: 6, materialRefs: expected.materialRefs + 1, textures: 6, textureRefs: 8 })
  }
  const candidate =
    report.env.benches === 'checker'
      ? { ...expected, materials: 7, materialRefs: expected.materialRefs + 6, textures: 4, textureRefs: 6 }
      : expected
  for (const v of versions) assert.deepEqual(v.managed, v.v === 'A' ? expected : candidate, id + ' ' + v.v)
  if (id === 'start') assert.deepEqual(start, candidate)
}
for (const { a, checks } of read('quality.json')) {
  for (const { b } of checks) assert.deepEqual(a.managed, b.managed)
}
console.log('G03 검산 통과 · 두 구역 공유, 한 번만 반환, 실패 시 기본색, 품질 전환과 5회 왕복 참조 수 유지')
