import { describe, expect, it } from 'vitest'
import { bounds, delay, locate, lotsOf, plan, Pool, position, trip, ZoneManager, columns, rows, id,
  type Level, type ZoneId } from '../src/experiments/08-optimization/zones'

describe('L18 격자', () => {
  it('1,000개 필지를 8 × 5 구역에 25개씩 나눈다', () => {
    let total = 0
    for (let c = 0; c < columns; c++)
      for (let r = 0; r < rows; r++) {
        const zone = id(c, r)
        const { x, z, size } = bounds(zone)
        const lots = lotsOf(zone)
        expect(lots).toHaveLength(25)
        for (const lot of lots) {
          expect(Math.abs(lot.x - x)).toBeLessThan(size / 2)
          expect(Math.abs(lot.z - z)).toBeLessThan(size / 2)
        }
        total += lots.length
      }
    expect(total).toBe(1000)
  })

  it('가운데 구역에서 인접 9개는 상세, 바깥 고리 16개는 단순 모델로 가까운 순서대로 요청한다', () => {
    const target = plan({ x: -25, z: 0 })
    const levels = [...target.values()]
    expect(levels.filter(l => l === 'near')).toHaveLength(9)
    expect(levels.filter(l => l === 'far')).toHaveLength(16)
    expect([...target.keys()][0]).toBe('3,2')
    expect(levels.indexOf('far')).toBe(9)
    expect(locate({ x: 25, z: 0 })).toEqual({ column: 4, row: 2 })
    // 경계 밖 좌표는 가장자리 구역으로 고정한다.
    expect(locate({ x: -999, z: 999 })).toEqual({ column: 0, row: 4 })
    expect(plan({ x: -190, z: -120 }).size).toBe(9)
  })

  it('경계를 넘으면 한 열이 단계를 바꾸고 양 끝 열이 들어오고 나간다', () => {
    const a = plan(trip.from), b = plan(trip.to)
    const gone = [...a.keys()].filter(z => !b.has(z))
    const added = [...b.keys()].filter(z => !a.has(z))
    expect(gone.every(z => z.startsWith('1,'))).toBe(true)
    expect(added.every(z => z.startsWith('6,'))).toBe(true)
    expect([gone.length, added.length]).toEqual([5, 5])
  })
})

describe('L18 경계 왕복 경로', () => {
  it('10구간 동안 경계를 10번 넘고 출발점에서 끝난다', () => {
    let crossings = 0, side = Math.sign(trip.from.x)
    for (let t = 0; t <= 5.01; t += 0.01) {
      const { point } = position(t, 0.5)
      if (Math.sign(point.x) && Math.sign(point.x) !== side) {
        crossings++
        side = Math.sign(point.x)
      }
    }
    expect(crossings).toBe(10)
    expect(position(5, 0.5)).toEqual({ point: trip.from, leg: 10, done: true })
    expect(position(0.75, 0.5).point.x).toBe(0)
  })

  it('역순 지연은 같은 갱신의 마지막 요청을 가장 먼저 완료한다', () => {
    const times = Array.from({ length: 5 }, (_, i) => delay('reverse', i, 5))
    expect(times).toEqual([1200, 950, 700, 450, 200])
    expect(delay('reverse', 0, 1)).toBe(200)
    expect(delay('delayed', 3, 5)).toBe(400)
    expect(delay('instant', 3, 5)).toBe(0)
  })
})

// 응답 시점을 직접 정하는 모의 로더
function harness() {
  const calls: { zone: ZoneId; level: Level; resolve: () => void; reject: () => void }[] = []
  const live = new Map<ZoneId, Level>()
  const built: string[] = []
  const zones = new ZoneManager<string, string>({
    fetch: (zone, level) => new Promise<string>((resolve, reject) => {
      calls.push({ zone, level, resolve: () => resolve(zone + ':' + level), reject: () => reject(new Error('x')) })
    }),
    build(zone, level, data) {
      expect(live.has(zone) && live.get(zone) === level).toBe(false)
      live.set(zone, level)
      built.push(data)
      return data
    },
    release(zone, level, payload) {
      expect(payload).toBe(zone + ':' + level)
      if (live.get(zone) === level) live.delete(zone)
    },
  })
  const find = (zone: string, level: Level, nth = 0) => calls.filter(c => c.zone === zone && c.level === level)[nth]
  return { calls, live, built, zones, find }
}
const flush = () => new Promise(resolve => setTimeout(resolve))

describe('L18 구역 생명주기', () => {
  it('응답이 모두 오면 목표 구역과 표시 구역이 같아진다', async () => {
    const { calls, zones } = harness()
    zones.update(plan(trip.from))
    expect(zones.loading).toBe(25)
    expect(zones.settled()).toBe(false)
    calls.forEach(c => c.resolve())
    await flush()
    expect(zones.levels()).toEqual({ near: 9, far: 16 })
    expect(zones.settled()).toBe(true)
    expect(zones.counters).toMatchObject({ requests: 25, loaded: 25, stale: 0, revived: 0 })
  })

  it('떠난 구역의 늦은 응답은 버리고 되살리지 않는다', async () => {
    const { find, zones, live } = harness()
    zones.update(plan(trip.from))
    zones.update(plan(trip.to))
    find('1,2', 'far').resolve()
    await flush()
    expect(live.has('1,2')).toBe(false)
    expect(zones.counters.stale).toBe(1)
    expect(zones.counters.revived).toBe(0)
  })

  it('나갔다 돌아온 구역은 이전 요청이 늦게 와도 새 요청 결과만 붙인다', async () => {
    const { find, zones, built } = harness()
    zones.update(plan(trip.from))
    zones.update(plan(trip.to))
    zones.update(plan(trip.from))
    // 역순 완료: 새 요청이 먼저, 첫 요청이 나중에 도착한다.
    find('1,2', 'far', 1).resolve()
    await flush()
    find('1,2', 'far', 0).resolve()
    await flush()
    expect(built.filter(b => b === '1,2:far')).toHaveLength(1)
    expect(zones.counters.stale).toBe(1)
  })

  it('단계를 바꿀 때 새 모델이 준비될 때까지 이전 모델을 유지한다', async () => {
    const { calls, find, zones, live } = harness()
    zones.update(plan(trip.from))
    calls.forEach(c => c.resolve())
    await flush()
    zones.update(plan(trip.to))
    expect(live.get('5,2')).toBe('far')
    find('5,2', 'near').resolve()
    await flush()
    expect(live.get('5,2')).toBe('near')
    // 반대로 near → far가 된 2열도 단순 모델이 올 때까지 상세 모델을 유지한다.
    expect(live.get('2,2')).toBe('near')
  })

  it('단계가 되돌아오면 대기 요청을 취소하고 표시 중인 모델을 그대로 쓴다', async () => {
    const { calls, find, zones, live } = harness()
    zones.update(plan(trip.from))
    calls.forEach(c => c.resolve())
    await flush()
    zones.update(plan(trip.to))
    zones.update(plan(trip.from))
    // 이미 해제한 1열 다섯 구역만 다시 요청한다. 단계만 바뀌었던 2~5열은 대기 요청이 없다.
    expect(zones.loading).toBe(5)
    calls.filter(c => c.zone.startsWith('1,')).slice(-5).forEach(c => c.resolve())
    await flush()
    expect(zones.settled()).toBe(true)
    find('5,2', 'near').resolve()
    await flush()
    expect(live.get('5,2')).toBe('far')
    expect(zones.counters.stale).toBe(1)
  })

  it('실패한 요청은 다음 갱신에서 다시 요청한다', async () => {
    const { calls, zones } = harness()
    const target = plan(trip.from)
    zones.update(target)
    calls[0].reject()
    calls.slice(1).forEach(c => c.resolve())
    await flush()
    expect(zones.counters.failed).toBe(1)
    expect(zones.settled()).toBe(false)
    zones.update(target)
    expect(calls).toHaveLength(26)
    calls[25].resolve()
    await flush()
    expect(zones.settled()).toBe(true)
  })

  it('해제 뒤 도착한 응답은 자원을 만들지 않는다', async () => {
    const { calls, zones, built, live } = harness()
    zones.update(plan(trip.from))
    calls[0].resolve()
    await flush()
    zones.dispose()
    expect(live.size).toBe(0)
    calls.slice(1).forEach(c => c.resolve())
    await flush()
    expect(built).toHaveLength(1)
    zones.update(plan(trip.to))
    expect(calls).toHaveLength(25)
  })
})

describe('L18 공유 자원', () => {
  it('마지막 참조가 사라질 때만 한 번 해제한다', () => {
    const pool = new Pool()
    let disposed = 0
    const make = () => ({ dispose: () => disposed++ })
    const a = pool.acquire('box', make)
    expect(pool.acquire('box', make)).toBe(a)
    expect(pool.refs('box')).toBe(2)
    pool.release('box')
    expect(disposed).toBe(0)
    pool.release('box')
    expect([disposed, pool.size, pool.disposed]).toEqual([1, 0, 1])
    expect(() => pool.release('box')).toThrow()
    expect(pool.acquire('box', make)).not.toBe(a)
  })
})
