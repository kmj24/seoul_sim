import type { Stage } from '../../stage'
import type { SurfaceView } from '../benchPreview'

export function uvControls(stage: Stage, pause: () => void, redraw: () => void, signal: AbortSignal) {
  const dialog = document.querySelector<HTMLDialogElement>('#uvDialog')!
  const canvas = document.querySelector<HTMLCanvasElement>('#uvCanvas')!
  const tabs = document.querySelectorAll<HTMLButtonElement>('[data-ground]')
  const stats = document.querySelector<HTMLElement>('#uvStats')!
  const ctx = canvas.getContext('2d')!
  let preview: ReturnType<Stage['preview']> | undefined
  let yaw = 0.45,
    elevation = 0.42,
    distance = 3.55
  function draw() {
    if (!preview) return
    const { calls, triangles } = preview.draw(yaw, elevation, distance)
    ctx.drawImage(stage.canvas, 0, 0, canvas.width, canvas.height)
    stats.textContent = calls + ' calls · ' + triangles + ' tris'
  }
  function select(view: SurfaceView) {
    preview?.dispose()
    preview = stage.preview(view)
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.ground === view))
    draw()
  }
  function reset() {
    yaw = 0.45
    elevation = 0.42
    distance = 3.55
    draw()
  }
  for (const tab of tabs) tab.onclick = () => select(tab.dataset.ground as SurfaceView)
  document.querySelector<HTMLButtonElement>('#openUV')!.onclick = () => {
    pause()
    dialog.showModal()
    select('flat')
  }
  document.querySelector<HTMLButtonElement>('#uvReset')!.onclick = reset
  document.querySelector<HTMLButtonElement>('#closeUV')!.onclick = () => dialog.close()
  function clear() {
    preview?.dispose()
    preview = undefined
  }
  signal.addEventListener('abort', clear, { once: true })
  dialog.onclose = () => {
    clear()
    if (!signal.aborted) redraw()
  }
  let x = 0,
    y = 0
  canvas.onpointerdown = (e) => {
    x = e.clientX
    y = e.clientY
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    yaw += (e.clientX - x) * 0.01
    elevation = Math.max(0.08, Math.min(1.49, elevation + (e.clientY - y) * 0.008))
    x = e.clientX
    y = e.clientY
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    distance = Math.max(1.3, Math.min(5.3, distance + e.deltaY * 0.003))
    draw()
  }
  return dialog
}
