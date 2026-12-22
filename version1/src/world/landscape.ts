import * as T from 'three'
import { drape } from './drape'
import { ground, gradeStart, gradeEnd, type Terrain } from './terrain'
import { trialSpawn, bank, benches, lamps, roads, shore, tower, trees, type Pair, type Tile } from './site'

// 정적 소품을 재질별로 모아 한 번에 그린다. 정점 색상은 선형 공간에서 계산한다.
class Batch {
  constructor(private mode: Terrain = 'flat') {}
  positions: number[] = []
  colors: number[] = []
  add(
    shape: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    tilt = 0,
  ) {
    y += ground(this.mode, z)
    const v = new T.Vector3(),
      c = new T.Color(color)
    const q = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, tilt, 'YXZ'))
    const p = shape.getAttribute('position')
    for (let i = 0; i < (shape.index?.count ?? p.count); i++) {
      v.fromBufferAttribute(p, shape.index?.getX(i) ?? i)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(q)
      this.positions.push(v.x + x, v.y + y, v.z + z)
      this.colors.push(c.r, c.g, c.b)
    }
  }
  finish(scene: T.Scene, shadow: boolean, surface: Terrain = 'flat') {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const obj = new T.Mesh(
      drape(geo, surface),
      new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    )
    obj.castShadow = shadow
    obj.receiveShadow = true
    scene.add(obj)
    this.positions = []
    this.colors = []
    return obj
  }
}

function polygon(ring: Pair[]) {
  return new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)))
}

export function landscape(scene: T.Scene, tiles: Tile[], mode: Terrain) {
  let seed = 20261221
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (colors: number[]) => colors[Math.floor(rnd() * colors.length)]
  const cube = new T.BoxGeometry()
  const leaf = new T.DodecahedronGeometry(1, 0)
  const round = new T.IcosahedronGeometry(1, 1)
  const pole = new T.CylinderGeometry(0.38, 0.5, 1, 8)
  const staticPark = new Batch(mode),
    pavement = new Batch(),
    backdrop = new Batch(),
    details = new Batch(mode)
  function box(
    b: Batch,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
  ) {
    b.add(cube, c, x, y, z, w, h, d, yaw)
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(1200, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying float up; void main(){up=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying float up;
      void main(){
        vec3 horizon=vec3(.92,.93,.82), zenith=vec3(.13,.54,.93);
        gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.06,.47,up)),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = -1
  scene.add(sky)
  scene.fog = new T.FogExp2(0xcde8f3, 0.0015)
  const sun = new T.DirectionalLight(0xffedd4, 2.05)
  sun.position.set(-42, 76, -36)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -76, right: 76, top: 76, bottom: -76, near: 1, far: 220 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00024
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xd8d9d6, 1.74))
  for (let i = 0; i < 23; i++) {
    const x = rnd() * 1600 - 800,
      y = 80 + rnd() * 235,
      z = -560 - rnd() * 130
    for (let j = 0; j < 7; j++)
      backdrop.add(round, 0xfffdf6, x + j * 20, y + rnd() * 10, z, 30 + rnd() * 25, 6 + rnd() * 17, 21)
  }

  // 바닥과 건물은 구역 관리자에서 받은 동일한 경계로 만든다.
  for (const tile of tiles) {
    const grassGeometry = new T.ShapeGeometry(polygon(tile.land)).rotateX(-Math.PI / 2)
    const grass = new T.Mesh(drape(grassGeometry, mode), new T.MeshLambertMaterial({ color: 0x91c865 }))
    grass.receiveShadow = true
    scene.add(grass)
    for (const { ring, height } of tile.buildings) {
      const g = new T.ExtrudeGeometry(polygon(ring), { depth: height, bevelEnabled: false }).rotateX(
        -Math.PI / 2,
      )
      const house = new T.Mesh(g, new T.MeshLambertMaterial({ color: 0xeadfca }))
      house.position.y = ground(mode, ring[0][1])
      house.receiveShadow = house.castShadow = true
      scene.add(house)
      ring.forEach(([x, z], i) => {
        const [a, b] = ring[(i + 1) % ring.length],
          dx = a - x,
          dz = b - z
        const len = Math.hypot(dx, dz),
          yaw = -Math.atan2(dz, dx)
        if (x === a && x === 0) return
        for (let k = 1.7; k < len - 1; k += 3)
          for (let y = 2; y < height - 1; y += 3.2)
            box(
              staticPark,
              pick([0x61839a, 0x759eb3, 0xaac9cd]),
              x + (k * dx) / len,
              y,
              z + (k * dz) / len,
              1.85,
              1.95,
              0.15,
              yaw,
            )
      })
    }
  }
  // 구역 밖은 배경만 그린다. 네 모서리의 낮은 돌 경계가 플레이 범위를 표시한다.
  const apron = new T.Mesh(
    drape(new T.ShapeGeometry(polygon([...bank, [250, 200], [-200, 200]])).rotateX(-Math.PI / 2), mode),
    new T.MeshLambertMaterial({ color: 0x88ba64 }),
  )
  apron.position.y = -0.08
  scene.add(apron)
  for (const x of [-50, 50]) box(pavement, 0xeadaba, x, 0.055, (50 + shore(x)) / 2, 0.26, 0.16, 50 - shore(x))
  box(pavement, 0xeadaba, 0, 0.055, 50, 100, 0.16, 0.26)

  // 호수의 납작한 파문과 맞은편 스카이라인
  const lake = new T.Mesh(
    new T.PlaneGeometry(1200, 320).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x59b9cf }),
  )
  lake.position.set(0, -0.42, -147)
  scene.add(lake)
  const ripples = new Batch()
  for (let i = 0; i < 2000; i++) {
    const z = -25 - rnd() * 225,
      x = rnd() * 520 - 260
    box(
      ripples,
      pick([0x6dc8d5, 0x94dee0, 0xc7efec, 0x47adc4]),
      x,
      -0.39,
      z,
      0.35 + rnd() * 5,
      0.01,
      0.025 + rnd() * 0.18,
    )
  }
  const water = ripples.finish(scene, false)
  for (let row = 0; row < 3; row++)
    for (let i = -15; i <= 15; i++) {
      const x = i * 26 + (rnd() - 0.5) * 16,
        z = -270 - row * 83 - rnd() * 25
      if (Math.abs(x - tower[0]) < 27) continue
      const w = 13 + rnd() * 15,
        h = 16 + rnd() * 29 + row * 17
      box(backdrop, pick([0xb6cbd3, 0xbfd7dd, 0xffebcc, 0xe4e5df]), x, h / 2, z, w, h, 18)
      for (let j = 3; j < h - 2; j += 3.8) box(backdrop, 0x6793ac, x, j, z + 9, w - 2, 1.75, 0.15)
      box(backdrop, 0xd8e2df, x, h + 1.1, z, w * 0.5, 2.2, 10)
    }
  for (let i = 0; i < 110; i++)
    backdrop.add(leaf, pick([0x3c9574, 0x74b86c, 0x56a28a]), i * 7 - 385, 3, -249, 8, 5 + rnd() * 6, 6)
  // 먼 랜드마크는 화면 구도에 맞춘 축소 외관이다. 지도상의 수평 중심은 유지한다.
  const [tx, tz] = tower
  const sections = 52
  for (let j = 0; j < sections; j++) {
    const t = j / sections,
      r = 19 - 14 * Math.pow(t, 1.6)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      if (j >= 48 && Math.abs(Math.cos(a + 0.4)) < 0.36) continue
      const x = tx + r * Math.sin(a),
        z = tz + r * Math.cos(a),
        y = j * 3.05 + 1.5
      box(
        backdrop,
        [0x69a5c8, 0x5996c2, 0x4083b2, 0x3978a3, 0x7cb5d3, 0xa1d2e1][Math.floor(i / 4)],
        x,
        y,
        z,
        r * 0.28,
        3.12,
        0.78,
        a,
      )
      box(
        backdrop,
        0xe5f6fa,
        x + 0.49 * Math.sin(a),
        y,
        z + 0.49 * Math.cos(a),
        i % 4 === 0 ? 0.42 : 0.16,
        3.18,
        0.3,
        a,
      )
      if (j % 4 === 0)
        box(backdrop, 0xb8e1eb, x + 0.45 * Math.sin(a), y, z + 0.45 * Math.cos(a), r * 0.27, 0.24, 0.16, a)
    }
  }

  // 산책로는 중심선과 폭에서 계산하며 보도 포장은 길이 방향으로 반복한다.
  const pavingCanvas = document.createElement('canvas')
  pavingCanvas.width = pavingCanvas.height = 512
  const ctx = pavingCanvas.getContext('2d')!
  ctx.fillStyle = '#c7aa8e'
  ctx.fillRect(0, 0, 512, 512)
  for (let j = 0; j < 16; j++)
    for (let i = -1; i < 8; i++) {
      ctx.fillStyle = ['#e7c7a4', '#eed5b5', '#e4c3a1', '#f1d7b6', '#e9cba7'][Math.floor(rnd() * 5)]
      ctx.fillRect(i * 64 + 32 * (j % 2), j * 32, 62, 30)
    }
  const paving = new T.CanvasTexture(pavingCanvas)
  paving.colorSpace = T.SRGBColorSpace
  paving.wrapS = paving.wrapT = T.RepeatWrapping
  paving.anisotropy = 4
  const mat = new T.MeshLambertMaterial({ map: paving, side: T.DoubleSide })
  for (const { line, width } of roads)
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i]
      if (Math.min(x, u) > 85 || Math.max(x, u) < -85 || Math.min(z, v) > 78 || Math.max(z, v) < -58) continue
      const length = Math.hypot(u - x, v - z),
        a = -Math.atan2(v - z, u - x)
      const trail = width <= 3.1,
        w = trail ? width * 1.35 : width
      const y = trail ? 0.035 + i * 0.002 : 0.018
      const cx = (x + u) / 2,
        cz = (z + v) / 2
      if (trail) {
        const geo = new T.PlaneGeometry(length + 0.45, w).rotateX(-Math.PI / 2)
        const uv = geo.getAttribute('uv')
        for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) * length) / 4, (uv.getY(j) * w) / 4)
        geo.rotateY(a).translate(cx, y, cz)
        const path = new T.Mesh(drape(geo, mode), mat)
        path.receiveShadow = true
        scene.add(path)
      } else {
        box(pavement, 0x758495, cx, y - 0.025, cz, length, 0.05, w, a)
        if (w > 7)
          for (let k = 0; k < length; k += 5)
            box(
              pavement,
              0xfff6d3,
              x + ((u - x) * k) / length,
              y + 0.004,
              z + ((v - z) * k) / length,
              2.5,
              0.005,
              0.16,
              a,
            )
      }
      for (const side of [-1, 1])
        box(
          pavement,
          0xd9ceb9,
          cx + (side * Math.sin(a) * w) / 2,
          0.018,
          cz + (side * Math.cos(a) * w) / 2,
          length,
          0.064,
          0.18,
          a,
        )
    }
  if (mode === 'grade') {
    for (let z = trialSpawn.z; z <= gradeEnd + 2; z += 2) {
      for (const side of [-1, 1])
        box(pavement, 0xffbb37, trialSpawn.x + side * 0.9, 0.078, z, 0.14, 0.02, 0.78)
    }
    for (const z of [gradeStart, gradeEnd]) box(pavement, 0xfff4be, trialSpawn.x, 0.078, z, 1.8, 0.02, 0.14)
  }
  pavement.finish(scene, false, mode)
  const iron = 0x243f4b
  for (const [x, z] of benches) {
    for (const side of [-1, 1]) {
      box(staticPark, iron, x + side, 0.32, z, 0.085, 0.62, 0.52)
      box(staticPark, iron, x + side, 0.63, z + 0.25, 0.07, 0.84, 0.07)
    }
    for (let k = 0; k < 4; k++)
      box(staticPark, 0xad6544, x, 0.54, z - 0.26 + k * 0.15, 2.6, 0.09, 0.13, 0.084)
    for (let k = 0; k < 3; k++)
      box(staticPark, 0xbe744d, x, 0.74 + k * 0.15, z + 0.25, 2.6, 0.12, 0.08, 0.084)
  }
  for (const [x, z] of lamps) {
    staticPark.add(pole, iron, x, 1.75, z, 0.13, 3.5, 0.13)
    staticPark.add(pole, iron, x, 0.24, z, 0.33, 0.48, 0.33)
    staticPark.add(pole, 0xfff4c9, x, 3.53, z, 0.48, 0.52, 0.48)
    staticPark.add(pole, iron, x, 3.86, z, 0.66, 0.16, 0.66)
    staticPark.add(pole, iron, x, 4, z, 0.1, 0.26, 0.1)
  }
  for (let i = -85; i < 85; i += 2.5) {
    const y = shore(i) + 0.45,
      end = shore(i + 2.5) + 0.45
    box(staticPark, iron, i, 0.5, y, 0.09, 1, 0.09)
    for (const h of [0.42, 0.96])
      box(
        staticPark,
        h === 0.96 ? 0x83503a : iron,
        i + 1.25,
        h,
        (y + end) / 2,
        Math.hypot(2.5, end - y) + 0.04,
        0.077,
        0.08,
        -Math.atan2(end - y, 2.5),
      )
  }

  const planted = [...trees]
  for (let i = -85; i < 85; i += 7) planted.push([i, 57 + rnd() * 6])
  for (const x of [-58, 58]) for (let z = -23; z < 55; z += 7) planted.push([x, z])
  planted.forEach(([x, z], i) => {
    const pink = i % 4 === 1 || i % 7 === 2
    const height = 4.5 + rnd() * 2
    staticPark.add(pole, 0x704936, x, height * 0.32, z, 0.53, height * 0.66, 0.53)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4
      const u = Math.sin(a),
        v = Math.cos(a)
      staticPark.add(
        pole,
        0x754936,
        x + u * 0.55,
        height * 0.56,
        z + v * 0.55,
        0.23,
        2.35,
        0.21,
        a - Math.PI / 2,
        -0.62,
      )
      for (let k = 0; k < 3; k++) {
        const r = 1.05 + rnd() * 0.85
        const c = pink
          ? pick([0xf08ba7, 0xffc0cb, 0xff9fb2, 0xffd3d5])
          : pick([0x61a744, 0x7bbb4d, 0x33875a, 0x9acd53, 0x5aa95d])
        staticPark.add(
          leaf,
          c,
          x + u * (k === 2 ? 0.4 : 1.65) + rnd() - 0.5,
          height + (k === 2 ? 1 : 0) + rnd() - 0.6,
          z + v * 1.56 + rnd() - 0.5,
          r,
          r * 0.79,
          r,
          a,
        )
      }
    }
    if (z < -3)
      for (let j = 0; j < 50; j++) {
        const u = x + (rnd() - 0.5) * 3,
          v = z + (rnd() - 0.5) * 2
        details.add(leaf, pick([0x428349, 0x6ba845, 0x96bd43]), u, 0.1, v, 0.22, 0.18 + rnd() * 0.2, 0.2)
        details.add(leaf, pick([0xffc657, 0xfff6d6, 0xff83ab]), u, 0.35, v, 0.073, 0.05, 0.073)
      }
  })
  for (let j = 0; j < 1900; j++) {
    const x = rnd() * 102 - 51,
      z = shore(x) + 1 + rnd() * 1.5
    details.add(leaf, pick([0x86b846, 0x4a9958, 0x63b064]), x, 0.13, z, 0.28, 0.13 + rnd() * 0.38, 0.22)
    if (j % 3 === 0) details.add(leaf, 0xffcf64, x, 0.45, z, 0.06, 0.06, 0.06)
  }
  for (let j = 0; j < 560; j++) {
    const x = rnd() * 50 - 45,
      z = -14 + rnd() * 20 - 10
    details.add(leaf, pick([0xff92a8, 0xffd3cd, 0xffe8de]), x, 0.061, z, 0.038, 0.006, 0.023, rnd() * 6)
  }
  staticPark.finish(scene, true)
  backdrop.finish(scene, false)
  details.finish(scene, false)
  for (const g of [pole, leaf, cube, round]) g.dispose()
  return (time: number) => {
    water.position.x = Math.sin(time * 0.63) * 0.48
  }
}
