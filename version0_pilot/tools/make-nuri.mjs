// 우리 실험을 위한 관절형 안내 로봇. 외부 메시·텍스처·모션을 사용하지 않는다.
// node tools/make-nuri.mjs (Node 24). 치수는 m, 설계 y는 밑창 기준, 파일의 원점은 골반.
import { writeFile } from 'node:fs/promises'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

// 이 내보내기는 텍스처 없이 이진 Blob만 사용한다.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const white = 0xf4f8ff,
  trim = 0xabc7e2,
  ink = 0x15243c,
  rubber = 0x283e5e,
  orange = 0xff6316,
  gold = 0xffac25,
  blue = 0x1556ed,
  aqua = 0x4fffff,
  screen = 0x05152b
const bones = [],
  parts = []
const pivot = 0.68
function joint(name, parent, x, y, z = 0) {
  const bone = new T.Bone()
  bone.name = name
  bone.position.set(x, y - pivot, z)
  if (parent) {
    bone.position.sub(parent.getWorldPosition(new T.Vector3()))
    parent.add(bone)
  }
  bones.push(bone)
  return bone
}
function piece(bone, color, geo, x, y, z, tilt = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo
  g.clearGroups()
  g.deleteAttribute('uv')
  g.rotateZ(tilt).translate(x, y - pivot, z)
  const n = g.attributes.position.count
  const tint = new T.Color(color)
  const colors = new Float32Array(3 * n),
    joints = new Uint16Array(4 * n),
    weights = new Float32Array(4 * n)
  // 단단한 부품의 정점은 한 관절만 100% 따라간다.
  for (let i = 0; i < n; i++) {
    tint.toArray(colors, i * 3)
    joints[i * 4] = bones.indexOf(bone)
    weights[i * 4] = 1
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
  parts.push(g)
}
function box(b, c, x, y, z, w, h, d, r = 0.015, tilt = 0) {
  piece(b, c, new RoundedBoxGeometry(w, h, d, r > 0.05 ? 3 : 1, r), x, y, z, tilt)
}
function ball(b, c, x, y, z, w, h = w, d = w) {
  piece(b, c, new T.SphereGeometry(1, 16, 10).scale(w / 2, h / 2, d / 2), x, y, z)
}
function disk(b, c, x, y, z, r, h, axis = 'x') {
  const g = new T.CylinderGeometry(r, r, h, 24)
  if (axis === 'x') g.rotateZ(Math.PI / 2)
  if (axis === 'z') g.rotateX(Math.PI / 2)
  piece(b, c, g, x, y, z)
}
const hips = joint('Hips', null, 0, pivot)
const torso = joint('Spine', hips, 0, 0.815)
const neck = joint('Neck', torso, 0, 1.085)
const head = joint('Head', neck, 0, 1.2)
box(hips, ink, 0, 0.697, 0, 0.36, 0.16, 0.227, 0.066)
box(hips, blue, 0, 0.74, 0, 0.385, 0.085, 0.255, 0.04)
box(hips, white, 0, 0.74, 0.13, 0.095, 0.047, 0.018)
disk(torso, rubber, 0, 0.808, 0, 0.139, 0.103, 'y')
box(torso, white, 0, 0.957, 0, 0.415, 0.304, 0.286, 0.103)
box(torso, orange, 0, 1.05, 0, 0.433, 0.117, 0.295, 0.055)
box(torso, ink, 0, 0.957, 0.143, 0.211, 0.125, 0.04, 0.021)
box(torso, blue, 0, 0.957, 0.166, 0.18, 0.093, 0.014, 0.006)
for (let i = -1; i <= 1; i++)
  box(torso, aqua, i * 0.036, 0.957, 0.176, 0.021, i === 0 ? 0.064 : 0.035, 0.009, 0.004)
box(torso, rubber, 0, 0.965, -0.165, 0.314, 0.32, 0.16, 0.06)
box(torso, blue, 0, 0.965, -0.22, 0.285, 0.284, 0.115, 0.052)
box(torso, white, 0, 1.016, -0.281, 0.177, 0.028, 0.011)
disk(neck, ink, 0, 1.129, 0, 0.12, 0.136, 'y')
// 둥근 헬멧, 곡면 바이저와 두 개의 발광 표시등.
box(head, white, 0, 1.384, 0, 0.607, 0.432, 0.49, 0.171)
box(head, rubber, 0, 1.385, 0.105, 0.566, 0.335, 0.36, 0.154)
box(head, screen, 0, 1.39, 0.146, 0.543, 0.307, 0.315, 0.141)
for (const side of [-1, 1]) {
  const s = side
  box(head, aqua, s * 0.102, 1.401, 0.305, 0.046, 0.106, 0.018, 0.009)
  box(head, white, s * 0.102, 1.422, 0.315, 0.028, 0.042, 0.004, 0.002)
  for (let i = -1; i <= 1; i++)
    box(head, orange, s * 0.166 + i * 0.019, 1.341, 0.298, 0.009, 0.025, 0.009, 0.004, -0.35)
  disk(head, rubber, s * 0.291, 1.365, -0.013, 0.126, 0.065)
  disk(head, orange, s * 0.328, 1.365, -0.013, 0.11, 0.062)
  disk(head, gold, s * 0.36, 1.365, -0.013, 0.081, 0.012)
  disk(head, ink, s * 0.368, 1.365, -0.013, 0.048, 0.011)
  disk(head, aqua, s * 0.375, 1.365, -0.013, 0.029, 0.009)
  const name = s === 1 ? 'Left' : 'Right'
  const arm = joint(name + 'Arm', torso, s * 0.227, 1.009)
  const fore = joint(name + 'ForeArm', arm, s * 0.279, 0.788)
  const hand = joint(name + 'Hand', fore, s * 0.318, 0.597, 0.019)
  ball(arm, ink, s * 0.228, 1.009, 0, 0.156)
  box(arm, white, s * 0.259, 0.916, 0, 0.139, 0.201, 0.163, 0.066, s * 0.218)
  box(arm, blue, s * 0.263, 0.91, 0, 0.146, 0.046, 0.168, 0.021, s * 0.218)
  ball(fore, rubber, s * 0.279, 0.788, 0, 0.137)
  disk(fore, trim, s * 0.338, 0.788, 0, 0.039, 0.021)
  box(fore, orange, s * 0.304, 0.684, 0.01, 0.149, 0.183, 0.181, 0.069, s * 0.14)
  box(fore, gold, s * 0.311, 0.65, 0.012, 0.15, 0.038, 0.18, 0.017, s * 0.14)
  box(hand, ink, s * 0.318, 0.548, 0.022, 0.132, 0.145, 0.142, 0.055)
  ball(hand, rubber, s * 0.271, 0.559, 0.078, 0.075, 0.098, 0.077)
  const leg = joint(name + 'UpLeg', hips, s * 0.11, 0.664)
  const shin = joint(name + 'Leg', leg, s * 0.11, 0.4)
  const foot = joint(name + 'Foot', shin, s * 0.11, 0.134)
  joint(name + 'Toe', foot, s * 0.11, 0.046, 0.151)
  box(leg, trim, s * 0.11, 0.535, 0, 0.149, 0.237, 0.16, 0.064)
  box(leg, white, s * 0.11, 0.556, 0.056, 0.155, 0.183, 0.098, 0.043)
  ball(shin, rubber, s * 0.11, 0.398, 0, 0.165)
  box(shin, blue, s * 0.11, 0.384, 0.073, 0.141, 0.114, 0.061, 0.027)
  box(shin, white, s * 0.11, 0.264, -0.012, 0.165, 0.191, 0.184, 0.057)
  box(shin, blue, s * 0.11, 0.234, -0.012, 0.168, 0.039, 0.186, 0.017)
  disk(foot, rubber, s * 0.11, 0.138, 0, 0.067, 0.174)
  box(foot, ink, s * 0.11, 0.033, 0.04, 0.198, 0.066, 0.316, 0.032)
  box(foot, white, s * 0.11, 0.096, 0.041, 0.194, 0.124, 0.301, 0.052)
  box(foot, orange, s * 0.11, 0.102, 0.163, 0.17, 0.062, 0.068, 0.03)
}
box(head, aqua, 0, 1.332, 0.301, 0.054, 0.012, 0.009, 0.004)
const body = new T.SkinnedMesh(
  mergeVertices(mergeGeometries(parts), 0.00001),
  new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.09 }),
)
body.name = 'Nuri'
body.add(hips)
body.updateMatrixWorld(true)
body.bind(new T.Skeleton(bones))
const scene = new T.Scene()
scene.add(body)
// --motion으로 실행하면 L12의 기준 GLB를 보존하고 L13 전용 파일을 만든다.
const motion = process.argv.includes('--motion')
const animations = motion ? (await import('./nuri-motion.mjs')).makeClips() : []
const data = await new GLTFExporter().parseAsync(scene, { binary: true, animations })
await writeFile(
  new URL(
    motion ? '../public/models/nuri-motion.glb' : '../public/models/nuri.glb',
    import.meta.url,
  ),
  new Uint8Array(data),
)
console.log(
  'Nuri',
  bones.length,
  'bones',
  body.geometry.attributes.position.count,
  'vertices',
  data.byteLength,
  'bytes',
)
