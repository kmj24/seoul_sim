import type { MaterialLibrary } from '../graphics/materials/library'
import type { TextureSource } from '../graphics/assets/textures'
import * as T from 'three'
import { Batch } from './batch'
import { ground, type Terrain } from './terrain'
import { approach, around, plazaRing, radius, tower, towerHeight } from './tower'

const sides = 96,
  lobby = 15,
  crown = 0.9
// 층 네 개와 유리 네 칸을 한 장에 그려 반복한다. 멀리서는 밉맵이 색을 섞는다.
function glass() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const tones = ['#8fc3dd', '#7fb7d6', '#9bcbe0', '#86bcd8', '#78b0d0']
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = tones[(x * 3 + y * 2) % 5]
      ctx.fillRect(x * 64, y * 64, 64, 64)
      ctx.fillStyle = '#e9f5f8'
      ctx.fillRect(x * 64, y * 64, 5, 64)
      ctx.fillStyle = '#5f97b7'
      ctx.fillRect(x * 64, y * 64 + 50, 64, 14)
    }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

// 꼭대기는 마주 보는 두 겹의 외벽으로 갈라진다.
const open = (t: number, local: number) =>
  t > crown && Math.abs(Math.sin(local - Math.PI / 4)) < 0.16 + (t - crown) * 3.4

export function towerShell() {
  const levels = 72
  const positions: number[] = [],
    uvs: number[] = [],
    index: number[] = []
  for (let j = 0; j <= levels; j++) {
    const h = lobby + ((towerHeight - lobby) * j) / levels
    for (let i = 0; i <= sides; i++) {
      const [x, z] = around(h, (i * 2 * Math.PI) / sides)
      positions.push(x, h, z)
      uvs.push(i / 4, h / 4.5 / 4)
    }
  }
  const row = sides + 1
  for (let j = 0; j < levels; j++)
    for (let i = 0; i < sides; i++) {
      if (open((j + 0.5) / levels, ((i + 0.5) * 2 * Math.PI) / sides)) continue
      const a = j * row + i
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  const shell = new T.BufferGeometry()
  shell.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  shell.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  shell.setIndex(index)
  shell.computeVertexNormals()
  return shell
}

// 밝은 세로 띠. 멀리서도 위로 모이는 윤곽이 보인다.
export function towerRibs() {
  const levels = 72,
    ribs = 16,
    positions: number[] = [],
    index: number[] = []
  for (let i = 0; i < ribs; i++) {
    const local = ((i + 0.5) * 2 * Math.PI) / ribs
    for (let j = 0; j <= levels; j++) {
      const t = j / levels,
        h = lobby + (towerHeight - lobby) * t
      const wide = (0.55 - 0.2 * t) / radius(h, local)
      for (const d of [-wide, wide]) {
        const [x, z] = around(h, local + d, 0.28)
        positions.push(x, h, z)
      }
      if (j === levels || open((j + 0.5) / levels, local)) continue
      const a = positions.length / 3 - 2
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function sign() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#17323f'
  ctx.fillRect(0, 0, 1024, 128)
  ctx.fillStyle = '#fff3d2'
  ctx.font = '700 84px "Pretendard Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('롯데월드타워', 512, 68)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// 포장은 pavement에, 로비와 입구는 facade에 모아 그리기 호출을 늘리지 않는다.
export function buildTower(
  scene: T.Scene,
  mode: Terrain,
  facade: Batch,
  materials: MaterialLibrary,
  paving: TextureSource,
) {
  const base = ground(mode, tower[1])
  const shell = new T.Mesh(
    towerShell(),
    materials.permanent({
      create: () => new T.MeshLambertMaterial({ emissive: 0x1d3a49, side: T.DoubleSide, fog: false }),
      map: glass,
    }),
  )
  // 안개를 받지 않아야 650m 떨어진 꼭대기도 하늘과 구분된다.
  const ribs = new T.Mesh(
    towerRibs(),
    new T.MeshLambertMaterial({ color: 0xf4fafb, side: T.DoubleSide, fog: false }),
  )
  for (const mesh of [shell, ribs]) {
    mesh.position.y = base
    scene.add(mesh)
  }

  // 광장과 동문으로 가는 길. 도로보다 낮게 깔아 겹치는 곳에서는 도로가 보인다.
  const [[px, pz], [gx, gz]] = approach
  const length = Math.hypot(px - gx, pz - gz)
  const nx = ((pz - gz) / length) * 3.2,
    nz = (-(px - gx) / length) * 3.2
  const flat = (ring: number[][]) => new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)))
  const floor = new T.ShapeGeometry([
    flat(plazaRing),
    flat([
      [gx + nx, gz + nz],
      [px + nx, pz + nz],
      [px - nx, pz - nz],
      [gx - nx, gz - nz],
    ]),
  ]).rotateX(-Math.PI / 2)
  const uv = floor.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4)
  const plaza = new T.Mesh(
    floor,
    materials.permanent({ create: () => new T.MeshLambertMaterial({ color: 0xe3e6e4 }), map: paving }),
  )
  plaza.position.y = base + 0.014
  plaza.receiveShadow = true
  scene.add(plaza)

  // 로비는 유리 뒤에 불이 켜진 것처럼 따뜻한 색으로 칠하고 굵은 기둥을 세운다.
  const glow = new Batch(mode, 'none')
  const wall = (
    local: number,
    y: number,
    out: number,
    c: number,
    w: number,
    h: number,
    d: number,
    lit = facade,
  ) => {
    const [x, z] = around(0, local, out)
    // 벽이 바라보는 방향. 둥근 모서리에서도 외곽선을 따른다.
    const [ax, az] = around(0, local - 0.01),
      [bx, bz] = around(0, local + 0.01)
    lit.box(c, x, y, z, w, h, d, -Math.atan2(bz - az, bx - ax))
  }
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / sides
    const [x, z] = around(0, (i * 2 * Math.PI) / sides),
      [u, v] = around(0, ((i + 1) * 2 * Math.PI) / sides)
    const w = Math.hypot(u - x, v - z)
    wall(a, 6.6, -0.45, [0xf3dcae, 0xeccf98, 0xf7e6c4][i % 3], w + 0.3, 13.2, 0.3, glow)
    wall(a, 14.1, -0.1, 0xdfeaec, w + 0.2, 1.9, 0.7)
    wall(a, 0.3, -0.12, 0x8d9ba1, w + 0.2, 0.6, 0.5)
    wall((i * 2 * Math.PI) / sides, 6.9, -0.2, 0xcfdde0, 0.22, 13, 0.36)
    if (i % 2 === 0) wall(a, 7.4, -0.26, 0xdce6e6, w * 2 + 0.2, 0.18, 0.2)
  }
  for (let i = 0; i < 4; i++)
    for (const d of [-0.42, 0.42]) wall((i * Math.PI) / 2 + d, 6.9, -0.35, 0xaebcc2, 2.6, 13.6, 1)
  for (const local of [0, Math.PI / 2]) {
    // 문, 문틀, 차양과 이름판. 문은 닫혀 있고 안쪽은 만들지 않는다.
    const d = 1 / 31
    wall(local, 2.1, -0.1, 0x243f4b, 11.4, 4.2, 0.5)
    for (const k of [-4.2, -1.4, 1.4, 4.2]) {
      wall(local + k * d, 1.9, 0.08, 0xfff0cb, 2.4, 3.6, 0.3, glow)
      wall(local + k * d, 1.8, 0.18, 0x9db4bd, 0.09, 3.5, 0.24)
    }
    wall(local, 5.1, 2.1, 0xeef3f3, 16, 0.36, 5)
    wall(local, 4.86, 2.1, 0xffe2a0, 14.6, 0.12, 4.2, glow)
  }
  // 불 켜진 유리는 그늘에서도 어두워지지 않는다.
  glow.finish(scene, false, new T.MeshBasicMaterial({ vertexColors: true }))
  const name = materials.permanent({ create: () => new T.MeshBasicMaterial(), map: sign })
  for (const local of [0, Math.PI / 2]) {
    const [x, z] = around(0, local, 4.72),
      [cx, cz] = tower
    const board = new T.Mesh(new T.PlaneGeometry(9.6, 1.2), name)
    board.position.set(x, base + 5.95, z)
    board.rotation.y = Math.atan2(x - cx, z - cz)
    scene.add(board)
  }
}
