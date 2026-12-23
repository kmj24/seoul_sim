import { Binoculars, Check, Flag, Footprints, Medal, ScrollText } from 'lucide-react'
import type { SpotId } from './game/lookout'
import { current as ongoing, phase, type Journal, type Quest } from './game/quest'

type Props = {
  quests: Quest[]
  quest: Quest
  pick: (id: string) => void
  journal: Journal
  visited: SpotId[]
  saved: string
  change: (id: string | null) => void
  close: () => void
}

export function QuestBook({ quests, quest, pick, journal, visited, saved, change, close }: Props) {
  const state = phase(journal, quest.id)
  const done = state === 'complete'
  const all = quests.every(({ id }) => journal.done.includes(id))
  const active = !done && state !== 'offered'
  // 이미 끝낸 목표의 수
  const reached = done ? quest.goals.length : active ? journal.active!.goal : 0
  const again = quest.goals.some(({ spot }, i) => spot && visited.includes(spot) && i >= reached)
  // 다른 의뢰를 진행하는 동안에는 받을 수 없다.
  const busy = state === 'offered' ? ongoing(journal)?.quest : undefined
  return (
    <>
      <div className="quest-cover">
        <div>
          <ScrollText size={15} /> {quest.cover}
        </div>
        <h2 id="dialog-title">{quest.title}</h2>
      </div>
      <div className="quest-page">
        {quests.length > 1 && (
          <div className="quest-tabs" role="group" aria-label="의뢰 고르기">
            {quests.map(({ id, title }) => {
              const at = phase(journal, id)
              const label = at === 'complete' ? '완료' : at === 'offered' ? '받지 않음' : '진행 중'
              return (
                <button key={id} aria-pressed={id === quest.id} onClick={() => pick(id)}>
                  {title}
                  <small>{label}</small>
                </button>
              )
            })}
          </div>
        )}
        <div className="quest-progress">
          <b>{done ? '의뢰 완료' : active ? '진행 중' : '선택 의뢰'}</b>
          <span>
            {reached} / {quest.goals.length}
          </span>
        </div>
        <ol>
          {quest.goals.map((goal, index) => {
            const checked = index < reached
            const current = active && index === reached
            const Icon = goal.kind === 'look' ? Binoculars : Flag
            return (
              <li
                key={goal.key}
                className={checked ? 'checked' : current ? 'current' : ''}
                aria-current={current ? 'step' : undefined}
              >
                <div>{checked ? <Check aria-label="완료" /> : <Icon />}</div>
                <div>
                  <strong>{goal.title}</strong>
                  <p>{checked ? goal.done : goal.todo}</p>
                </div>
              </li>
            )
          })}
        </ol>
        {done && (
          <div className="quest-stamp">
            <Medal size={32} />
            <span>
              {quest.stamp}
              <b>{quest.praise}</b>
            </span>
          </div>
        )}
        {all && <p className="quest-all">의뢰를 모두 마쳤어요! 이제 마음에 드는 길을 걸으며 사진을 남겨 보세요.</p>}
        <p className="quest-note" role="status">
          {busy ? (
            `지금은 ‘${busy.title}’ 의뢰를 진행하고 있어요. 끝내거나 취소하면 이 의뢰를 받을 수 있어요.`
          ) : (
            <>
              {again && '수락 후 같은 자리에서 다시 감상하세요. '}
              {saved === '임시 저장'
                ? '저장 불가 · 새로고침하면 최근 변경을 잃을 수 있어요.'
                : saved === '저장 중'
                  ? '기록을 저장하고 있어요.'
                  : done
                    ? '도장을 이 브라우저에 보관했어요.'
                    : active
                      ? '자동 저장 · 같은 브라우저에서 이어 할 수 있어요.'
                      : '의뢰 진행과 도장이 이 브라우저에 자동 저장됩니다.'}
            </>
          )}
        </p>
        <div className="quest-actions">
          {busy ? (
            <>
              <button className="continue" onClick={() => pick(busy.id)}>
                <ScrollText size={18} />
                진행 중인 의뢰 보기
              </button>
              <button className="quest-secondary" onClick={close}>
                나중에 하기
              </button>
            </>
          ) : state === 'offered' ? (
            <>
              <button className="continue" onClick={() => change(quest.id)}>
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
                <button className="quest-secondary" onClick={() => change(null)}>
                  의뢰 취소
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
