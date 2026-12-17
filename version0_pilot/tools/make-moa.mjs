// GLB 교체 연습용 펭귄. 스킨 없이 계층형 노드에 두 클립을 연결했다.
import { writeFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const scene = new T.Scene()
function group(parent, name, x, y, z) {
  const g = new T.Group()
  g.name = name
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const body = group(scene, 'Moa', 0, 0.46, 0)
const head = group(body, 'Head', 0, 0.39, 0)
const sea = 0x066b74,
  cream = 0xfff9dc,
  navy = 0x0a1930,
  tangerine = 0xff9519,
  coral = 0xe44032
const materials = new Map()
const shell = new T.SphereGeometry(1, 24, 16)
function egg(parent, color, x, y, z, w, h, d) {
  if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.57 }))
  const mesh = new T.Mesh(shell, materials.get(color))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  parent.add(mesh)
  return mesh
}
egg(body, sea, 0, -0.016, 0, 0.352, 0.419, 0.282)
egg(body, cream, 0, -0.063, 0.104, 0.3, 0.351, 0.215)
egg(head, sea, 0, 0, 0, 0.352, 0.312, 0.309)
egg(head, cream, 0, -0.088, 0.195, 0.272, 0.176, 0.13)
for (const s of [-1, 1]) {
  egg(body, tangerine, s * 0.154, -0.392, 0.068, 0.142, 0.068, 0.198)
  egg(head, cream, s * 0.115, 0.01, 0.211, 0.158, 0.164, 0.112)
  egg(head, navy, s * 0.127, 0.018, 0.316, 0.033, 0.047, 0.023)
  egg(head, 0xffffff, s * 0.127 - 0.007, 0.038, 0.336, 0.01, 0.014, 0.008)
  egg(head, 0xff9b7e, s * 0.185, -0.054, 0.306, 0.041, 0.02, 0.01)
  egg(head, navy, s * 0.33, 0.007, -0.01, 0.045, 0.1, 0.09)
  egg(head, tangerine, s * 0.353, 0.007, -0.01, 0.043, 0.083, 0.079)
}
egg(head, tangerine, 0, -0.045, 0.328, 0.077, 0.042, 0.071)
egg(head, coral, 0, 0.231, -0.019, 0.29, 0.151, 0.27)
egg(head, 0xff6331, 0, 0.204, -0.007, 0.328, 0.068, 0.306)
egg(head, tangerine, 0, 0.409, -0.035, 0.075, 0.075, 0.075)
egg(body, coral, 0, 0.202, 0, 0.354, 0.077, 0.316)
egg(body, 0xff5836, 0.145, 0.085, 0.28, 0.07, 0.168, 0.037).rotation.z = 0.22
const arm = group(body, 'Flipper', 0.298, 0.089, 0)
egg(arm, sea, 0.092, -0.122, 0, 0.089, 0.234, 0.108).rotation.z = 0.53
egg(body, sea, -0.385, -0.05, 0, 0.089, 0.23, 0.11).rotation.z = -0.52
function motion(name, node, axis, angles) {
  const q = angles.flatMap((rad) => new T.Quaternion().setFromAxisAngle(axis, rad).toArray())
  return new T.AnimationClip(name, -1, [
    new T.QuaternionKeyframeTrack(
      node + '.quaternion',
      angles.map((_, i) => i * 0.32),
      q,
    ),
  ])
}
const animations = [
  motion('Wave', 'Flipper', new T.Vector3(0, 0, 1), [0, 1.45, 1.1, 1.64, 1.1, 1.45, 0]),
  motion('LookAround', 'Head', new T.Vector3(0, 1, 0), [0, 0.36, 0.6, 0.56, 0, -0.36, -0.6, -0.56, 0]),
]
const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations })
await writeFile(new URL('../public/models/moa.glb', import.meta.url), new Uint8Array(bytes))
console.log('Moa', bytes.byteLength, 'bytes')
