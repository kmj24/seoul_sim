import * as T from 'three'
import { makeModel } from './model'
import { lake, routes, arrowsFor, type District } from './district'
import { makeProps } from './props'

// 한 레이어의 포장, 차선, 물결 등을 같은 상자로 그린다.
function layer() {
  const matrices: T.Matrix4[] = [],
    colors: T.Color[] = []
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: number | string) {
    matrices.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
    colors.push(new T.Color(c))
  }
  function finish(flat = false) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      flat ? new T.MeshBasicMaterial() : new T.MeshStandardMaterial(),
      matrices.length,
    )
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, colors[i])
    })
    mesh.receiveShadow = true
    return mesh
  }
  return { box, finish }
}

function pavement({ floor, mall }: District, dynamicWater: boolean) {
  const { box, finish } = layer()
  for (const b of floor) box(b.x, -1.01, b.z, b.w, 2, b.d, 0xd1dbe2)
  const white = 0xfafcfb
  // 인도와 차도는 같은 높이의 보행면을 공유한다.
  function road(vertical: boolean, center: number, a: number, b: number) {
    function strip(offset: number, start: number, end: number, w: number, y: number, color: number) {
      const mid = (start + end) / 2,
        c = center + offset
      box(
        vertical ? c : mid,
        y,
        vertical ? mid : c,
        vertical ? w : end - start,
        0.009,
        vertical ? end - start : w,
        color,
      )
    }
    strip(0, a, b, 8, vertical ? -0.004 : 0.006, 0x536981)
    for (const side of [-1, 1]) {
      strip(side * 3.7, a, b, 0.13, 0.014, white)
      strip(side * 4.1, a, b, 0.19, 0.014, 0xb5c3cc)
    }
    for (let i = a + 1; i < b - 2; i += 5) strip(0, i, i + 2, 0.14, 0.015, 0xffc855)
  }
  for (const x of [-90, -30, 30, 90]) road(true, x, -150, Math.abs(x) === 90 ? 150 : x < 0 ? 26 : 83)
  for (const z of [-90, -30, 30]) road(false, z, -150, 150)
  for (const x of [-25, 25])
    for (let i = -3.5; i <= 3.5; i += 1) box(x, 0.025, 30 + i, 4.2, 0.01, 0.51, white)
  // 광장과 산책로를 구분하는 포장 무늬
  for (let x = -44; x < -18; x += 2)
    for (let z = 34; z < 84; z += 2)
      box(x + 1, 0.002, z + 1, 1.97, 0.018, 1.97, (x + z) % 6 === 0 ? 0xf3e8d6 : 0xe8dece)
  for (const x of [-39, -36, -22]) box(x, 0.019, 59, 0.25, 0.01, 50, 0xb99878)
  for (let i = 0; i < 20; i++)
    box(0, 0.003, 84.25 + i * 0.5, 172, 0.014, 0.48, i % 3 ? 0xe6bf98 : 0xd7ad87)
  for (let i = -86; i < 86; i += 2) box(i + 1, 0.015, lake.near - 0.32, 1.98, 0.02, 0.62, white)
  const { position: p, width, depth } = mall
  const east = p.x + width / 2
  box(east + 0.5, 3.8, p.z, 2.4, 0.32, depth, 0x184667)
  for (let i = 0; i < Math.floor(depth / 2); i++) {
    const z = -depth / 2 + 1 + 2 * i
    box(east + 0.04, 1.8, p.z + z, 0.15, 3.6, 1.86, 0x286792)
    box(east + 1.61, 3.6, p.z + z, 0.17, 0.47, 2, i % 2 === 0 ? 0xff8543 : 0xffdfbb)
  }
  if (!dynamicWater) {
    box(
      0,
      -0.44,
      (lake.near + lake.far) / 2,
      lake.right - lake.left,
      0.12,
      lake.far - lake.near,
      0x22adc4,
    )
    for (let j = 0; j < 370; j++)
      box(
        -83 + ((j * 137) % 165),
        -0.369,
        95 + ((j * 31.57) % 48),
        1 + (j % 5),
        0.01,
        0.08 + (j % 3) * 0.08,
        j % 3 ? 0x77d9dc : 0xf3ffff,
      )
  }
  // 원경은 걸을 수 있는 300m 경계 바깥이다. 바깥 지면은 호수 구멍을 덮지 않게 네 띠로 둔다.
  for (const sign of [-1, 1]) {
    box(0, -0.56, sign * 191, 464, 1, 82, 0xacbfbe)
    box(sign * 191, -0.56, 0, 82, 1, 300, 0xacbfbe)
  }
  for (let i = -15; i <= 15; i++) {
    const h = 8 + (Math.abs(i * 73) % 47)
    for (const s of [-1, 1]) {
      box(i * 15, h / 2, 200 * s, 14, h, 16, 0x93aec5)
      box(218 * s, h / 2, i * 15, 14, h, 16, 0x87a3bc)
      // 안개 너머로 보이는 건물에도 층간 띠를 넣어 거리를 가늠하게 한다.
      for (let y = 4; y < h; y += 4) {
        box(i * 15, y, 200 * s, 14.15, 0.68, 16.15, 0xd2e6ef)
        box(218 * s, y, i * 15, 14.15, 0.68, 16.15, 0xd2e6ef)
      }
    }
  }
  return finish()
}
function trail(index: number) {
  const { box, finish } = layer(),
    { path, color } = routes[index]
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      [a, b] = path[i]
    const w = Math.abs(x - a),
      d = Math.abs(z - b)
    box((a + x) / 2, 0.04, (b + z) / 2, w + 0.9, 0.016, d + 0.9, color)
    box(a, 0.06, b, 1.1, 0.013, 1.1, color)
  }
  const group = new T.Group()
  const line = finish(true)
  const geo = new T.BufferGeometry()
  // 로컬 좌표 +Z 쪽의 흰 꺾쇠를 각 경로 구간에 맞춰 회전한다.
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-0.24, 0, -0.35, 0, 0, 0.08, 0.24, 0, -0.35, 0.24, 0, -0.04, 0, 0, 0.39, -0.24, 0, -0.04],
      3,
    ),
  )
  geo.scale(1.55, 1, 2)
  geo.setIndex([0, 1, 5, 1, 4, 5, 1, 2, 3, 1, 3, 4])
  const arrows = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
    arrowsFor(index, false).length,
  )
  function point(back: boolean) {
    arrowsFor(index, back).forEach(({ x, z, dx, dz }, i) => {
      arrows.setMatrixAt(i, new T.Matrix4().makeRotationY(Math.atan2(dx, dz)).setPosition(x, 0.075, z))
    })
    arrows.instanceMatrix.needsUpdate = true
  }
  point(false)
  group.add(line, arrows)
  return { group, point }
}
export function streets(district: District, separateTower = false, dynamicWater = false) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.065, 520)
  scene.background = new T.Color(0xa8daff)
  scene.fog = new T.FogExp2(0xd9efff, 0.0064)
  const light = new T.DirectionalLight(0xfff2dc, 2.1)
  light.position.set(-65, 125, 82)
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -116,
    right: 116,
    bottom: -110,
    top: 140,
    near: 1,
    far: 410,
  })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.12
  light.shadow.bias = -0.00022
  // L10에서는 타워의 재질만 바꾼다. L08과 L09의 묶음 및 선택용 인덱스는 유지한다.
  const { city } = district
  const model = makeModel(
    separateTower ? { ...city, buildings: city.buildings.filter((b) => b.use !== 'tower') } : city,
    false,
  )
  const tower = separateTower
    ? makeModel({ ...city, buildings: city.buildings.filter((b) => b.use === 'tower') }, false)
    : null
  if (tower) scene.add(tower.mesh)
  const ambient = new T.HemisphereLight(0xe2f5ff, 0xffead7, 1.7)
  const { trees, lamps, bulbs } = makeProps(district.props)
  const trails = routes.map((_, i) => trail(i))
  const ground = pavement(district, dynamicWater)
  scene.add(light, ambient, model.mesh, ground, ...trails.map((t) => t.group), trees, lamps)
  return {
    scene,
    camera,
    trees,
    lamps,
    bulbs,
    model,
    tower,
    ambient,
    ground,
    light,
    trails,
    dispose() {
      light.shadow.dispose()
      scene.remove(model.mesh)
      model.dispose()
      if (tower) {
        scene.remove(tower.mesh)
        tower.dispose()
      }
      scene.traverse((obj) => {
        if (obj instanceof T.InstancedMesh) obj.dispose()
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
    },
  }
}
