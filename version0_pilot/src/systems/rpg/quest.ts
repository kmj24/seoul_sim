export const initialQuest = { accepted: false, photo: '', rewarded: false }
export type Quest = typeof initialQuest
type Event = { type: 'accept' | 'report' } | { type: 'capture'; image: string }

export function quest(state: Quest, event: Event): Quest {
  if (state.rewarded) return state
  switch (event.type) {
    case 'accept':
      return { ...state, accepted: true }
    case 'capture':
      return event.image ? { ...state, photo: event.image } : state
    case 'report':
      return state.accepted && state.photo ? { ...state, rewarded: true } : state
  }
}

// 지급 여부 하나에서 두 보상을 함께 계산해 중복 지급을 막는다.
export function inventory(state: Quest) {
  return { postcards: state.rewarded ? 1 : 0, xp: state.rewarded ? 100 : 0 }
}

export function objective(state: Quest) {
  if (state.rewarded) return '의뢰 완료 · 엽서와 경험치를 받았습니다.'
  if (!state.accepted) return state.photo ? '사진 확보 · 안내원에게 의뢰를 받으세요.' : '광장의 안내원 하늘에게 말을 걸어 보세요.'
  return state.photo ? '광장으로 돌아가 안내원에게 보고하세요.' : '호숫가에서 타워 상단과 수면을 함께 촬영하세요.'
}
