import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hostPoints, type HostId } from '../world/site'
import type { Point } from '../world/zones'

// 함께 움직이는 부분은 정점 색상을 넣어 한 메시로 합친다.
function sculptor() {
  const parts: T.BufferGeometry[] = []
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
  function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number, roll = 0) {
    g.rotateZ(roll).translate(x, y, z)
    const rgb = new T.Color(color)
    const colors = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
  }
  function oval(c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    add(new T.SphereGeometry(1, 24, 16).scale(w, h, d), c, x, y, z, roll)
  }
  function finish(parent: T.Object3D, material: T.Material = cloth) {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    for (const part of parts) part.dispose()
    parts.length = 0
    mesh.castShadow = material === cloth
    parent.add(mesh)
    return mesh
  }
  return { add, oval, finish }
}
type Rig = ReturnType<typeof sculptor> & Record<'root' | 'body' | 'head', T.Group>
// 깜박이는 눈과 흔드는 팔은 따로 움직이도록 돌려준다.
type Moving = { eyes: T.Mesh; arm: T.Mesh }

// 직접 만든 수달
function otter({ add, oval, finish, root, body, head }: Rig): Moving {
  const fur = 0xb96132,
    paw = 0x73391f,
    cream = 0xffe5b9,
    ink = 0x301e24
  const teal = 0x08766e,
    mint = 0x39ad91,
    yellow = 0xffb025
  for (const s of [-1, 1]) {
    oval(paw, s * 0.167, 0.105, 0.06, 0.148, 0.106, 0.225)
    oval(fur, s * 0.153, 0.25, 0, 0.138, 0.19, 0.15)
  }
  oval(fur, 0.16, 0.19, -0.34, 0.125, 0.095, 0.36)
  finish(root)

  oval(teal, 0, 0.606, 0, 0.356, 0.414, 0.295)
  oval(mint, 0, 0.665, 0.028, 0.352, 0.344, 0.284)
  // 어깨 가방과 스카프
  add(new T.BoxGeometry(0.059, 0.657, 0.045), paw, 0, 0.638, 0.295, 0.73)
  oval(0xca6a2d, 0.238, 0.436, 0.241, 0.162, 0.126, 0.087, -0.2)
  oval(0xf59940, 0.244, 0.476, 0.263, 0.16, 0.086, 0.084, -0.2)
  oval(yellow, 0.24, 0.443, 0.346, 0.023, 0.023, 0.012)
  oval(teal, 0.347, 0.747, 0.008, 0.114, 0.158, 0.146, 0.41)
  oval(fur, 0.401, 0.608, 0.077, 0.094, 0.16, 0.094, 0.08)
  oval(paw, 0.418, 0.509, 0.123, 0.094, 0.104, 0.095)
  oval(yellow, 0, 0.932, 0.036, 0.365, 0.115, 0.306)
  oval(yellow, -0.15, 0.803, 0.299, 0.056, 0.133, 0.043, -0.55)
  oval(0xffcd49, -0.101, 0.882, 0.314, 0.078, 0.072, 0.053)
  oval(teal, -0.343, 0.78, 0.036, 0.143, 0.16, 0.147, -0.76)
  finish(body)

  oval(fur, 0, 0, 0, 0.492, 0.404, 0.407)
  for (const s of [-1, 1]) {
    oval(fur, s * 0.437, 0.17, 0, 0.119, 0.13, 0.077)
    oval(paw, s * 0.449, 0.175, 0.056, 0.068, 0.078, 0.038)
    oval(0xff9b77, s * 0.307, -0.071, 0.313, 0.064, 0.033, 0.02)
    oval(cream, s * 0.1, -0.136, 0.348, 0.172, 0.117, 0.096)
    oval(ink, s * 0.18, 0.103, 0.372, 0.048, 0.015, 0.016, -s * 0.19)
    for (let i = 0; i < 2; i++)
      oval(0x6e432d, s * 0.322, -0.134 - i * 0.052, 0.343, 0.118, 0.006, 0.006, s * (0.11 - i * 0.29))
  }
  oval(ink, 0, -0.064, 0.449, 0.079, 0.049, 0.04)
  oval(0x886363, -0.019, -0.048, 0.484, 0.023, 0.009, 0.006)
  add(new T.TorusGeometry(0.053, 0.009, 8, 16, Math.PI).rotateZ(Math.PI), ink, 0, -0.145, 0.441)
  // 챙 넓은 모자에 호숫빛 띠와 잎사귀 핀을 단다.
  oval(0xffdc95, 0, 0.326, 0, 0.585, 0.044, 0.526)
  add(new T.CylinderGeometry(0.287, 0.385, 0.217, 36), 0xedbb72, 0, 0.432, 0)
  oval(0xffdc95, 0, 0.533, 0, 0.298, 0.057, 0.296)
  add(new T.CylinderGeometry(0.346, 0.385, 0.086, 36), teal, 0, 0.399, 0)
  oval(yellow, 0.169, 0.423, 0.327, 0.039, 0.091, 0.022, -0.69)
  oval(0xb9e468, 0.12, 0.423, 0.347, 0.035, 0.069, 0.022, 0.39)
  finish(head)
  for (const s of [-1, 1]) {
    oval(ink, s * 0.183, 0, 0.38, 0.044, 0.059, 0.032)
    oval(0xffffff, s * 0.183 - 0.01, 0.019, 0.407, 0.013, 0.015, 0.009)
  }
  const eyes = finish(head)

  oval(fur, 0, 0.13, 0, 0.093, 0.187, 0.092)
  oval(paw, 0, 0.317, 0.012, 0.111, 0.126, 0.083)
  oval(0xf29e80, 0, 0.292, 0.09, 0.053, 0.044, 0.011)
  for (const x of [-0.054, 0, 0.054])
    oval(0xf29e80, x, 0.362 - Math.abs(x) * 0.32, 0.083, 0.017, 0.021, 0.012)
  const arm = finish(body)
  arm.position.set(-0.417, 0.845, 0.094)
  return { eyes, arm }
}

// 직접 만든 까치
function magpie({ add, oval, finish, root, body, head }: Rig): Moving {
  const night = 0x20293d,
    snow = 0xfbf7ec,
    sheen = 0x2f6f9f,
    leg = 0x3a3431
  const sky = 0x3f8fc4,
    navy = 0x1f4a72,
    yellow = 0xffb025
  for (const s of [-1, 1]) {
    add(new T.CylinderGeometry(0.03, 0.034, 0.24, 10), leg, s * 0.128, 0.15, 0.01)
    for (const turn of [-0.42, 0, 0.42])
      add(new T.SphereGeometry(1, 12, 8).scale(0.028, 0.022, 0.11).translate(0, 0, 0.09).rotateY(turn), leg, s * 0.128, 0.025, 0.01)
  }
  // 몸보다 긴 꼬리는 뒤로 비스듬히 뻗는다.
  for (const [x, c, length] of [[0, night, 0.52], [-0.075, sheen, 0.45], [0.075, sheen, 0.45]])
    add(new T.SphereGeometry(1, 16, 10).scale(0.07, 0.026, length).translate(0, 0, -length).rotateX(0.32), c, x, 0.5, -0.16)
  finish(root)

  oval(night, 0, 0.64, 0, 0.35, 0.42, 0.3)
  oval(snow, 0, 0.55, 0.055, 0.302, 0.315, 0.275)
  // 접은 왼쪽 날개와 어깨의 흰 무늬
  oval(night, 0.34, 0.66, -0.02, 0.1, 0.3, 0.2, 0.2)
  oval(sheen, 0.387, 0.53, -0.04, 0.07, 0.215, 0.135, 0.2)
  oval(snow, 0.36, 0.83, 0.02, 0.092, 0.115, 0.145, 0.42)
  oval(snow, -0.33, 0.84, 0.02, 0.1, 0.1, 0.14, -0.6)
  // 하늘색 스카프와 타워 모양 배지
  oval(sky, 0, 0.945, 0.03, 0.352, 0.105, 0.3)
  oval(sky, 0.15, 0.82, 0.3, 0.056, 0.128, 0.04, 0.5)
  oval(0x6cb6e2, 0.1, 0.9, 0.312, 0.074, 0.066, 0.05)
  add(new T.CylinderGeometry(0.075, 0.075, 0.02, 24).rotateX(Math.PI / 2), yellow, -0.15, 0.72, 0.322)
  add(new T.ConeGeometry(0.026, 0.1, 4), navy, -0.15, 0.722, 0.338)
  finish(body)

  oval(night, 0, 0, 0, 0.44, 0.4, 0.4)
  for (const s of [-1, 1]) {
    oval(snow, s * 0.185, 0.03, 0.335, 0.105, 0.112, 0.055)
    oval(0xf08f86, s * 0.29, -0.115, 0.27, 0.062, 0.034, 0.03)
  }
  // 위아래 부리
  add(new T.ConeGeometry(0.1, 0.27, 20).scale(1, 1, 0.72).rotateX(Math.PI / 2), 0x4a4650, 0, -0.07, 0.49)
  add(new T.ConeGeometry(0.075, 0.17, 20).scale(1, 1, 0.5).rotateX(Math.PI / 2), 0x35313a, 0, -0.125, 0.43)
  // 챙이 앞으로 나온 안내원 모자
  add(new T.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.4, 0.27, 0.38), navy, 0, 0.235, -0.01)
  add(new T.CylinderGeometry(0.405, 0.42, 0.075, 36).scale(1, 1, 0.95), sky, 0, 0.24, -0.01)
  oval(navy, 0, 0.215, 0.36, 0.29, 0.026, 0.2)
  oval(yellow, 0, 0.35, 0.335, 0.05, 0.056, 0.03)
  oval(yellow, 0, 0.505, -0.01, 0.04, 0.03, 0.04)
  finish(head)
  for (const s of [-1, 1]) {
    oval(0x231a22, s * 0.185, 0.03, 0.385, 0.05, 0.063, 0.03)
    oval(0xffffff, s * 0.185 - 0.012, 0.052, 0.411, 0.015, 0.017, 0.009)
  }
  const eyes = finish(head)

  // 흔드는 날개. 깃 끝을 세 갈래로 나눈다.
  oval(night, 0, 0.14, 0, 0.1, 0.22, 0.08)
  oval(snow, 0, 0.1, 0.045, 0.07, 0.12, 0.05)
  for (const [x, roll] of [[-0.066, 0.3], [0, 0], [0.066, -0.3]]) oval(sheen, x, 0.36, 0, 0.045, 0.135, 0.04, roll)
  const arm = finish(body)
  arm.position.set(-0.38, 0.845, 0.06)
  return { eyes, arm }
}

// turn은 대화할 때 카메라가 도는 각도다. 마루의 뒤에는 타워가 보이게 한다.
const looks: Record<HostId, { build: (rig: Rig) => Moving; turn: number }> = {
  daon: { build: otter, turn: 0 },
  maru: { build: magpie, turn: 0.9 },
}

export function createHost(scene: T.Scene, id: HostId) {
  const hostPoint = hostPoints[id]
  const { build, turn } = looks[id]
  const root = new T.Group()
  root.name = id === 'daon' ? '다온' : '마루'
  root.position.set(hostPoint.x, 0.06, hostPoint.z)
  scene.add(root)
  const contact = new T.Mesh(
    new T.CircleGeometry(0.45, 32),
    new T.MeshBasicMaterial({ color: 0x253432, transparent: true, opacity: 0.26, depthWrite: false }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.scale.y = 0.68
  contact.position.y = 0.004
  root.add(contact)
  const brush = sculptor()
  const { add, oval, finish } = brush
  const body = new T.Group()
  root.add(body)
  const head = new T.Group()
  body.add(head)
  head.position.y = 1.31
  const { eyes, arm } = build({ ...brush, root, body, head })

  const label = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  oval(0x12494a, 0, 0, 0, 0.291, 0.217, 0.045)
  add(new T.ConeGeometry(0.094, 0.158, 4), 0x12494a, 0, -0.213, 0, Math.PI)
  for (const x of [-0.114, 0, 0.114]) oval(0xffe49c, x, 0, 0.05, 0.034, 0.034, 0.012)
  const bubble = finish(scene, label)
  const closeUp = new T.PerspectiveCamera(43, 1, 0.06, 1700)
  return (camera: T.PerspectiveCamera, foot: Point, time: number, talking: boolean, short: boolean) => {
    const dx = foot.x - hostPoint.x,
      dz = foot.z - hostPoint.z
    const distance = Math.hypot(dx, dz)
    // 멀어서 점으로 보이는 안내원은 그리지 않는다.
    root.visible = distance < 160
    const nearby = distance < 6
    root.rotation.y = talking ? turn + 0.28 : nearby ? Math.atan2(dx, dz) : turn + 0.64
    body.position.y = talking ? 0 : 0.012 * Math.sin(2.7 * time)
    head.rotation.z = talking ? -0.06 : Math.sin(time * 1.8) * 0.045
    eyes.scale.y = !talking && time % 4.5 > 4.36 ? 0.1 : 1
    arm.rotation.z = talking ? 0.44 : 0.48 + 0.32 * Math.sin(nearby ? time * 5 : time * 2)
    bubble.position.set(root.position.x, 2.4 + 0.05 * Math.sin(time * 2.4), root.position.z)
    bubble.quaternion.copy(camera.quaternion)
    bubble.visible = !talking && distance < 28
    if (!talking) return
    closeUp.aspect = camera.aspect
    closeUp.fov = Math.max(43, 2 * T.MathUtils.radToDeg(Math.atan(0.72 / (2.5 * camera.aspect))))
    closeUp.position.set(0.76, 1.45, 2.38).applyAxisAngle(T.Object3D.DEFAULT_UP, turn)
    closeUp.position.x += hostPoint.x
    closeUp.position.z += hostPoint.z
    closeUp.lookAt(hostPoint.x, short ? 1.1 : 1.16, hostPoint.z)
    // 가로로 긴 작은 화면에서는 오른쪽 절반을 대화창에 내준다.
    if (short)
      closeUp.setViewOffset(1000 * camera.aspect, 1000, 250 * camera.aspect, 0, 1000 * camera.aspect, 1000)
    else closeUp.clearViewOffset()
    return closeUp
  }
}
