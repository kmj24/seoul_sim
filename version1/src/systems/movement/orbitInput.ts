export type PointerMode = 'drag' | 'locked' | 'fallback'

// 브라우저 권한이나 장치 기능과 무관하게 직접 드래그를 기본으로 지원한다.
export function bindOrbitInput(
  canvas: HTMLCanvasElement,
  handlers: {
    rotate: (dx: number, dy: number) => void
    zoom: (delta: number) => void
    change: (mode: PointerMode) => void
  },
) {
  const abort = new AbortController()
  const opts = { signal: abort.signal }
  let drag: { id: number; x: number; y: number } | null = null
  let wanted = false
  const locked = () => document.pointerLockElement === canvas
  function endDrag() {
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    drag = null
  }
  function release() {
    wanted = false
    endDrag()
    if (locked()) {
      document.exitPointerLock()
      if (!abort.signal.aborted) handlers.change('drag')
    }
  }
  function failed() {
    if (!wanted || abort.signal.aborted) return
    wanted = false
    handlers.change('fallback')
  }
  function checkLock() {
    if (locked() && !wanted) {
      document.exitPointerLock()
      return
    }
    if (!locked() && !wanted) return
    wanted = locked()
    endDrag()
    handlers.change(wanted ? 'locked' : 'drag')
  }
  function toggle() {
    if (locked()) {
      release()
      return
    }
    wanted = true
    if (!canvas.requestPointerLock) {
      failed()
      return
    }
    try {
      const pending = canvas.requestPointerLock()
      // 일부 구현은 Promise 대신 change/error 이벤트만 보낸다.
      pending?.then(() => {
        if (abort.signal.aborted && locked()) document.exitPointerLock()
      }, failed)
    } catch {
      failed()
    }
  }
  document.addEventListener('pointerlockchange', checkLock, opts)
  document.addEventListener('pointerlockerror', failed, opts)
  document.addEventListener(
    'mousemove',
    (e) => {
      if (locked() && wanted) handlers.rotate(e.movementX, e.movementY)
    },
    opts,
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || locked()) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      canvas.setPointerCapture(e.pointerId)
      canvas.focus({ preventScroll: true })
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.id || locked()) return
      handlers.rotate(e.clientX - drag.x, e.clientY - drag.y)
      drag.x = e.clientX
      drag.y = e.clientY
    },
    opts,
  )
  for (const type of ['lostpointercapture', 'pointercancel', 'pointerup'] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (e.pointerId === drag?.id) endDrag()
      },
      opts,
    )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || !e.deltaY) return
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1
      handlers.zoom(e.deltaY * unit)
    },
    { ...opts, passive: false },
  )
  return {
    toggle,
    release,
    dispose() {
      abort.abort()
      release()
    },
  }
}
