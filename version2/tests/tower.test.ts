import { beforeAll, expect, it } from 'vitest'
import { lap } from '../src/game/course'
import { place } from '../src/game/place'
import { dt, initPhysics } from '../src/systems/physics/physics'
import { Area } from '../src/world/area'
import context from '../src/world/east/context.json'
import routes from '../src/world/east/routes.json'
import { gapTo, inside, type Pair } from '../src/world/shape'
import { fixedSolids, ParkWalker, spawn } from '../src/world/site'
import { approach, around, gate, radius, tower, towerHeight, towerRing } from '../src/world/tower'
import { towerShell } from '../src/world/towerView'
import { locate } from '../src/world/zones'

beforeAll(initPhysics)
const at = ([x, z]: number[]) => ({ x, z })

it('타워는 지도의 중심에 서고 주변 길과 건물을 침범하지 않는다', () => {
  expect(tower).toEqual(context.tower)
  expect(inside(at(tower), towerRing)).toBe(true)
  for (const p of towerRing) {
    for (const { ring } of context.buildings) {
      expect(inside(at(p), ring as Pair[])).toBe(false)
      expect(gapTo(at(p), ring as Pair[], true)).toBeGreaterThan(3)
    }
    // 외곽선과 포장 사이로 사람이 지나갈 수 있다.
    for (const { line, width } of context.roads)
      expect(gapTo(at(p), line as Pair[]) - width / 2).toBeGreaterThan(2)
  }
})

it('위로 갈수록 좁아지고 꼭대기는 실제 높이와 같다', () => {
  for (let i = 0; i < 24; i++)
    for (let h = 5; h <= towerHeight; h += 5)
      expect(radius(h, (i * Math.PI) / 12)).toBeLessThan(radius(h - 5, (i * Math.PI) / 12))
  const shell = towerShell()
  shell.computeBoundingBox()
  expect(shell.boundingBox!.max.y).toBeCloseTo(555)
  // 외벽의 바깥 면이 밖을 향해야 빛을 바르게 받는다.
  const p = shell.getAttribute('position'),
    n = shell.getAttribute('normal')
  for (let i = 0; i < p.count; i += 7) {
    const out = (p.getX(i) - tower[0]) * n.getX(i) + (p.getZ(i) - tower[1]) * n.getZ(i)
    if (n.getX(i) || n.getZ(i)) expect(out).toBeGreaterThan(0)
  }
  shell.dispose()
})

it('호숫길에서 동문 앞까지 걸어갔다가 호숫길로 돌아온다', async () => {
  const world = new ParkWalker(fixedSolids('flat'), spawn)
  const area = new Area(world)
  const settle = async () => {
    for (let i = 0; i < 4000 && !area.settled(); i++) await new Promise((r) => setTimeout(r, 0))
    expect(area.settled()).toBe(true)
  }
  try {
    const line = routes.tower.line
    // 산책로의 마지막 구간에서 동문으로 이어지는 포장으로 갈아탄다.
    const there = [...line, approach[0], around(0, 0, 1.2)]
    await area.load(at(line[0]), new AbortController().signal)
    world.start(at(line[0]))
    let zone = ''
    const go = async (stops: number[][]) => {
      for (const [x, z] of stops) {
        const limit = world.steps + (Math.hypot(x - world.foot.x, z - world.foot.z) / 4 / dt) * 1.3 + 40
        for (;;) {
          const dx = x - world.foot.x,
            dz = z - world.foot.z,
            d = Math.hypot(dx, dz)
          if (d < 0.15) break
          if (world.steps > limit) throw Error(`막힘: ${world.foot.x}, ${world.foot.z} → ${x}, ${z}`)
          world.advance(dt, { x: dx / d, y: 0, z: dz / d })
          area.follow(world.foot, dt)
          const here = locate(world.foot)
          if (zone !== `${here.column},${here.row}`) {
            zone = `${here.column},${here.row}`
            await settle()
          }
        }
      }
    }
    await go(there)
    expect(place(world.foot)).toBe('롯데월드타워 앞')
    expect(Math.hypot(world.foot.x - gate[0], world.foot.z - gate[1])).toBeLessThan(1)
    await go([...there].reverse())
    expect(gapTo(world.foot, lap)).toBeLessThan(1)
    expect(world.recoveries).toBe(0)
  } finally {
    area.dispose()
    world.dispose()
  }
}, 30000)
