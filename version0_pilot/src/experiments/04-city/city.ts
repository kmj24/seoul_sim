// 단위는 m. position은 건물 바닥의 중심, +X는 동쪽, +Y는 위, +Z는 남쪽이다.
export const citySize = 300
export const defaultSettings = { seed: 2026, count: 15, heightScale: 1 }
export type CitySettings = typeof defaultSettings
export const uses = { tower: '중심 타워', office: '업무', residential: '주거', retail: '상업' }
export type Building = {
  id: string
  position: { x: number; y: number; z: number }
  width: number
  depth: number
  height: number
  use: keyof typeof uses
  collision: boolean
}
export type City = { version: 1; size: number; settings: CitySettings; buildings: Building[] }

// 매 생성마다 새 상태에서 시작한다. 32비트 정수 곱셈으로 기기와 렌더 횟수에 의존하지 않는다.
function randomInt(seed: number) {
  let state = seed
  return (min: number, max: number) => {
    state = (state + 0x6d2b79f5) >>> 0
    let v = state
    v = Math.imul(v ^ (v >>> 15), v | 1)
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61)
    const unit = ((v ^ (v >>> 14)) >>> 0) / 4294967296
    return min + Math.floor(unit * (max - min + 1))
  }
}

export const cell = citySize / 5
export const lots = Array.from({ length: 25 }, (_, i) => ({
  x: ((i % 5) - 2) * cell,
  z: (Math.floor(i / 5) - 2) * cell,
}))
// 다음 실험의 수변과 중앙 타워를 위한 공간은 항상 비운다.
const ordinaryLots = lots.filter(
  ({ x, z }) => !(x === 0 && z === 0) && !(z === 120 && Math.abs(x) <= 60),
)

export function validateBuildings(rows: readonly Building[]) {
  const issues: string[] = []
  const seen = new Map<string, number>()
  rows.forEach((row, i) => {
    const { x, y, z } = row.position
    const issue = (why: string) =>
      issues.push(`buildings[${i}] · ${row.id} · (X ${x}, Y ${y}, Z ${z}) m — ${why}`)
    const first = seen.get(row.id)
    if (!row.id.trim()) issue('ID가 비어 있습니다.')
    else if (first !== undefined) issue(`중복 ID입니다. 처음 사용한 위치는 buildings[${first}]입니다.`)
    else seen.set(row.id, i)
    if (![x, y, z].every(Number.isFinite)) issue('좌표는 유한한 숫자여야 합니다.')
    for (const [key, name] of [
      ['width', '폭'],
      ['depth', '깊이'],
      ['height', '높이'],
    ] as const) {
      if (!Number.isFinite(row[key]) || row[key] <= 0)
        issue(`${name} 값은 0보다 커야 합니다. 입력값 ${row[key]}m`)
    }
    if (Math.abs(x) + row.width / 2 > citySize / 2 || Math.abs(z) + row.depth / 2 > citySize / 2)
      issue('건물 일부가 구역을 벗어납니다.')
    if (!Object.hasOwn(uses, row.use)) issue('알 수 없는 용도입니다.')
    if (typeof row.collision !== 'boolean') issue('충돌 여부를 지정하세요.')
  })
  return issues
}

export function generateCity(settings: CitySettings): City {
  const { seed, count, heightScale } = settings
  if (!Number.isInteger(seed) || seed < 0 || seed > 999999)
    throw new RangeError('시드는 0~999999 정수로 입력하세요.')
  if (!Number.isInteger(count) || count < 10 || count > 20)
    throw new RangeError('일반 건물은 10~20개로 설정하세요.')
  if (heightScale !== 1 && heightScale !== 2) throw new RangeError('높이 배율은 1 또는 2입니다.')
  const random = randomInt(seed)
  // 21개 필지를 전부 섞은 뒤 앞부분만 사용한다. 개수를 늘려도 기존 위치는 유지된다.
  const order = [...ordinaryLots]
  for (let i = order.length - 1; i > 0; i--) {
    const j = random(0, i)
    const value = order[i]
    order[i] = order[j]
    order[j] = value
  }
  const buildings: Building[] = [
    {
      id: 'T-01',
      position: { x: 0, y: 0, z: 0 },
      width: 36,
      depth: 36,
      height: 128 * heightScale,
      use: 'tower',
      collision: true,
    },
  ]
  for (let i = 0; i < count; i++) {
    const { x, z } = order[i]
    const use = (['office', 'residential', 'retail'] as const)[random(0, 2)]
    const floors = use === 'retail' ? random(3, 6) : use === 'office' ? random(8, 16) : random(6, 12)
    buildings.push({
      id: 'B-' + String(i + 1).padStart(2, '0'),
      position: { x: x + random(-4, 4), y: 0, z: z + random(-4, 4) },
      width: random(24, 38),
      depth: random(22, 36),
      height: floors * 4 * heightScale,
      use,
      collision: true,
    })
  }
  const errors = validateBuildings(buildings)
  if (errors.length) throw new Error(errors.join('\n'))
  return { version: 1, size: citySize, settings: { ...settings }, buildings }
}

export function verifyCity(city: City, next = generateCity(city.settings)) {
  return JSON.stringify(city.buildings) === JSON.stringify(next.buildings)
}

// 탭을 바꾸어도 마지막으로 생성한 설정을 공유한다. 새로고침하면 기본 도시로 돌아간다.
export let currentSettings = defaultSettings
export function rememberCity(settings: CitySettings) {
  currentSettings = { ...settings }
}
