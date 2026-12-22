import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hostPoint } from '../world/site'
import type { Point } from '../world/zones'

// 직접 만든 수달 안내원. 함께 움직이는 부분은 정점 색상을 넣어 한 메시로 합친다.
export function createHost(scene: T.Scene) {
  const root = new T.Group()
  root.name = '다온'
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
  const fur = 0xb96132,
    paw = 0x73391f,
    cream = 0xffe5b9,
    ink = 0x301e24
  const teal = 0x08766e,
    mint = 0x39ad91,
    yellow = 0xffb025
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
  for (const s of [-1, 1]) {
    oval(paw, s * 0.167, 0.105, 0.06, 0.148, 0.106, 0.225)
    oval(fur, s * 0.153, 0.25, 0, 0.138, 0.19, 0.15)
  }
  oval(fur, 0.16, 0.19, -0.34, 0.125, 0.095, 0.36)
  finish(root)

  const body = new T.Group()
  root.add(body)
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

  const head = new T.Group()
  body.add(head)
  head.position.y = 1.31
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

  const label = new T.MeshBasicMaterial({ vertexColors: true })
  oval(0x12494a, 0, 0, 0, 0.291, 0.217, 0.045)
  add(new T.ConeGeometry(0.094, 0.158, 4), 0x12494a, 0, -0.213, 0, Math.PI)
  for (const x of [-0.114, 0, 0.114]) oval(0xffe49c, x, 0, 0.05, 0.034, 0.034, 0.012)
  const bubble = finish(scene, label)
  const closeUp = new T.PerspectiveCamera(43, 1, 0.06, 1700)
  return (camera: T.PerspectiveCamera, foot: Point, time: number, talking: boolean, short: boolean) => {
    const dx = foot.x - hostPoint.x,
      dz = foot.z - hostPoint.z
    const distance = Math.hypot(dx, dz)
    const nearby = distance < 6
    root.rotation.y = talking ? 0.28 : nearby ? Math.atan2(dx, dz) : 0.64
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
    closeUp.position.set(hostPoint.x + 0.76, 1.45, hostPoint.z + 2.38)
    closeUp.lookAt(hostPoint.x, short ? 1.1 : 1.16, hostPoint.z)
    // 가로로 긴 작은 화면에서는 오른쪽 절반을 대화창에 내준다.
    if (short)
      closeUp.setViewOffset(1000 * camera.aspect, 1000, 250 * camera.aspect, 0, 1000 * camera.aspect, 1000)
    else closeUp.clearViewOffset()
    return closeUp
  }
}
