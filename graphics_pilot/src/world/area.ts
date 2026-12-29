import type { Group } from '../systems/Walker'
import { edgeGap, gateSolid, spawn, zoneSolids, type ParkWalker, type Tile } from './site'
import { plan, locate, id, ZoneManager, type Level, type Point, type ZoneId } from './zones'

const loaders = import.meta.glob<Tile>('./east/tile-*.json', { import: 'default' })
export async function loadTile(zone: ZoneId) {
  const tile = await loaders['./east/tile-' + zone.replace(',', '-') + '.json']()
  if (tile.id !== zone) throw Error('구역 ID 불일치')
  return tile
}
// 소품 화면을 만들고 반환 함수를 돌려준다. 화면이 없는 검사에서는 생략한다.
export type Dress = (zone: ZoneId) => () => void
type Loaded = { group: Group; undress?: () => void }

export const retryAfter = 2

// 주변 5×5칸의 충돌과 3×3칸의 소품을 유지한다. 준비되지 않은 칸은 통째로 막는다.
export class Area {
  private gates = new Map<ZoneId, Group>()
  private target = new Map<ZoneId, Level>()
  private center = ''
  private idle = 0
  private waiters = new Set<() => void>()
  private manager: ZoneManager<Tile, Loaded>
  constructor(
    private world: ParkWalker,
    dress?: Dress,
    fetch: (zone: ZoneId) => Promise<Tile> = loadTile,
  ) {
    this.manager = new ZoneManager<Tile, Loaded>(
      {
        fetch,
        build(zone, level, tile) {
          // 화면을 먼저 만들어야 실패해도 충돌체가 남지 않는다.
          const undress = level === 'near' ? dress?.(zone) : undefined
          try {
            return { undress, group: world.attach(zoneSolids(zone, tile, world.mode)) }
          } catch (error) {
            undress?.()
            throw error
          }
        },
        release(_zone, _level, { group, undress }) {
          world.detach(group)
          undress?.()
        },
      },
      () => this.changed(),
    )
  }
  get counters() {
    return this.manager.counters
  }
  get gated() {
    return this.gates.size
  }
  levels() {
    return this.manager.levels()
  }
  settled() {
    return this.manager.settled()
  }

  private changed() {
    const active = this.manager.active()
    for (const [zone, gate] of this.gates)
      if (active.has(zone) || !this.target.has(zone)) {
        this.world.detach(gate)
        this.gates.delete(zone)
      }
    for (const zone of this.target.keys())
      if (!active.has(zone) && !this.gates.has(zone)) this.gates.set(zone, this.world.attach([gateSolid(zone)]))
    for (const check of this.waiters) check()
  }
  private request(p: Point) {
    const { column, row } = locate(p)
    this.center = id(column, row)
    this.idle = 0
    this.target = plan(p)
    // 출발점으로 돌아가기는 즉시 이동한다. 그 주변의 충돌은 멀어져도 유지한다.
    for (const [zone, level] of plan(spawn))
      if (level === 'near' && !this.target.has(zone)) this.target.set(zone, 'far')
    this.manager.update(this.target)
  }

  // 위치 주변 3×3칸과 출발점 주변이 준비될 때까지 기다린다. 하나라도 실패하면 거부한다.
  load(p: Point, signal: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      const needed = [...new Set([...plan(p, 1, 1).keys(), ...plan(spawn, 1, 1).keys()])]
      const finish = (error?: unknown) => {
        this.waiters.delete(check)
        signal.removeEventListener('abort', abort)
        if (error) reject(error)
        else resolve()
      }
      const abort = () => finish(new DOMException('장면 종료', 'AbortError'))
      const check = () => {
        const active = this.manager.active()
        const missing = needed.filter((zone) => !active.has(zone))
        if (!missing.length) finish()
        else if (missing.some((zone) => !this.manager.waiting(zone)))
          finish(Error('호수 구역을 읽을 수 없습니다.'))
      }
      if (signal.aborted) return abort()
      signal.addEventListener('abort', abort, { once: true })
      this.request(p)
      this.waiters.add(check)
      check()
    })
  }

  // 매 프레임 부른다. 칸이 바뀌면 다시 계획하고, 실패한 칸은 2초마다 다시 요청한다.
  follow(p: Point, seconds: number) {
    const { column, row } = locate(p)
    if (id(column, row) !== this.center) return this.request(p)
    if (this.manager.loading || this.manager.settled()) this.idle = 0
    else if ((this.idle += seconds) >= retryAfter) this.request(p)
  }
  // 아직 준비되지 않은 칸 바로 앞에 서 있는지
  held(p: Point) {
    for (const zone of this.gates.keys()) if (edgeGap(p, zone) < 2) return true
    return false
  }
  dispose() {
    this.waiters.clear()
    this.target.clear()
    this.manager.dispose()
    for (const gate of this.gates.values()) this.world.detach(gate)
    this.gates.clear()
  }
}
