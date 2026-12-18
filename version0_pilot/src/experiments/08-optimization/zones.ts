import { lots } from './benchmark'

// L17과 같은 400m × 250m 필지를 50m 격자 8 × 5개로 나눈다. 구역 하나에 필지 25개가 들어간다.
export const cell = 50
export const columns = 8, rows = 5
export const left = -columns * cell / 2, top = -rows * cell / 2
export type Level = 'near' | 'far'
export type ZoneId = `${number},${number}`
export type Lot = { x: number; z: number; h: number }
export type Point = { x: number; z: number }

export const id = (column: number, row: number) => `${column},${row}` as ZoneId
export function coords(zone: ZoneId) {
  const [column, row] = zone.split(',').map(Number)
  return { column, row }
}
export function locate({ x, z }: Point) {
  const column = Math.min(columns - 1, Math.max(0, Math.floor((x - left) / cell)))
  const row = Math.min(rows - 1, Math.max(0, Math.floor((z - top) / cell)))
  return { column, row }
}
export function bounds(zone: ZoneId) {
  const { column, row } = coords(zone)
  return { x: left + (column + 0.5) * cell, z: top + (row + 0.5) * cell, size: cell }
}

// 현재 구역에서 체비쇼프 거리 near 이내는 상세 모델, far 이내는 단순 모델을 둔다.
// 가까운 구역부터 요청하도록 거리순으로 정렬한다.
export function plan(focus: Point, near = 1, far = 2) {
  const here = locate(focus)
  const list: { zone: ZoneId; level: Level; distance: number }[] = []
  for (let column = 0; column < columns; column++)
    for (let row = 0; row < rows; row++) {
      const distance = Math.max(Math.abs(column - here.column), Math.abs(row - here.row))
      if (distance <= far) list.push({ zone: id(column, row), level: distance <= near ? 'near' : 'far', distance })
    }
  list.sort((a, b) => a.distance - b.distance || a.zone.localeCompare(b.zone))
  return new Map(list.map(({ zone, level }) => [zone, level]))
}

let table: Map<ZoneId, Lot[]> | undefined
export function lotsOf(zone: ZoneId) {
  if (!table) {
    table = new Map()
    for (const lot of lots()) {
      const { column, row } = locate(lot)
      const key = id(column, row)
      table.set(key, [...(table.get(key) ?? []), lot])
    }
  }
  return table.get(zone) ?? []
}

export type Counters = { requests: number; loaded: number; stale: number; released: number; failed: number; revived: number }
export type Hooks<D, P> = {
  // 요청 순서와 같은 갱신에서 보낸 요청 수를 받는다. 지연 모의가 역순 완료를 만들 때 쓴다.
  fetch(zone: ZoneId, level: Level, index: number, count: number): Promise<D>
  build(zone: ZoneId, level: Level, data: D): P
  release(zone: ZoneId, level: Level, payload: P): void
}

// 응답은 데이터만 전달한다. GPU 자원과 충돌체는 응답이 여전히 유효할 때만 만든다.
export class ZoneManager<D, P> {
  private desired = new Map<ZoneId, Level>()
  private attached = new Map<ZoneId, { level: Level; payload: P }>()
  private pending = new Map<ZoneId, { level: Level; token: number }>()
  private seq = 0
  private closed = false
  readonly counters: Counters = { requests: 0, loaded: 0, stale: 0, released: 0, failed: 0, revived: 0 }
  constructor(private hooks: Hooks<D, P>, private onChange: () => void = () => {}) {}

  get loading() {
    return this.pending.size
  }
  levels() {
    const result = { near: 0, far: 0 }
    for (const { level } of this.attached.values()) result[level]++
    return result
  }
  active() {
    return new Map([...this.attached].map(([zone, { level }]) => [zone, level]))
  }
  // 표시 중인 구역이 목표와 정확히 같고 대기 요청이 없으면 안정 상태다.
  settled() {
    if (this.pending.size || this.attached.size !== this.desired.size) return false
    for (const [zone, level] of this.desired) if (this.attached.get(zone)?.level !== level) return false
    return true
  }

  update(target: Map<ZoneId, Level>) {
    if (this.closed) return
    this.desired = new Map(target)
    for (const [zone, { level, payload }] of this.attached)
      if (!target.has(zone)) this.drop(zone, level, payload)
    for (const [zone, request] of this.pending) {
      const want = target.get(zone)
      // 떠난 구역과 단계가 바뀐 구역의 요청은 무효화한다. 응답이 와도 버린다.
      if (want !== request.level || this.attached.get(zone)?.level === want) this.pending.delete(zone)
    }
    const requests: [ZoneId, Level][] = []
    for (const [zone, level] of target)
      if (this.attached.get(zone)?.level !== level && !this.pending.has(zone)) requests.push([zone, level])
    requests.forEach(([zone, level], index) => {
      const token = ++this.seq
      this.pending.set(zone, { level, token })
      this.counters.requests++
      this.hooks.fetch(zone, level, index, requests.length).then(
        data => this.settle(zone, level, token, data),
        () => this.fail(zone, token),
      )
    })
    this.onChange()
  }

  private settle(zone: ZoneId, level: Level, token: number, data: D) {
    if (this.closed || this.pending.get(zone)?.token !== token) {
      this.counters.stale++
      this.onChange()
      return
    }
    this.pending.delete(zone)
    // 무효화 규칙이 지켜지면 0이어야 한다. 위반하면 만들지 않고 기록한다.
    if (this.desired.get(zone) !== level) {
      this.counters.revived++
      this.onChange()
      return
    }
    const previous = this.attached.get(zone)
    this.attached.set(zone, { level, payload: this.hooks.build(zone, level, data) })
    this.counters.loaded++
    // 단계를 바꿀 때는 새 모델이 준비된 뒤 이전 모델을 해제해 빈 구역이 보이지 않게 한다.
    if (previous) {
      this.hooks.release(zone, previous.level, previous.payload)
      this.counters.released++
    }
    this.onChange()
  }

  private fail(zone: ZoneId, token: number) {
    if (this.pending.get(zone)?.token === token) this.pending.delete(zone)
    this.counters.failed++
    this.onChange()
  }

  private drop(zone: ZoneId, level: Level, payload: P) {
    this.attached.delete(zone)
    this.hooks.release(zone, level, payload)
    this.counters.released++
  }

  dispose() {
    for (const [zone, { level, payload }] of this.attached) this.drop(zone, level, payload)
    this.pending.clear()
    this.desired.clear()
    this.closed = true
  }
}

// 여러 구역이 함께 쓰는 지오메트리·재질·텍스처는 마지막 참조가 사라질 때만 해제한다.
export class Pool {
  private items = new Map<string, { value: { dispose(): void }; refs: number }>()
  disposed = 0
  acquire<T extends { dispose(): void }>(key: string, create: () => T): T {
    const item = this.items.get(key)
    if (item) {
      item.refs++
      return item.value as T
    }
    const value = create()
    this.items.set(key, { value, refs: 1 })
    return value
  }
  release(key: string) {
    const item = this.items.get(key)
    if (!item) throw new Error('Unknown shared resource ' + key)
    if (--item.refs > 0) return
    this.items.delete(key)
    item.value.dispose()
    this.disposed++
  }
  refs(key: string) {
    return this.items.get(key)?.refs ?? 0
  }
  get size() {
    return this.items.size
  }
}

// 즉시: 다음 작업 순서에 응답한다. 지연: 요청 순서대로 400ms 뒤. 역순: 같은 갱신의 마지막 요청이 먼저 도착한다.
export type Latency = 'instant' | 'delayed' | 'reverse'
export function delay(mode: Latency, index: number, count: number) {
  if (mode === 'instant') return 0
  if (mode === 'delayed') return 400
  return 200 + Math.round(1000 * (count > 1 ? (count - 1 - index) / (count - 1) : 0))
}

// 경계를 사이에 둔 두 구역 중심을 왕복한다. 한 구간마다 경계를 한 번 넘는다.
export const trip = { from: { x: -25, z: 0 }, to: { x: 25, z: 0 }, legs: 10 }
export function position(elapsed: number, legSeconds: number) {
  const leg = Math.min(trip.legs, Math.floor(elapsed / legSeconds))
  if (leg >= trip.legs) return { point: { ...trip.from }, leg: trip.legs, done: true }
  const t = elapsed / legSeconds - leg
  const [a, b] = leg % 2 ? [trip.to, trip.from] : [trip.from, trip.to]
  return { point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, leg, done: false }
}
