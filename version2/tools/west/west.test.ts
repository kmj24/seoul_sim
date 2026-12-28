import { beforeAll, expect, it } from 'vitest'
import { dt, initPhysics } from '../../src/systems/physics/physics'
import { speeds } from '../../src/systems/Walker'
import { Area, loadTile } from '../../src/world/area'
import { fixedSolids, ParkWalker, spawn } from '../../src/world/site'
import { columns, left } from '../../src/world/zones'

beforeAll(initPhysics)
const pause = () => new Promise((resolve) => setTimeout(resolve, 0))

// 기존 다리에서 옛 서쪽 끝(X −150m)을 지나 서호 입구까지. 산책로 중심선을 따른다.
const banks: Record<string, [number, number][]> = {
  남쪽: [[-107.5, -65], [-109.5, -98], [-125, -102], [-195, -97], [-196.5, -60], [-212, -9]],
  북쪽: [[-114.5, -144], [-122, -130.3], [-194, -124], [-198, -179], [-207, -198], [-222, -210]],
}

it('시험용 지도로 바꿔 서쪽으로 세 칸 넓어졌다', () => {
  expect([left, columns]).toEqual([-300, 14])
})

// 지연은 게임 안의 시간으로 흘린다. 컴퓨터 속도와 관계없이 같은 결과가 나온다.
it.each([
  ['남쪽', '걷기', 0.1], ['남쪽', '달리기', 0.1], ['남쪽', '달리기', 2],
  ['북쪽', '걷기', 0.1], ['북쪽', '달리기', 0.1], ['북쪽', '달리기', 2],
] as [string, string, number][])('%s 산책로를 %s로 다섯 번 왕복한다 (응답 지연 %d초)', async (bank, pace, delay) => {
  const scale = pace === '달리기' ? 1 : speeds.walk / speeds.run
  const line = banks[bank]
  const world = new ParkWalker(fixedSolids('flat'), spawn)
  const base = world.size
  const visible = new Set<string>()
  let clock = 0
  let waiting: { due: number; go: () => void }[] = []
  const area = new Area(
    world,
    (zone) => {
      visible.add(zone)
      return () => void visible.delete(zone)
    },
    (zone) => new Promise((resolve, reject) => {
      waiting.push({ due: clock + delay, go: () => void loadTile(zone).then(resolve, reject) })
    }),
  )
  const deliver = async () => {
    const ready = waiting.filter((w) => w.due <= clock)
    if (!ready.length) return
    waiting = waiting.filter((w) => w.due > clock)
    for (const { go } of ready) go()
    await pause()
  }
  const quiet = async () => {
    for (let i = 0; i < 100 && !area.settled(); i++) {
      clock += delay
      await deliver()
      await pause()
    }
    expect(area.settled()).toBe(true)
  }
  try {
    const [x, z] = line[0]
    const loading = area.load({ x, z }, new AbortController().signal)
    await quiet()
    await loading
    world.start({ x, z })
    const ends: unknown[][] = [[], []]
    let held = 0,
      metres = 0,
      furthest = 0
    for (let trip = 0; trip < 10; trip++) {
      const route = trip % 2 ? [...line].reverse() : line
      for (const [tx, tz] of route.slice(1)) {
        for (let steps = 0; ; steps++) {
          const dx = tx - world.foot.x,
            dz = tz - world.foot.z,
            d = Math.hypot(dx, dz)
          if (d < 0.3) break
          if (steps > 6000) throw Error(`${trip}번째 편도: ${tx},${tz}로 가다 ${world.foot.x.toFixed(1)},${world.foot.z.toFixed(1)}에서 멈췄다`)
          const { x, z } = world.foot
          world.advance(dt, { x: (dx / d) * scale, y: 0, z: (dz / d) * scale })
          metres += Math.hypot(world.foot.x - x, world.foot.z - z)
          clock += dt
          area.follow(world.foot, dt)
          await deliver()
          if (area.held(world.foot)) held++
          furthest = Math.min(furthest, world.foot.x)
        }
      }
      await quiet()
      ends[trip % 2].push([world.size, world.live.length, visible.size, area.levels(), area.gated])
    }
    console.log(bank, pace, delay, JSON.stringify({ metres: Math.round(metres), furthest: +furthest.toFixed(1), held, recoveries: world.recoveries, ...area.counters, ends: [ends[0].at(-1), ends[1].at(-1)] }))
    // 첫 왕복은 출발 상태가 달라 두 번째부터 비교한다.
    for (const list of ends) for (const state of list.slice(1)) expect(state).toEqual(list[1])
    expect([held, world.recoveries, area.counters.failed, area.counters.revived]).toEqual([0, 0, 0, 0])
    expect(furthest).toBeLessThan(-190)
  } finally {
    area.dispose()
    expect(world.size).toBe(base)
    expect(visible.size).toBe(0)
    world.dispose()
  }
}, 60000)
