import * as THREE from 'three'
import { makeModel } from './model'
import { MapView, type View } from './MapView'

export type SceneId = 'A' | 'B'

// 캔버스·카메라·렌더러는 앱 소유다. 장면에서 생성한 입력 구독과 모델만 해제한다.
export function makeScene(
  id: SceneId,
  empty: boolean,
  canvas: HTMLCanvasElement,
  onClick: () => void,
  view = new MapView(canvas),
  changed: () => void = () => {},
) {
  const scene = new THREE.Scene()
  const model = empty ? null : makeModel(id === 'B')
  if (model) scene.add(model.group)
  const listeners = new AbortController()
  const opts = { signal: listeners.signal }
  let origin: { x: number; y: number; pointer: number; rotate: boolean; start: View } | null = null
  let elapsed = 0
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!model || !e.isPrimary) return
      canvas.setPointerCapture(e.pointerId)
      origin = {
        x: e.clientX,
        y: e.clientY,
        pointer: e.pointerId,
        rotate: e.button === 2 || e.shiftKey,
        start: { ...view.value },
      }
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!origin || e.pointerId !== origin.pointer) return
      const dx = e.clientX - origin.x,
        dy = e.clientY - origin.y
      if (Math.hypot(dx, dy) <= 4) return
      view.drag(origin.start, dx, dy, canvas.clientHeight, origin.rotate)
      changed()
    },
    opts,
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      origin = null
    },
    opts,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!model || e.ctrlKey) return
      if (view.value.zoom === 1 && e.deltaY > 0) return
      e.preventDefault()
      view.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(0.26, Math.abs(e.deltaY) * 0.003)))
      changed()
    },
    { ...opts, passive: false },
  )
  canvas.addEventListener('click', onClick, opts)
  return {
    resize(aspect: number) {
      view.resize(aspect)
    },
    draw(renderer: THREE.WebGLRenderer, dt: number) {
      elapsed += Math.min(dt, 0.1)
      model?.animate(elapsed)
      renderer.render(scene, view.camera)
    },
    dispose() {
      listeners.abort()
      model?.dispose()
      scene.clear()
    },
  }
}
