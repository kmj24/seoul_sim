import * as T from 'three'
import { center as mapCenter, width as mapWidth, depth, map, type Pair, type Rings } from './geography'

// 수평 1단위는 약 100m. 건물별로 draw call을 만들지 않고 삼각형을 한데 모은다.
function bakeCity(night: boolean, walking = false) {
  const points: number[] = [],
    colors: number[] = []
  const cube = new T.BoxGeometry(),
    ball = new T.IcosahedronGeometry(1, 0),
    disk = new T.CylinderGeometry(1, 1, 1, 24)
  const p = new T.Vector3(),
    color = new T.Color()
  function shape(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    angle = 0,
  ) {
    const a = g.getAttribute('position')
    color.setHex(c)
    const co = Math.cos(angle),
      si = Math.sin(angle)
    for (let i = 0; i < (g.index?.count ?? a.count); i++) {
      p.fromBufferAttribute(a, g.index?.getX(i) ?? i)
      points.push(x + p.x * w * co + p.z * d * si, y + p.y * h, z + p.z * d * co - p.x * w * si)
      colors.push(color.r, color.g, color.b)
    }
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number) =>
    shape(cube, x, y, z, w, h, d, c)

  let seed = 21
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const ivory = 0xfff8e4
  // 실제 외곽선을 평면 삼각형과 수직 벽으로 분리한다. 호수 안의 섬은 구멍으로 보존한다.
  function surface(rings: Rings, y: number, paint: number) {
    const coords = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)))
    const faces = T.ShapeUtils.triangulateShape(coords[0], coords.slice(1))
    const vertices = coords.flat()
    color.setHex(paint)
    for (const [a, b, c] of faces)
      for (const idx of [a, c, b]) {
        const v = vertices[idx]
        points.push(v.x, y, v.y)
        colors.push(color.r, color.g, color.b)
      }
  }
  function walls(ring: Pair[], low: number, high: number, paint: number, windows = false) {
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length]
      quad(
        [
          [x, low, z],
          [x, high, z],
          [u, high, v],
          [u, low, v],
        ],
        paint,
      )
      if (!windows) return
      const len = Math.hypot(x - u, z - v)
      if (len < 0.12) return
      const dx = (u - x) / len,
        dz = (v - z) / len
      for (let j = 1; j <= Math.min(10, Math.floor(high / 0.09)); j++) {
        const Y = high - j * 0.082
        if (Y < 0.03) break
        const ox = dz * 0.003,
          oz = -dx * 0.003
        // 낮과 밤에 동일한 난수 순서를 써서 나무의 위치와 크기를 유지한다.
        const lit = rand() > 0.48 && night
        for (const sign of [1, -1]) {
          const l = x + dx * 0.018 + ox * sign,
            m = z + dz * 0.018 + oz * sign,
            r = u - dx * 0.018 + ox * sign,
            n = v - dz * 0.018 + oz * sign
          quad(
            [
              [l, Y, m],
              [l, Y + 0.035, m],
              [r, Y + 0.035, n],
              [r, Y, n],
            ],
            lit ? 0xffda7b : 0x83acc9,
          )
        }
      }
    })
  }
  // 도로와 잔물결은 얇은 상자 12개 삼각형 대신 평면 삼각형 2개로 그린다.
  function strip(
    x: number,
    z: number,
    w: number,
    length: number,
    y: number,
    angle: number,
    paint: number,
  ) {
    const sin = Math.sin(angle),
      cos = Math.cos(angle)
    const corner = (a: number, b: number) => [
      x + (a * w * cos) / 2 + (b * length * sin) / 2,
      y,
      z - (a * w * sin) / 2 + (b * length * cos) / 2,
    ]
    quad([corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)], paint)
  }
  box(mapCenter.x, -0.26, mapCenter.z, mapWidth, 0.38, depth, 0x779ab0)
  box(mapCenter.x, -0.04, mapCenter.z, mapWidth, 0.08, depth, 0xe8e4cf)
  // 관찰용 레이어의 수 m 높이 차를 보행 화면에서는 cm 단위로 줄인다.
  const layer = walking ? 0.02 : 1
  for (const g of map.parks) surface(g, 0.007 * layer, 0x91d489)
  for (const g of map.water) surface(g, 0.013 * layer, 0x39bbde)
  for (const [x, z] of map.ripples)
    strip(x, z, 0.05 + rand() * 0.15, 0.014, 0.017 * layer, 0, rand() > 0.5 ? 0x7fddf0 : 0xb5edf5)
  for (const [width, path] of map.roads) {
    const main = width >= 0.12
    const y = (0.022 + width * 0.065) * layer
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i]
      const d = Math.hypot(u - x, v - z)
      const a = Math.atan2(u - x, v - z)
      strip(
        (x + u) / 2,
        (z + v) / 2,
        width,
        d + 0.014,
        y,
        a,
        main ? 0x718399 : width > 0.04 ? 0xadbac2 : ivory,
      )
      if (main)
        for (let j = 0.04; j < d; j += 0.14)
          strip(x + ((u - x) * j) / d, z + ((v - z) * j) / d, 0.009, 0.071, y + 0.004 * layer, a, ivory)
    }
  }
  // 한강 위 잠실대교. 지도에서 가져온 교량 윤곽 위에 난간과 교각을 근사 배치한다.
  surface([map.bridge.slice(0, -1)], 0.256, 0x495e7b)
  const center = (z: number) => -0.623 + (z + 25) * 0.002
  for (let z = -30.8; z < -18; z += 0.49) {
    box(center(z), 0.115, z, 0.326, 0.223, 0.065, 0xadc3d0)
    box(center(z), 0.19, z, 0.396, 0.06, 0.099, 0xe3edf1)
  }
  box(-0.618, 0.235, -24.46, 0.398, 0.067, 12.94, 0x566985)
  for (const sign of [-1, 1]) {
    box(-0.618 + sign * 0.208, 0.27, -24.46, 0.033, 0.082, 12.94, ivory)
    box(-0.618 + sign * 0.208, 0.215, -24.46, 0.037, 0.046, 12.94, 0x30679b)
    for (let z = -30.6; z < -18; z += 0.82) {
      box(-0.618 + sign * 0.206, 0.349, z, 0.013, 0.184, 0.013, 0x51647d)
      box(-0.618 + sign * 0.18, 0.446, z, 0.069, 0.017, 0.022, night ? 0xffb75a : ivory)
    }
    for (let z = -30.9; z < -18; z += 0.152)
      for (let j = 1; j < 4; j++) box(-0.618 + sign * j * 0.048, 0.271, z, 0.006, 0.003, 0.072, ivory)
  }
  box(-0.618, walking ? 0.256 : 0.275, -24.46, 0.017, 0.024, 12.94, 0xf1bc52)
  for (const z of [-30.93, -17.99]) {
    // 교량 끝에서 지상 도로까지 연속된 접속 경사면
    const d = z < -20 ? -1 : 1
    quad(
      [
        [-0.838, 0.2685, z],
        [-0.398, 0.2685, z],
        [-0.398, 0.041 * layer, z + d * 1.12],
        [-0.838, 0.041 * layer, z + d * 1.12],
      ],
      0x566985,
    )
  }
  // 교량 외곽은 지도에서, 교각·선로·주탑과 케이블은 상판의 중심선을 따라 근사한다.
  function crossing(outline: Pair[], start: Pair, end: Pair, rail: boolean) {
    const [x, z] = start,
      dx = end[0] - x,
      dz = end[1] - z
    const angle = Math.atan2(dx, dz),
      length = Math.hypot(dx, dz)
    const y = rail ? 0.19 : 0.23,
      w = rail ? 0.16 : 0.26
    const deck = outline.slice(0, -1)
    surface([deck], y, rail ? 0x668c83 : 0x647992)
    walls(deck, y - 0.05, y, rail ? 0x267562 : 0xc4d8e1)
    for (let t = 0.025; t < 1; t += 0.55 / length) {
      shape(cube, x + dx * t, y / 2, z + dz * t, w * 0.8, y, 0.065, 0xb1c3cd, angle)
    }
    const midX = x + dx / 2,
      midZ = z + dz / 2
    for (const offset of rail ? [-0.052, -0.022, 0.022, 0.052] : [-0.12, 0, 0.12]) {
      shape(
        cube,
        midX + offset * Math.cos(angle),
        y + 0.012,
        midZ - offset * Math.sin(angle),
        0.012,
        rail ? 0.015 : 0.032,
        length,
        offset === 0 ? 0xffc66e : ivory,
        angle,
      )
    }
    if (rail) return
    box(midX, y + 0.48, midZ, 0.088, 0.96, 0.085, ivory)
    box(midX, y + 0.98, midZ, 0.1, 0.065, 0.1, night ? 0xffc14a : 0xe99a56)
    for (const side of [-1, 1])
      for (let i = 1; i <= 8; i++) {
        const t = side * i * 0.016,
          top = y + 0.58 + i * 0.043
        const u = midX + t * dx,
          v = midZ + t * dz
        quad(
          [
            [midX, top, midZ],
            [midX, top + 0.015, midZ],
            [u, y + 0.015, v],
            [u, y, v],
          ],
          ivory,
        )
      }
  }
  crossing(map.railBridge, [6.69, -18.34], [7.89, -32.88], true)
  crossing(map.olympicBridge, [15.18, -21.91], [13.51, -34.5], false)
  for (const [h, rings, id] of map.buildings) {
    const tint = [0xe9e8de, 0xe0e9f2, 0xf5e9cf, 0xc5d8e1, 0xe1e5e9][id % 5]
    const high = Math.max(0.072, h) + 0.018
    for (const ring of rings) walls(ring, 0.005 * layer, high, tint, high > 0.32)
    surface(rings, high, high > 0.32 ? 0xf7f5ec : [0xabc3d6, 0xe9c5ad, 0xcedee3, 0xf7f4ed][id % 4])
  }
  for (const [x, z, pink] of map.trees) {
    const r = (0.042 + rand() * 0.052) * (walking ? 0.38 : 1)
    const trunk = walking ? 0.004 : 0.019
    box(x, walking ? 0.024 : 0.069, z, trunk, walking ? 0.048 : 0.121, trunk, 0x795e4d)
    shape(
      ball,
      x,
      (walking ? 0.038 : 0.097) + r * 0.53,
      z,
      r,
      r * 1.42,
      r,
      pink ? 0xffafc8 : [0x21856b, 0x4ab678, 0x61b459, 0x80c960][Math.floor(rand() * 4)],
    )
  }
  // 가상 타워의 유리 외벽, 세로 리브와 갈라진 상단
  const [tx, tz] = map.places[1]
  shape(disk, tx, walking ? 0.12 : 0.13, tz, 0.66, walking ? 0.24 : 0.22, 0.66, ivory)
  shape(disk, tx, 0.28, tz, 0.55, 0.16, 0.55, 0x97b6cd)
  const radius = (t: number) => 0.46 - 0.32 * Math.pow(t, 1.58)
  const skin = [0x73c9ed, 0x68b3e6, 0x458cd2, 0x396dba, 0x387abf, 0x629edd]
  function stripe(t: number, a: number, extra = 0) {
    const r = radius(t) + extra
    return [tx + r * Math.cos(a), 0.35 + 5.2 * t, tz + r * Math.sin(a)]
  }
  function quad(v: number[][], c: number) {
    color.setHex(c)
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      points.push(...v[idx])
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24,
      b = a + Math.PI / 24
    for (let j = 0; j < 35; j++) {
      const t = j / 35,
        u = (j + 1) / 35
      if (j >= 32 && Math.abs(Math.cos(a + 0.39)) < 0.36) continue
      const c = night && j % 4 === 0 && i % 3 === 0 ? 0xffda7c : skin[Math.floor(i / 4) % 6]
      quad([stripe(t, a), stripe(u, a), stripe(u, b), stripe(t, b)], c)
      quad(
        [
          stripe(t, a, 0.01),
          stripe(u, a, 0.01),
          stripe(u, a + (i % 12 === 0 ? 0.061 : 0.017), 0.01),
          stripe(t, a + (i % 12 === 0 ? 0.061 : 0.017), 0.01),
        ],
        i % 12 === 0 ? 0xffffff : 0xc7edfe,
      )
      if (j < 32)
        quad(
          [
            stripe(t, a, 0.006),
            stripe(t + 0.003, a, 0.006),
            stripe(t + 0.003, b, 0.006),
            stripe(t, b, 0.006),
          ],
          j % 7 ? 0x91ceef : 0xf2ffff,
        )
    }
  }

  for (const g of [cube, ball, disk]) g.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

// 같은 앱의 A/B 재방문에는 CPU 배열만 재사용하고 GPU 버퍼는 장면마다 반환한다.
const templates = new Map<boolean, T.BufferGeometry>()
export function makeModel(night: boolean, walking = false) {
  const group = new T.Group()
  if (!walking && !templates.has(night)) templates.set(night, bakeCity(night))
  const geo = walking ? bakeCity(night, true) : new T.BufferGeometry()
  if (!walking) {
    for (const [name, a] of Object.entries(templates.get(night)!.attributes)) {
      geo.setAttribute(name, new T.BufferAttribute(a.array, a.itemSize))
    }
  }
  const city = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
  )
  group.add(city)
  const sky = new T.HemisphereLight(
    night ? 0xa8b5ff : 0xf7fbff,
    night ? 0x7766c4 : 0xc9deff,
    night ? 0.73 : 1.72,
  )
  const sun = new T.DirectionalLight(night ? 0xffb676 : 0xffefd8, night ? 0.97 : 2.21)
  sun.position.set(-4, 8, 5)
  group.add(sun, sky)
  const vehicles = Array.from({ length: walking ? 0 : 14 }, (_, i) => {
    const obj = new T.Mesh(
      new T.BoxGeometry(0.032, 0.035, i % 4 ? 0.073 : 0.142),
      new T.MeshBasicMaterial({
        color: night ? (i % 2 ? 0xff6e58 : 0xffdc8a) : [0x2468e3, 0xffaf27, 0xef6052, 0xffffff][i % 4],
      }),
    )
    group.add(obj)
    return obj
  })
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  return {
    group,
    animate(t: number) {
      vehicles.forEach((v, i) => {
        const dir = i % 2 ? 1 : -1
        const s = (i * 2.87 + (still ? 0 : t * 0.35)) % 12.73
        v.position.set(-0.618 + dir * (0.028 + 0.048 * (i % 3)), 0.29, dir > 0 ? -30.83 + s : -18.1 - s)
      })
    },
    dispose() {
      for (const mesh of [city, ...vehicles]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      sun.dispose()
      group.clear()
    },
  }
}
