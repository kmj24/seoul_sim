import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { startWalk } from '../04-city/walkStage'
import type { Quest } from './quest'
import { failure, type Extras, type Game } from './save'

type Lab = ReturnType<typeof startWalk>
// extras는 자유 플레이의 두 길 기록처럼 의뢰와 함께 남길 값이다. 바뀌면 바로 저장한다.
export function useSave(game: Game, lab: RefObject<Lab | null>, state: Quest, ready: boolean, extras?: Extras) {
  const [status, setStatus] = useState(!game.available ? failure : '자동 저장 켜짐')
  const last = useRef(game.point)
  const current = useRef(game.state)
  const revision = useRef(0)
  const dirty = useRef(game.dirty || game.recovered)
  const more = useRef(extras)
  const changed = useRef(false)

  function flush() {
    if (!lab.current) return
    const point = lab.current.checkpoint()
    if (!dirty.current && !changed.current && Math.hypot(point.x - last.current.x, point.z - last.current.z) < 0.01) return
    last.current = point
    const id = ++revision.current
    const pending = game.save(point, current.current, dirty.current, changed.current ? more.current : undefined)
    dirty.current = changed.current = false
    if (game.available) setStatus('저장 중…')
    pending.then(() => {
      if (id === revision.current) setStatus('저장 완료')
    }, () => {
      if (id === revision.current) setStatus(failure)
    })
  }

  useLayoutEffect(() => {
    if (!ready) return
    if (state !== current.current) dirty.current = true
    current.current = state
    flush()
  }, [state, ready])

  useLayoutEffect(() => {
    if (!ready || extras === more.current) return
    more.current = extras
    changed.current = true
    flush()
  }, [extras, ready])

  useLayoutEffect(() => {
    if (!ready) return
    const timer = window.setInterval(flush, 1000)
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [ready])
  return { status, flush }
}
