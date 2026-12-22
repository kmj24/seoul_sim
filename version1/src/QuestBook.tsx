import { Binoculars, Check, Flag, Footprints, Medal, ScrollText } from 'lucide-react'
import { active, type Quest } from './game/quest'

type Props = {
  quest: Quest
  visited: boolean
  saved: string
  change: (action: 'accept' | 'cancel') => void
  close: () => void
}

export function QuestBook({ quest, visited, saved, change, close }: Props) {
  const done = quest.phase === 'complete'
  const viewed = quest.phase === 'walk' || done
  const tasks = [
    {
      icon: Binoculars,
      title: '롯데월드타워 감상하기',
      hint: viewed
        ? '금색 원에서 롯데월드타워를 감상했어요.'
        : '금색 원에서 타워를 보고 E나 감상 버튼을 누르세요.',
    },
    {
      icon: Flag,
      title: '호숫길 도착점까지 걷기',
      hint: done ? '호숫길의 마지막 표식에 도착했어요.' : '감상 후 민트색 표식을 순서대로 지나세요.',
    },
  ]
  return (
    <>
      <div className="quest-cover">
        <div>
          <ScrollText size={15} /> 동호 산책 의뢰
        </div>
        <h2 id="dialog-title">호수 너머의 탑</h2>
      </div>
      <div className="quest-page">
        <div className="quest-progress">
          <b>{done ? '의뢰 완료' : active(quest) ? '진행 중' : '선택 의뢰'}</b>
          <span>{done ? 2 : viewed ? 1 : 0} / 2</span>
        </div>
        <ol>
          {tasks.map(({ icon: Icon, title, hint }, index) => {
            const checked = index === 0 ? viewed : done
            const current = active(quest) && index === (viewed ? 1 : 0)
            return (
              <li
                key={title}
                className={checked ? 'checked' : current ? 'current' : ''}
                aria-current={current ? 'step' : undefined}
              >
                <div>{checked ? <Check aria-label="완료" /> : <Icon />}</div>
                <div>
                  <strong>{title}</strong>
                  <p>{hint}</p>
                </div>
              </li>
            )
          })}
        </ol>
        {done && (
          <div className="quest-stamp">
            <Medal size={32} />
            <span>
              동호 산책 도장<b>두 목표를 모두 달성했어요.</b>
            </span>
          </div>
        )}
        <p className="quest-note" role="status">
          {visited && !viewed && '수락 후 같은 자리에서 다시 감상하세요. '}
          {saved === '임시 저장'
            ? '저장 불가 · 새로고침하면 최근 변경을 잃을 수 있어요.'
            : saved === '저장 중'
              ? '기록을 저장하고 있어요.'
              : done
                ? '도장을 이 브라우저에 보관했어요.'
                : active(quest)
                  ? '자동 저장 · 같은 브라우저에서 이어 할 수 있어요.'
                  : '의뢰 진행과 도장이 이 브라우저에 자동 저장됩니다.'}
        </p>
        {quest.phase === 'offered' ? (
          <>
            <button className="continue" onClick={() => change('accept')}>
              <Footprints size={18} />
              의뢰 수락
            </button>
            <button className="quest-secondary" onClick={close}>
              나중에 하기
            </button>
          </>
        ) : (
          <>
            <button className="continue" onClick={close}>
              산책 계속하기
            </button>
            {!done && (
              <button className="quest-secondary" onClick={() => change('cancel')}>
                의뢰 취소
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}
