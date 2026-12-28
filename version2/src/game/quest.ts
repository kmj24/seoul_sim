import { advanceCourse, course, downhill, makeLap, south, type Track } from './course'
import { overlook, spots, type SpotId } from './lookout'
import { spawn, type HostId } from '../world/site'
import type { Point } from '../world/zones'

// 목표는 코스의 표식 하나를 가리킨다.
// look은 at에서 멈춰 풍경을 감상해야 끝나고, walk는 at을 지나면 끝난다.
// key는 저장 기록에 남으므로 한번 정하면 바꾸지 않는다.
export type Goal = {
  key: string
  kind: 'look' | 'walk'
  // look에서 감상할 전망 지점
  spot?: SpotId
  at: number
  short: string
  title: string
  todo: string
  done: string
}
export type Quest = {
  id: string
  // 의뢰를 주고 진행을 이야기하는 안내원
  host: HostId
  title: string
  cover: string
  stamp: string
  praise: string
  track: Track
  goals: Goal[]
  // 첫 표식부터 모두 지나야 하는 의뢰. 없으면 수락한 곳에서 가까운 표식부터 시작한다.
  whole?: boolean
}

export const viewIndex = course.findIndex(
  ({ point: [x, z] }) => Math.hypot(x - overlook.x, z - overlook.z) < 0.1,
)
export const lakeTower: Quest = {
  id: 'lake-tower',
  host: 'daon',
  title: '호수 너머의 탑',
  cover: '동호 산책 의뢰',
  stamp: '동호 산책 도장',
  praise: '두 목표를 모두 달성했어요.',
  track: south,
  goals: [
    {
      key: 'view',
      kind: 'look',
      spot: 'lake',
      at: viewIndex,
      short: '타워 감상',
      title: '롯데월드타워 감상하기',
      todo: '금색 원에서 타워를 보고 E나 감상 버튼을 누르세요.',
      done: '금색 원에서 롯데월드타워를 감상했어요.',
    },
    {
      key: 'walk',
      kind: 'walk',
      at: course.length - 1,
      short: '호숫길 도착',
      title: '호숫길 도착점까지 걷기',
      todo: '감상 후 민트색 표식을 순서대로 지나세요.',
      done: '호숫길의 마지막 표식에 도착했어요.',
    },
  ],
}
export const skyTower: Quest = {
  id: 'sky-tower',
  host: 'maru',
  title: '구름에 닿는 탑',
  cover: '타워 앞 의뢰',
  stamp: '타워길 산책 도장',
  praise: '꼭대기부터 물가까지 모두 둘러봤어요.',
  track: downhill,
  goals: [
    {
      key: 'top',
      kind: 'look',
      spot: 'gate',
      at: downhill.stops.findIndex(({ point: [x, z] }) => x === spots.gate.x && z === spots.gate.z),
      short: '꼭대기 보기',
      title: '동문 앞에서 꼭대기 보기',
      todo: '금색 원에서 타워를 올려다보고 E나 감상 버튼을 누르세요.',
      done: '동문 앞에서 타워 꼭대기를 올려다봤어요.',
    },
    {
      key: 'down',
      kind: 'walk',
      at: downhill.stops.length - 1,
      short: '호숫가 도착',
      title: '호숫가까지 내려가기',
      todo: '감상 후 민트색 표식을 따라 산책로를 내려가세요.',
      done: '타워길을 지나 석촌호수에 도착했어요.',
    },
  ],
}
// 출발점 앞에서 시작해 지도의 시계 반대 방향으로 돈다.
const around = makeLap(spawn, 'counter')
const nearest = ([x, z]: readonly number[]) =>
  around.stops.findIndex(({ point: [a, b] }) => Math.hypot(a - x, b - z) < 0.1)
export const lakeRound: Quest = {
  id: 'lake-round',
  host: 'daon',
  title: '호수를 안은 길',
  cover: '동호 한 바퀴 의뢰',
  stamp: '동호 한 바퀴 도장',
  praise: '호수를 한 바퀴 돌아 제자리로 왔어요.',
  track: around,
  whole: true,
  goals: [
    {
      key: 'east',
      kind: 'look',
      spot: 'east',
      at: nearest([spots.east.x, spots.east.z]),
      short: '동쪽 끝 감상',
      title: '동쪽 끝에서 호수와 타워 보기',
      todo: '표식을 따라가다 금색 원에서 E나 감상 버튼을 누르세요.',
      done: '동쪽 끝에서 호수와 타워를 함께 봤어요.',
    },
    {
      key: 'north',
      kind: 'walk',
      // 타워길이 호숫가와 만나는 곳
      at: nearest(downhill.stops.at(-1)!.point),
      short: '북쪽 물가 도착',
      title: '타워길 앞까지 걷기',
      todo: '감상 후 표식을 따라 북쪽 물가로 걸으세요.',
      done: '타워길이 시작되는 북쪽 물가를 지났어요.',
    },
    {
      key: 'home',
      kind: 'walk',
      at: around.stops.length - 1,
      short: '다온에게 돌아가기',
      title: '다온에게 돌아가기',
      todo: '서쪽 다리를 건너 처음 자리로 돌아가세요.',
      done: '호수를 모두 돌아 처음 자리에 도착했어요.',
    },
  ],
}
export const quests: Quest[] = [lakeTower, skyTower, lakeRound]
export const findQuest = (id: string) => quests.find((q) => q.id === id)

// 목표가 지도에서 사라지면 도달할 수 없는 의뢰를 제시하지 않는다.
export function available({ track, goals }: Quest) {
  return (
    goals.length > 0 &&
    goals.every(({ at }, i) => at > (i ? goals[i - 1].at : 0) && at < track.stops.length)
  )
}

// 완료한 의뢰는 모두 기억하고 진행 중인 의뢰는 하나만 둔다.
export type Active = { id: string; goal: number; next: number }
export type Journal = { done: readonly string[]; active: Active | null }
export const emptyJournal: Journal = { done: [], active: null }

export function current({ active }: Journal) {
  const quest = active && findQuest(active.id)
  return quest ? { ...active, quest, step: quest.goals[active.goal] } : null
}
// 지금 감상해야 하는지. 지점을 지정하면 그곳의 감상인지도 확인한다.
export function looking(j: Journal, spot?: SpotId) {
  const step = current(j)?.step
  return step?.kind === 'look' && (!spot || step.spot === spot)
}
// 진행 중인 의뢰에서 이미 끝낸 감상인지
export const looked = (j: Journal, spot: SpotId) =>
  !!current(j)?.quest.goals.some((g, i) => g.spot === spot && i < j.active!.goal)
// 'offered', 'complete' 또는 진행 중인 목표의 key
export function phase(j: Journal, id: string) {
  if (j.done.includes(id)) return 'complete'
  return j.active?.id === id ? current(j)!.step.key : 'offered'
}
// 일지에 보여 줄 의뢰. 진행 중인 것, 받을 수 있는 것, 마지막으로 끝낸 것 순서다.
// 안내원을 지정하면 그 안내원이 맡은 의뢰에서만 고른다.
export function featured(j: Journal, host?: HostId) {
  const mine = quests.filter((q) => !host || q.host === host)
  return (
    mine.find((q) => q.id === j.active?.id) ??
    mine.find((q) => available(q) && !j.done.includes(q.id)) ??
    mine.filter((q) => j.done.includes(q.id)).at(-1)
  )
}

// 자유 산책의 코스 인덱스는 변경하지 않는다. 수락 위치에 가까운 길부터 안내하되,
// 전체를 걸어야 하는 의뢰는 길을 건너뛰지 않도록 언제나 첫 표식부터 시작한다.
export function accept(j: Journal, id: string, p: Point): Journal {
  const quest = findQuest(id)
  if (!quest || !available(quest) || j.active || j.done.includes(id)) return j
  let next = 0,
    best = Infinity
  for (let i = 0; i <= (quest.whole ? 0 : quest.goals[0].at); i++) {
    const [x, z] = quest.track.stops[i].point
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < best) {
      best = d
      next = i
    }
  }
  return { ...j, active: { id, goal: 0, next } }
}

export function cancel(j: Journal): Journal {
  return j.active ? { ...j, active: null } : j
}

function finishGoal(j: Journal): Journal {
  const { quest, goal, step } = current(j)!
  if (goal + 1 < quest.goals.length)
    return { ...j, active: { id: quest.id, goal: goal + 1, next: step.at + 1 } }
  return { done: [...j.done, quest.id], active: null }
}

// 실제 타워 감상에 성공했을 때만 호출한다. 이전 방문 기록은 사용하지 않는다.
export function observed(j: Journal, spot: SpotId): Journal {
  return looking(j, spot) ? finishGoal(j) : j
}
export function stepQuest(j: Journal, p: Point, grounded: boolean): Journal {
  const now = current(j)
  if (!now) return j
  const { quest, step, next } = now
  // 전망 지점을 그냥 지나치면 감상할 때까지 그 위치를 계속 가리킨다.
  if (step.kind === 'look' && next === step.at) return j
  const passed = advanceCourse(next, p, grounded, quest.track)
  if (passed === next) return j
  if (passed > step.at) return finishGoal(j)
  return { ...j, active: { ...j.active!, next: passed } }
}
