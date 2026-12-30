import { exposures, pixelPosition, type Exposure, type Tone } from './color'

export function colorControls(canvas: HTMLCanvasElement, set: (tone: Tone) => void, redraw: () => void) {
  const original = document.querySelector<HTMLButtonElement>('#originalTone')!
  const aces = document.querySelector<HTMLButtonElement>('#aces')!
  const exposure = document.querySelector<HTMLSelectElement>('#exposure')!
  const marker = document.querySelector<HTMLElement>('#samplePoint')!
  const sample = document.querySelector<HTMLButtonElement>('#sample')!
  const tip = document.querySelector<HTMLElement>('#colorTip')!
  let tone: Tone = null,
    locked = false
  let point: { u: number; v: number } | undefined
  for (const n of exposures) exposure.add(new Option(n.toFixed(1), String(n)))
  function sync() {
    original.setAttribute('aria-pressed', String(tone === null))
    aces.setAttribute('aria-pressed', String(tone !== null))
    exposure.disabled = locked || tone === null
  }
  function change(value: Tone) {
    tone = value
    if (value !== null) exposure.value = String(value)
    sync()
    set(value)
  }
  function clear() {
    point = undefined
    marker.hidden = sample.hidden = true
    tip.hidden = false
  }
  function update() {
    if (!point) return
    const gl = canvas.getContext('webgl2')!
    const { x, y } = pixelPosition(point.u, point.v, gl.drawingBufferWidth, gl.drawingBufferHeight)
    const out = new Uint8Array(4)
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out)
    const hex =
      '#' +
      Array.from(out.slice(0, 3), (n) => n.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    sample.style.setProperty('--picked', hex)
    sample.textContent = 'sRGB ' + hex + '  ×'
  }
  function pick(x: number, y: number) {
    const rect = canvas.getBoundingClientRect()
    point = { u: (x - rect.left) / rect.width, v: (y - rect.top) / rect.height }
    marker.style.left = 100 * point.u + '%'
    marker.style.top = 100 * point.v + '%'
    marker.hidden = sample.hidden = false
    tip.hidden = true
    redraw()
  }
  original.onclick = () => change(null)
  function applyExposure() {
    change(Number(exposure.value) as Exposure)
  }
  aces.onclick = applyExposure
  exposure.onchange = applyExposure
  sample.onclick = clear
  exposure.value = '1'
  sync()
  return {
    change,
    pick,
    clear,
    update,
    reset() {
      clear()
      exposure.value = '1'
      change(null)
    },
    lock(value: boolean) {
      locked = value
      sync()
    },
    label: () => (tone === null ? '' : ' · ACES ' + tone.toFixed(1)),
  }
}
