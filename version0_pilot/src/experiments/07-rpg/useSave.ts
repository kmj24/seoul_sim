import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { startWalk } from '../04-city/walkStage'
import type { Quest } from './quest'
import { failure, type Game } from './save'

type Lab = ReturnType<typeof startWalk>
export function useSave(game: Game, lab: RefObject<Lab | null>, state: Quest, ready: boolean) {
  const [status, setStatus] = useState(!game.available ? failure : '자동 저장 켜짐')
  const last = useRef(game.point)
  const current = useRef(game.state)
  const revision = useRef(0)
  const dirty = useRef(game.dirty || game.recovered)

  function flush() {
    if (!lab.current) return
    const point = lab.current.checkpoint()
    if (!dirty.current && Math.hypot(point.x - last.current.x, point.z - last.current.z) < 0.01) return
    last.current = point
    const id = ++revision.current
    const pending = game.save(point, current.current, dirty.current)
    dirty.current = false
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
