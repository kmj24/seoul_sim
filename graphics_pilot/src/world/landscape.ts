import { hemisphereDefault, sunOffset } from '../graphics/lighting/daylight'
import { vertexColors, type MaterialLibrary } from '../graphics/materials/library'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch, leaf, pole, random, round } from './batch'
import { drape } from './drape'
import { bridge, inWater, rings } from './lake'
import { buildings, streets, trialSpawn, type Pair } from './site'
import { ground, gradeStart, gradeEnd, type Terrain } from './terrain'
import { buildTower } from './towerView'
import { bottom, left, right, top, type Point } from './zones'

function polygon(ring: Pair[]) {
  return new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)))
}

// 땅은 한 장으로 잇고 호수 자리만 비운다. 섬은 따로 채운다.
// 구멍이 땅의 가장자리를 벗어나면 삼각형 분할이 구멍을 버리므로 호수보다 넓게 잡는다.
export function terrain() {
  const [lake, ...islands] = rings
  const far = 420
  const xs = [left, right, ...lake.map((p) => p[0])],
    zs = [top, bottom, ...lake.map((p) => p[1])]
  const x0 = Math.min(...xs) - far,
    x1 = Math.max(...xs) + far,
    z0 = Math.min(...zs) - far,
    z1 = Math.max(...zs) + far
  const land = polygon([
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ])
  land.holes.push(new T.Path(polygon(lake).getPoints()))
  return new T.ShapeGeometry([land, ...islands.map(polygon)]).rotateX(-Math.PI / 2)
}

// 서쪽 수로의 나무 다리. 실제 모습의 자료가 없어 폭, 재질과 기둥은 추정했다.
function buildBridge(batch: Batch) {
  const { from, to, length, width } = bridge
  const yaw = -Math.atan2(to[1] - from[1], to[0] - from[0])
  const ux = (to[0] - from[0]) / length,
    uz = (to[1] - from[1]) / length
  // 다리를 따라 s, 옆으로 v만큼 떨어진 곳에 놓는다.
  const put = (c: number, s: number, y: number, v: number, w: number, h: number, d: number) =>
    batch.box(c, from[0] + ux * s - uz * v, y, from[1] + uz * s + ux * v, w, h, d, yaw)
  put(0x6d4a35, length / 2, -0.12, 0, length, 0.2, width)
  const planks = Math.round(length / 0.4)
  for (let i = 0; i < planks; i++)
    put([0xb98a62, 0xa97a54, 0xc3966d][i % 3], ((i + 0.5) * length) / planks, 0.025, 0, 0.36, 0.06, width - 0.1)
  for (const side of [-1, 1]) {
    put(0x8a5a3e, length / 2, -0.05, side * (width / 2 + 0.06), length, 0.36, 0.14)
    for (const s of [0.2, 0.5, 0.8]) put(0x5d4334, s * length, -0.6, side * (width / 2 - 0.35), 0.34, 0.9, 0.34)
    // 네 귀퉁이의 등은 난간 선 위에 있어 따로 막지 않아도 된다.
    for (const s of [0.1, length - 0.1]) {
      put(0x243f4b, s, 0.75, (side * width) / 2, 0.2, 1.5, 0.2)
      put(0xfff4c9, s, 1.62, (side * width) / 2, 0.24, 0.26, 0.24)
      put(0x243f4b, s, 1.8, (side * width) / 2, 0.34, 0.08, 0.34)
    }
  }
}

// 걷는 위치와 관계없이 한 번만 만드는 하늘, 땅, 호수, 길, 건물과 먼 풍경.
// 가까운 소품은 dressing.ts가 구역마다 만든다.
export function landscape(scene: T.Scene, mode: Terrain, sun: T.DirectionalLight, materials: MaterialLibrary) {
  const { next, pick } = random(20261221)
  const pavement = new Batch('flat', 'none'),
    backdrop = new Batch('flat', 'none'),
    ripples = new Batch('flat', 'none'),
    facade = new Batch(mode, 'none')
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
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = -1
  scene.add(sky)
  scene.fog = new T.FogExp2(0xcde8f3, 0.0015)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -76, right: 76, top: 76, bottom: -76, near: 1, far: 220 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00024
  const hemisphere = new T.HemisphereLight(0xfffaff, 0xd8d9d6, hemisphereDefault)
  scene.add(sun, sun.target, hemisphere)
  for (let i = 0; i < 23; i++) {
    const x = next() * 1600 - 800,
      y = 80 + next() * 235,
      z = -560 - next() * 130
    for (let j = 0; j < 7; j++)
      backdrop.add(round, 0xfffdf6, x + j * 20, y + next() * 10, z, 30 + next() * 25, 6 + next() * 17, 21)
  }

  const grass = new T.Mesh(drape(terrain(), mode), new T.MeshLambertMaterial({ color: 0x91c865 }))
  grass.receiveShadow = true
  scene.add(grass)

  // 건물 외벽은 한 덩어리로 그린다. 창은 벽 앞의 사각형 한 장이다.
  const pane = new T.PlaneGeometry()
  const shapes = buildings.map(({ ring, height }) => {
    const base = ground(mode, ring[0][1])
    const turn = Math.sign(
      ring.reduce((s, [x, z], i) => {
        const [a, b] = ring[(i + 1) % ring.length]
        return s + x * b - z * a
      }, 0),
    )
    ring.forEach(([x, z], i) => {
      const [a, b] = ring[(i + 1) % ring.length],
        dx = a - x,
        dz = b - z
      const len = Math.hypot(dx, dz),
        yaw = Math.atan2(dz * turn, -dx * turn)
      const ox = (dz / len) * turn * 0.08,
        oz = (-dx / len) * turn * 0.08
      for (let k = 1.7; k < len - 1; k += 3) {
        const u = x + (k * dx) / len + ox,
          v = z + (k * dz) / len + oz
        for (let y = 2; y < height - 1; y += 3.2)
          facade.add(
            pane,
            pick([0x61839a, 0x759eb3, 0xaac9cd]),
            u,
            y + base - ground(mode, v),
            v,
            1.85,
            1.95,
            1,
            yaw,
          )
      }
    })
    return new T.ExtrudeGeometry(polygon(ring), { depth: height, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, base, 0)
  })
  const houses = new T.Mesh(mergeGeometries(shapes), new T.MeshLambertMaterial({ color: 0xeadfca }))
  houses.receiveShadow = houses.castShadow = true
  scene.add(houses)
  for (const shape of shapes) shape.dispose()
  pane.dispose()

  // 보행 범위의 끝에 낮은 돌 경계를 둔다. 물 위에는 두지 않는다.
  for (let x = left; x < right; x += 10)
    for (const z of [top, bottom])
      if (!inWater({ x: x + 5, z })) pavement.box(0xeadaba, x + 5, 0.055, z, 10, 0.16, 0.26)
  for (let z = top; z < bottom; z += 10)
    for (const x of [left, right])
      if (!inWater({ x, z: z + 5 })) pavement.box(0xeadaba, x, 0.055, z + 5, 0.26, 0.16, 10)

  const lake = rings[0]
  const xs = lake.map((p) => p[0]),
    zs = lake.map((p) => p[1])
  const west = Math.min(...xs),
    north = Math.min(...zs)
  const spanX = Math.max(...xs) - west,
    spanZ = Math.max(...zs) - north
  const surface = new T.Mesh(
    new T.PlaneGeometry(spanX + 4, spanZ + 4).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x59b9cf }),
  )
  surface.position.set(west + spanX / 2, -0.42, north + spanZ / 2)
  scene.add(surface)
  for (let i = 0; i < 5200; i++) {
    const x = west + next() * spanX,
      z = north + next() * spanZ
    const length = 0.35 + next() * 5
    if (!inWater({ x: x - length / 2 - 0.5, z }) || !inWater({ x: x + length / 2 + 0.5, z })) continue
    ripples.box(pick([0x6dc8d5, 0x94dee0, 0xc7efec, 0x47adc4]), x, -0.39, z, length, 0.01, 0.025 + next() * 0.18)
  }
  const colored = materials.permanent(vertexColors)
  const water = ripples.finish(scene, false, colored)

  // 보행 범위 바깥을 둘러싸는 나무와 건물 배경. 서호 위에는 세우지 않는다.
  const outside = (gap: number, step: number, put: (x: number, z: number, yaw: number) => void) => {
    const x0 = left - gap,
      x1 = right + gap,
      z0 = top - gap,
      z1 = bottom + gap
    for (let x = x0; x <= x1; x += step) for (const z of [z0, z1]) put(x, z, 0)
    for (let z = z0 + step; z < z1; z += step) for (const x of [x0, x1]) put(x, z, Math.PI / 2)
  }
  outside(9, 8, (a, b) => {
    const x = a + (next() - 0.5) * 5,
      z = b + (next() - 0.5) * 5
    if (inWater({ x, z })) return
    const y = ground(mode, z),
      h = 4.5 + next() * 2.5
    backdrop.add(pole, 0x704936, x, y + h * 0.32, z, 0.5, h * 0.66, 0.5)
    for (let j = 0; j < 3; j++)
      backdrop.add(
        leaf,
        pick([0x3c9574, 0x74b86c, 0x56a28a]),
        x + (next() - 0.5) * 2.4,
        y + h + next() - 0.6,
        z + (next() - 0.5) * 2.4,
        2 + next(),
        1.6 + next(),
        2 + next(),
      )
  })
  for (let ring = 0; ring < 3; ring++)
    outside(62 + ring * 83, 27, (a, b, yaw) => {
      const x = a + (next() - 0.5) * 14,
        z = b + (next() - 0.5) * 24
      const w = 13 + next() * 13,
        h = 16 + next() * 29 + ring * 17
      if ([-22, 0, 22].some((d) => inWater({ x: x + d, z }) || inWater({ x, z: z + d }))) return
      const y = ground(mode, z)
      backdrop.box(pick([0xb6cbd3, 0xbfd7dd, 0xffebcc, 0xe4e5df]), x, y + h / 2, z, w, h, 18, yaw)
      for (let j = 3; j < h - 2; j += 3.8) backdrop.box(0x6793ac, x, y + j, z, w - 2, 1.75, 18.3, yaw)
      backdrop.box(0xd8e2df, x, y + h + 1.1, z, w * 0.5, 2.2, 10, yaw)
    })
  // 길은 중심선과 폭에서 계산하며 보도 포장은 길이 방향으로 반복한다.
  const pavingSource = () => {
    const pavingCanvas = document.createElement('canvas')
    pavingCanvas.width = pavingCanvas.height = 512
    const ctx = pavingCanvas.getContext('2d')!
    ctx.fillStyle = '#c7aa8e'
    ctx.fillRect(0, 0, 512, 512)
    for (let j = 0; j < 16; j++)
      for (let i = -1; i < 8; i++) {
        ctx.fillStyle = ['#e7c7a4', '#eed5b5', '#e4c3a1', '#f1d7b6', '#e9cba7'][Math.floor(next() * 5)]
        ctx.fillRect(i * 64 + 32 * (j % 2), j * 32, 62, 30)
      }
    const paving = new T.CanvasTexture(pavingCanvas)
    paving.colorSpace = T.SRGBColorSpace
    paving.wrapS = paving.wrapT = T.RepeatWrapping
    paving.anisotropy = 4
    return paving
  }
  const mat = materials.permanent({
    create: () => new T.MeshLambertMaterial({ side: T.DoubleSide }),
    map: pavingSource,
  })
  const trails: T.BufferGeometry[] = []
  for (const { id, line, width } of streets)
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i]
      const length = Math.hypot(u - x, v - z),
        a = -Math.atan2(v - z, u - x)
      const trail = width <= 3.1,
        w = trail ? width * 1.35 : width
      // 겹치는 포장이 같은 높이에서 깜빡이지 않게 조금씩 띄운다.
      const y = trail ? 0.035 + (i % 6) * 0.002 + (id % 5) * 0.0004 : 0.018 + (id % 7) * 0.0012
      const cx = (x + u) / 2,
        cz = (z + v) / 2
      if (trail) {
        const geo = new T.PlaneGeometry(length + 0.45, w).rotateX(-Math.PI / 2)
        const uv = geo.getAttribute('uv')
        for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) * length) / 4, (uv.getY(j) * w) / 4)
        trails.push(geo.rotateY(a).translate(cx, y, cz))
      } else {
        pavement.box(0x758495, cx, y - 0.025, cz, length, 0.05, w, a)
        if (w > 7)
          for (let k = 0; k < length; k += 5)
            pavement.box(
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
        pavement.box(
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
  const paths = new T.Mesh(drape(mergeGeometries(trails), mode), mat)
  paths.receiveShadow = true
  scene.add(paths)
  for (const geo of trails) geo.dispose()
  buildBridge(pavement)
  buildTower(scene, mode, facade, materials, pavingSource)
  // Three는 불투명 메시를 재질 ID 순으로 그린다. 재질 공유 후에도
  // 같은 깊이에 겹친 창문과 외벽, 연석은 G01 순서로 그려야 한다.
  facade.finish(scene, false, colored).renderOrder = 1
  if (mode === 'grade') {
    for (let z = trialSpawn.z; z <= gradeEnd + 2; z += 2)
      for (const side of [-1, 1]) pavement.box(0xffbb37, trialSpawn.x + side * 0.9, 0.078, z, 0.14, 0.02, 0.78)
    for (const z of [gradeStart, gradeEnd]) pavement.box(0xfff4be, trialSpawn.x, 0.078, z, 1.8, 0.02, 0.14)
  }
  pavement.finish(scene, false, colored, mode).renderOrder = 2
  backdrop.finish(scene, false, colored).renderOrder = 3
  function animate(time: number, { x, z }: Point) {
    water.position.x = Math.sin(time * 0.63) * 0.48
    // 하늘과 그림자는 걷는 사람을 따라간다. 그림자는 10m씩 옮겨 가장자리 떨림을 줄인다.
    sky.position.set(x, 0, z)
    const sx = Math.round(x / 10) * 10,
      sz = Math.round(z / 10) * 10
    sun.target.position.set(sx, 0, sz)
    sun.position.copy(sun.target.position).add(sunOffset)
  }
  return { animate, paths, pavingSource, hemisphere }
}
