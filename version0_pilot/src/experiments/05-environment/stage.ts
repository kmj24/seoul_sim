import type { WebGLRenderer } from 'three'
import { aspect } from '../../systems/city/framing'
import { lighting } from '../../systems/environment/lighting'
import { periods, type Comparison } from '../../systems/environment/daylight'

export type Reading = ReturnType<ReturnType<typeof lighting>['update']> & { draws: number }

export function startEnvironment(
  renderer: WebGLRenderer,
  host: HTMLElement,
  initial: Comparison,
  report: (r: Reading) => void,
  preview: (images: string[]) => void,
) {
  const { domElement: canvas, shadowMap } = renderer
  const enabled = shadowMap.enabled
  shadowMap.enabled = true
  const world = lighting(initial.city)
  const { scene, camera } = world.view
  canvas.setAttribute('aria-label', '고정 카메라로 본 가상 도시의 조명')
  host.append(canvas)
  let current = initial
  let pending = 0
  const thumbnail = document.createElement('canvas')
  thumbnail.width = 465
  thumbnail.height = 300
  const ctx = thumbnail.getContext('2d')
  function draw() {
    const reading = world.update(current)
    renderer.render(scene, camera)
    report({ ...reading, draws: renderer.info.render.calls })
  }
  // 한 렌더러에서 같은 카메라로 세 장을 찍고 마지막에 현재 시간으로 되돌린다.
  function refresh(delay = 0) {
    if (!ctx) return
    clearTimeout(pending)
    pending = window.setTimeout(() => {
      const images: string[] = []
      try {
        for (const { hour } of periods) {
          world.update({ ...current, hour })
          renderer.render(scene, camera)
          ctx.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height)
          images.push(thumbnail.toDataURL('image/webp', 0.91))
        }
        preview(images)
      } finally {
        draw()
      }
    }, delay)
  }
  function resize() {
    const w = host.clientWidth
    if (!w) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, Math.round(w / aspect), false)
    draw()
  }
  const size = new ResizeObserver(resize)
  size.observe(host)
  resize()
  refresh()
  return {
    set(next: Comparison) {
      if (next === current) return
      const moving = current.roughness !== next.roughness
      const changed =
        current.pose !== next.pose ||
        current.resolution !== next.resolution ||
        current.roughness !== next.roughness
      current = next
      draw()
      if (changed) refresh(moving ? 120 : 0)
    },
    dispose() {
      clearTimeout(pending)
      size.disconnect()
      world.dispose()
      shadowMap.enabled = enabled
      canvas.removeAttribute('aria-label')
      canvas.remove()
    },
  }
}
