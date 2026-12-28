import { hostPoints, type HostId } from '../world/site'
import type { Point } from '../world/zones'
import type { Status } from './album'
import { featured, phase, quests, type Journal, type Quest } from './quest'

export type Host = {
  name: string
  role: string
  // 맡은 의뢰가 없을 때의 인사
  greeting: string
  // 의뢰와 무관하게 언제든 들려주는 이야기
  stories: string[]
  photos: boolean
}
export const hosts: Record<HostId, Host> = {
  daon: {
    name: '다온',
    role: '동호 산책 안내원',
    greeting: '오늘은 호숫가에서 자유롭게 산책해 보세요. 금색 원에서 타워를 감상할 수 있어요.',
    stories: [],
    photos: true,
  },
  maru: {
    name: '마루',
    role: '타워 앞 안내원',
    greeting: '어서 오세요! 저는 타워 앞에 사는 까치 마루예요. 높은 곳 이야기라면 저한테 맡겨 주세요.',
    stories: [
      '롯데월드타워는 123층이고 높이는 555m예요. 저도 꼭대기까지 날아오르려면 한참 쉬었다 가야 해요.',
      '동문 앞에 서서 화면을 위로 끌어 보세요. 세로줄이 한곳으로 모이면서 타워가 하늘에 닿는 것처럼 보여요.',
      '이 산책로를 따라 내려가면 석촌호수가 나와요. 호숫가에서 수달 다온을 만나면 제 안부도 전해 주세요!',
    ],
    photos: false,
  },
}
export const hostIds = Object.keys(hosts) as HostId[]
// 받침이 있으면 '과', 없으면 '와'를 붙인다.
export const withHost = (id: HostId) => {
  const { name } = hosts[id]
  return name + ((name.charCodeAt(name.length - 1) - 0xac00) % 28 ? '과' : '와')
}

// 거리 경계에서 한 걸음마다 버튼이 깜박이지 않도록 이탈 반경을 더 크게 둔다.
export class HostRange {
  private near: HostId | null = null

  // 지금 말을 걸 수 있는 안내원. 이야기하던 안내원의 범위를 벗어나야 다른 안내원으로 바뀐다.
  update(p: Point, grounded: boolean): HostId | null {
    const gap = (id: HostId) => Math.hypot(p.x - hostPoints[id].x, p.z - hostPoints[id].z)
    if (!this.near || gap(this.near) > 3.3) {
      const closest = hostIds.reduce((a, b) => (gap(b) < gap(a) ? b : a))
      this.near = gap(closest) <= 2.8 ? closest : null
    }
    return grounded ? this.near : null
  }
}

// 일지를 열기 전까지 의뢰 상태는 바꾸지 않는다. 복원한 상태도 같은 대사를 쓴다.
// again은 같은 안내원의 다른 의뢰를 끝낸 사람에게 새 의뢰를 권하는 말이다. 처음 만난 것처럼 말하지 않는다.
export type Line = { line: string; action: string; again?: string }
// 의뢰마다 'offered', 목표의 key, 'complete'에 맞는 대사를 둔다.
export const dialogue: Record<string, Record<string, Line>> = {
  'lake-tower': {
    offered: {
      line: '반가워요! 저는 이 호수에 사는 수달 다온이에요. 물 건너 타워가 한눈에 들어오는 곳을 알려 드릴까요?',
      again: '호수를 한 바퀴 다 돌고 오셨군요! 도장은 일지에 찍어 뒀어요. 이번에는 물 건너 타워가 가장 잘 보이는 곳에 가 볼까요?',
      action: '의뢰 살펴보기',
    },
    view: {
      line: '호숫가의 금색 원을 찾아보세요. 거기서 타워 쪽으로 시선을 맞추고 감상하면 첫 번째 목표를 달성해요.',
      action: '의뢰 진행 보기',
    },
    walk: {
      line: '타워는 잘 보셨나요? 이제 민트색 표식을 차례로 따라가세요. 마지막 표식에 닿으면 산책 도장을 받을 수 있어요.',
      action: '의뢰 진행 보기',
    },
    complete: {
      line: '호숫길 끝까지 다녀오셨군요! 일지에 동호 산책 도장을 찍어 뒀어요. 오늘 가장 마음에 든 풍경은 어디였나요?',
      action: '도장 보기',
    },
  },
  'sky-tower': {
    offered: {
      line: '어서 오세요! 저는 타워 앞에 사는 까치 마루예요. 꼭대기를 제대로 올려다볼 수 있는 자리를 알려 드릴까요?',
      action: '의뢰 살펴보기',
    },
    top: {
      line: '동문으로 가는 길 위의 금색 원에 서 보세요. 시선을 위로 맞추면 꼭대기가 보여요. 목이 조금 아플지도 몰라요!',
      action: '의뢰 진행 보기',
    },
    down: {
      line: '꼭대기까지 보고 오셨군요! 이제 민트색 표식을 따라 산책로를 내려가세요. 호숫가에 닿으면 도장을 받을 수 있어요.',
      action: '의뢰 진행 보기',
    },
    complete: {
      line: '호숫가까지 잘 다녀오셨군요! 일지에 타워길 산책 도장을 찍어 뒀어요. 높은 곳과 물가 중 어디가 더 좋았나요?',
      action: '도장 보기',
    },
  },
  'lake-round': {
    offered: {
      line: '반가워요! 저는 수달 다온이에요. 저는 매일 이 호수를 한 바퀴 헤엄쳐요. 물가를 따라 같이 한 바퀴 돌아 볼까요?',
      again: '호숫길 끝까지 다녀오셨군요! 도장은 일지에 찍어 뒀어요. 이번에는 물가를 따라 호수를 한 바퀴 돌아 볼까요?',
      action: '의뢰 살펴보기',
    },
    east: {
      line: '호수를 왼쪽에 두고 걸으면 동쪽 끝에 금색 원이 있어요. 거기서는 호수와 타워가 한꺼번에 보여요!',
      action: '의뢰 진행 보기',
    },
    north: {
      line: '동쪽 끝 풍경은 어땠나요? 이제 북쪽 물가로 걸어 보세요. 타워길 앞을 지나면 절반이 넘어요.',
      action: '의뢰 진행 보기',
    },
    home: {
      line: '거의 다 왔어요! 서쪽 다리를 건너 처음 자리로 돌아오세요. 도장을 준비해 둘게요.',
      action: '의뢰 진행 보기',
    },
    complete: {
      line: '한 바퀴를 다 도셨네요! 일지에 동호 한 바퀴 도장을 찍어 뒀어요. 헤엄치는 저보다 빠르신걸요?',
      action: '도장 보기',
    },
  },
}

// 안내원은 자기가 맡은 의뢰만 이야기한다. 다른 안내원의 의뢰가 진행 중이어도 대사는 그대로다.
type Said = { line: string; quest?: Quest; action?: string; done?: boolean }
export function talk(id: HostId, journal: Journal): Said {
  const quest = featured(journal, id)
  if (!quest) return { line: hosts[id].greeting }
  const state = phase(journal, quest.id)
  const { line, action, again } = dialogue[quest.id][state]
  const known = journal.done.some((d) => d !== quest.id && quests.some((q) => q.id === d && q.host === id))
  return { line: (known && again) || line, action, quest, done: state === 'complete' }
}

// 사진은 의뢰와 무관하다. 앨범 상태만 보고 반응을 고르며 다온이 따로 기억하지 않는다.
export type PhotoTalk = 'waiting' | 'empty' | 'kept' | 'temporary' | 'broken'
export function photoTalk(status: Status, hasPhoto: boolean, failed = false): PhotoTalk {
  if (failed || (!hasPhoto && status === 'readError')) return 'broken'
  if (hasPhoto) return status === 'temporary' ? 'temporary' : 'kept'
  return ['idle', 'loading', 'capturing', 'saving'].includes(status) ? 'waiting' : 'empty'
}
export const photoLines: Record<PhotoTalk, string> = {
  waiting: '어떤 풍경일까요? 앨범을 펼치는 동안 기다릴게요.',
  empty: '아직 찍은 사진이 없네요. 호숫가의 금색 원에서 타워를 감상하며 한 장 찍고, 저한테도 보여 주세요!',
  kept: '와, 타워가 이렇게 보이는군요! 매일 헤엄치면서 보는데도 사진으로 보니 새로워요.',
  temporary: '정말 멋져요! 그런데 이 사진은 아직 앨범에 저장되지 않았어요. 새로고침하면 사라지니 다시 저장해 볼까요?',
  broken: '앗, 사진이 열리지 않네요. 다시 열어 보거나 금색 원에서 새로 찍어 주세요.',
}
