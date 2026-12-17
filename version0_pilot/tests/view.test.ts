import { beforeAll, expect, it } from 'vitest'
import { Vector3, Raycaster } from 'three'
import { defaultSettings } from '../src/experiments/04-city/city'
import { arrowsFor, land, routes } from '../src/experiments/04-city/district'
import { Walk } from '../src/experiments/04-city/routes'
import {
  initialOptions,
  applyPose,
  inspectFrame,
  preset,
  readShot,
  samePose,
} from '../src/experiments/04-city/framing'
import { streets } from '../src/experiments/04-city/streets'
import { initPhysics, dt } from '../src/experiments/03-physics/physics'
beforeAll(initPhysics)
it.each([1, 2])('높이 %i배의 전경은 저장 후 같은 구도로 돌아온다', (heightScale) => {
  const city = { ...defaultSettings, heightScale }
  const pose = preset(0, city)
  const saved = readShot(JSON.stringify({ version: 1, city, pose, options: initialOptions }))!
  const before = land(city),
    after = land(saved.city)
  expect(before.props).toEqual(after.props)
  expect(before.city).toEqual(after.city)
  const a = streets(before),
    b = streets(after)
  try {
    applyPose(a.camera, pose)
    applyPose(b.camera, preset(2, city))
    applyPose(b.camera, saved.pose)
    expect(inspectFrame(a, before).both).toBe(true)
    expect(inspectFrame(b, after).both).toBe(true)
    expect(b.camera.matrixWorld.elements).toEqual(a.camera.matrixWorld.elements)
    expect(b.camera.projectionMatrix.elements).toEqual(a.camera.projectionMatrix.elements)
    expect(samePose(saved.pose, pose)).toBe(true)
    expect(samePose(saved.pose, preset(1, city))).toBe(false)
  } finally {
    a.dispose()
    b.dispose()
  }
})
it('보이는 나무는 검사에서 제외하고 빌딩과 화면 밖을 구분한다', () => {
  const d = land(defaultSettings),
    v = streets(d)
  try {
    applyPose(v.camera, preset(0, defaultSettings))
    const result = inspectFrame(v, d)
    v.trees.visible = false
    expect(inspectFrame(v, d)).toEqual(result)
    applyPose(v.camera, { ...preset(0, defaultSettings), fov: 32 })
    expect(inspectFrame(v, d).water).toBe('화면 밖')
    const to = new Vector3(0, 128 * 0.92, 0)
    const at = new Vector3(0, 5, 90)
    applyPose(v.camera, { position: at.toArray(), target: to.toArray(), fov: 70 })
    expect(inspectFrame(v, d).top).toContain('가림')
  } finally {
    v.dispose()
  }
})
it('손상된 시점은 복원하지 않는다', () => {
  const valid = {
    version: 1,
    city: defaultSettings,
    pose: preset(0, defaultSettings),
    options: initialOptions,
  }
  expect(readShot('{')).toBeNull()
  expect(readShot(null)).toBeNull()
  for (const bad of [
    { version: 9 },
    { city: { ...defaultSettings, count: 25 } },
    { pose: { ...valid.pose, fov: null } },
    { pose: { ...valid.pose, target: [0, 3] } },
    { options: { ...initialOptions, trail: 4 } },
  ]) {
    expect(readShot(JSON.stringify({ ...valid, ...bad }))).toBeNull()
  }
})
it.each([0, 1])('경로 %i의 방향을 바꾸면 모든 화살표가 제자리에서 반전된다', (index) => {
  const a = arrowsFor(index, false),
    b = arrowsFor(index, true)
  expect(a.length).toBeGreaterThan(5)
  a.forEach(({ x, z, dx, dz }, i) => {
    expect(b[i].x).toBe(x)
    expect(b[i].z).toBe(z)
    expect(dx * b[i].dx + dz * b[i].dz).toBe(-1)
  })
  expect(a[0].dz).toBe(index === 0 ? -1 : 1)
})
it('100개 시드에서 소품이 두 경로와 건물 내부를 침범하지 않는다', () => {
  for (let seed = 0; seed < 100; seed++) {
    const d = land({ ...defaultSettings, count: 20, seed })
    for (const p of d.props) {
      if (
        d.buildings.some(
          (b) =>
            Math.abs(p.x - b.position.x) < b.width / 2 && Math.abs(p.z - b.position.z) < b.depth / 2,
        )
      )
        throw Error('건물 겹침')
      for (const { path } of routes)
        for (let i = 1; i < path.length; i++) {
          const [x, z] = path[i - 1],
            [a, b] = path[i]
          const gap = Math.hypot(
            Math.max(0, Math.min(x, a) - p.x, p.x - Math.max(x, a)),
            Math.max(0, Math.min(z, b) - p.z, p.z - Math.max(z, b)),
          )
          if (gap < 1.5) throw Error(JSON.stringify({ seed, p, gap }))
        }
    }
  }
})
it('줄기에 몸은 멈추지만 두 가지 카메라 검사는 통과한다. 가로등은 둘 다 막는다', () => {
  const d = land(defaultSettings),
    w = new Walk(d)
  try {
    const tree = d.props.find((p) => p.kind === 'tree' && p.x === -32 && p.z === 65)!
    const lamp = d.props.find((p) => p.kind === 'lamp' && p.x === -28 && p.z === 60)!
    const west = new Vector3(-1, 0, 0)
    for (const ball of [false, true]) {
      expect(w.sight({ x: tree.x + 2, y: 1, z: tree.z }, west, 4, ball)).toBeNull()
      expect(w.sight({ x: lamp.x + 2, y: 1, z: lamp.z }, west, 4, ball)).toBeTruthy()
    }
    for (let i = 0; i < 45; i++) w.advance(dt, new Vector3(0, 0, 1))
    for (let i = 0; i < 160; i++) w.advance(dt, west)
    expect(w.foot.x).toBeGreaterThan(tree.x)
    expect(w.foot.x).toBeLessThan(tree.x + 0.65)
    expect(w.contacts).toBe(0)
  } finally {
    w.dispose()
  }
})

it('수면을 향한 실제 광선이 나뭇잎과 만나도 수면이 보인다고 판정한다', () => {
  const d = land(defaultSettings),
    v = streets(d)
  try {
    const from = new Vector3(-20, 4, 78),
      to = new Vector3(-20, -0.355, 108)
    applyPose(v.camera, { position: from.toArray(), target: to.toArray(), fov: 62 })
    const ray = new Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to))
    expect(ray.intersectObject(v.trees, true).length).toBeGreaterThan(0)
    expect(inspectFrame(v, d).water).toBe('보임')
  } finally {
    v.dispose()
  }
})
it('가로등이 수면 기준점을 가리면 표시 여부에 따라 판정도 달라진다', () => {
  const d = land(defaultSettings),
    v = streets(d)
  try {
    const lamp = d.props.find((p) => p.x === -17 && p.z === 91)!
    const to = new Vector3(-20, -0.355, 108)
    const from = new Vector3(lamp.x, 2, lamp.z).lerp(to, -0.1)
    applyPose(v.camera, { position: from.toArray(), target: to.toArray(), fov: 62 })
    expect(inspectFrame(v, d).water).toBe('가로등 가림')
    v.lamps.visible = false
    expect(inspectFrame(v, d).water).toBe('보임')
  } finally {
    v.dispose()
  }
})
