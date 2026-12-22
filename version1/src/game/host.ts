import { hostPoint } from '../world/site'
import type { Point } from '../world/zones'
import type { Quest } from './quest'

export const hostName = '다온'

// 거리 경계에서 한 걸음마다 버튼이 깜박이지 않도록 이탈 반경을 더 크게 둔다.
export class HostRange {
  private near = false

  update(p: Point, grounded: boolean) {
    this.near = Math.hypot(p.x - hostPoint.x, p.z - hostPoint.z) <= (this.near ? 3.3 : 2.8)
    return this.near && grounded
  }
}

// 일지를 열기 전까지 의뢰 상태는 바꾸지 않는다. 복원한 상태도 같은 대사를 쓴다.
export const dialogue = {
  offered: {
    line: '반가워요! 저는 이 호수에 사는 수달 다온이에요. 물 건너 타워가 한눈에 들어오는 곳을 알려 드릴까요?',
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
} satisfies Record<Quest['phase'], { line: string; action: string }>
