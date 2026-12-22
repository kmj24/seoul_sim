import * as T from 'three'
import { cell, citySize, lots, type City, type Building } from './city'

// 같은 상자 모양을 여러 크기와 색으로 찍는다. 각 부품의 인덱스로 원본 건물 ID를 찾는다.
export function makeModel(city: City, withBase = true) {
  const matrices: T.Matrix4[] = [],
    colors: T.Color[] = [],
    ids: (string | null)[] = []
  function box(
    id: string | null,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    matrices.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
    colors.push(new T.Color(color))
    ids.push(id)
  }
  if (withBase) {
    box(null, 0, -5.4, 0, citySize, 4, citySize, 0xaabed4)
    box(null, 0, -2, 0, citySize, 3, citySize, 0x95aabc)
    const occupied = new Set(
      city.buildings.map(({ position: p }) => Math.round(p.x / cell) + 5 * Math.round(p.z / cell)),
    )
    for (const p of lots) {
      const built = occupied.has(p.x / cell + (5 * p.z) / cell)
      box(null, p.x, -0.25, p.z, 51, 0.5, 51, 0xf4f6f6)
      box(null, p.x, -0.05, p.z, 47, 0.16, 47, built ? 0xe5e9ec : 0xb6dbcd)
      if (!built) box(null, p.x, 0.05, p.z, 39, 0.12, 39, 0xa3d2bb)
    }
  }
  function building(b: Building) {
    const { width: w, depth: d, height: h, id, use } = b
    // 바닥 중심을 기준으로 부품을 쌓는다. 높이 배율은 층수 대신 층고에 적용한다.
    function part(
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      color: number,
    ) {
      box(
        id,
        b.position.x + x,
        b.position.y + y + height / 2,
        b.position.z + z,
        width,
        height,
        depth,
        color,
      )
    }
    const tower = use === 'tower'
    const glass =
      use === 'office'
        ? 0x457ca4
        : use === 'retail'
          ? 0xba6f46
          : use === 'residential'
            ? 0x518982
            : 0x1455a7
    const trim =
      use === 'office'
        ? 0xa9cce4
        : use === 'retail'
          ? 0xffbe85
          : use === 'residential'
            ? 0xd3eee7
            : 0x74bcff
    const white = 0xf7fbff
    const levels = Math.round(h / (4 * city.settings.heightScale))
    const unit = h / levels
    // 높이 올라갈수록 좁아지는 타워도 원래 건물 폭과 층수에서 각 단의 크기를 구한다.
    const sections = tower
      ? [
          [0, 3, 1],
          [3, 18, 0.8],
          [18, 26, 0.66],
          [26, 30, 0.52],
        ]
      : [[0, levels - 0.4, 1]]
    for (const [start, end, scale] of sections) {
      const a = w * scale,
        c = d * scale,
        y = start * unit,
        len = (end - start) * unit
      part(0, y, 0, a - 0.9, len - 0.3, c - 0.9, glass)
      for (let floor = start; floor < end - 0.25; floor++) {
        const color = floor === 0 || floor % 4 === 3 ? white : trim
        part(0, floor * unit, 0, a, unit * (use === 'retail' ? 0.36 : 0.22), c, color)
      }
      const divisions = use === 'residential' ? 5 : use === 'retail' ? 3 : tower ? 6 : 4
      for (let i = 1; i < divisions; i++) {
        const t = i / divisions - 0.5
        const width = use === 'residential' ? 1.35 : tower ? 0.72 : 0.54
        part(a * t, y, 0, width, len - 0.4, c - 0.4, trim)
        part(0, y, c * t, a - 0.4, len - 0.4, width, trim)
      }
      // 모서리 기둥은 네 귀퉁이에만 둬 창을 덮지 않게 한다.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          part((sx * (a - 1.4)) / 2, y, (sz * (c - 1.4)) / 2, 1.25, len - 0.4, 1.25, white)
        }
      part(0, y + len - unit * 0.23, 0, a, unit * 0.23, c, white)
    }
    if (tower) {
      part(0, 30 * unit, 0, w * 0.33, unit * 1.65, d * 0.33, 0x2e75cb)
      part(0, 31.65 * unit, 0, w * 0.35, 0.35 * unit, d * 0.35, 0x96daff)
    } else {
      part(-0.13 * w, h - 0.4 * unit, -0.13 * d, w * 0.32, 0.4 * unit, d * 0.35, 0xaebfd0)
      part(0.19 * w, h - 0.4 * unit, -0.15 * d, w * 0.17, 0.32 * unit, d * 0.18, trim)
    }
  }
  city.buildings.forEach(building)
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.85 }),
    matrices.length,
  )
  matrices.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, colors[i])
  })
  mesh.castShadow = mesh.receiveShadow = true
  return {
    mesh,
    ids,
    dispose() {
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}
