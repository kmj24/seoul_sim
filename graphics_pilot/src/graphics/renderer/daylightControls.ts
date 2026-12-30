import { added, balanced, off, type Daylight, type Lighting } from '../lighting/daylight'

export function daylightControls(daylight: Daylight, selectB: () => void, redraw: () => void) {
  const choices = { off, added, balanced }
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-light]')
  const hint = document.querySelector<HTMLElement>('#hdrHint')!
  const [intensity, hemi, angle] = ['hdrIntensity', 'hdrHemi', 'hdrAngle'].map(
    (id) => document.querySelector<HTMLSelectElement>('#' + id)!,
  )
  let options = off,
    locked = false,
    revision = 0
  function sync() {
    intensity.disabled = locked
    angle.disabled = hemi.disabled = locked || !options.intensity
    intensity.value = options.intensity === 1 ? '1.0' : String(options.intensity)
    angle.value = String(options.rotation)
    hemi.value = String(options.hemisphere)
    for (const button of buttons) {
      const preset = choices[button.dataset.light as keyof typeof choices]
      const match =
        options.intensity === preset.intensity &&
        options.hemisphere === preset.hemisphere &&
        options.rotation === preset.rotation
      button.setAttribute('aria-pressed', String(match))
    }
  }
  function change(next: Lighting) {
    const id = ++revision
    options = next
    sync()
    const task = daylight.setB(next)
    hint.dataset.error = 'false'
    if (daylight.snapshot().pending) hint.textContent = '낮 환경맵을 준비하는 동안 기존 조명을 사용합니다.'
    selectB()
    return task.then(() => {
      if (id !== revision) return
      const { failed } = daylight.snapshot()
      hint.dataset.error = String(failed)
      hint.textContent = failed
        ? 'HDR 로드 실패 · 기존 조명으로 복귀했습니다. 프리셋을 다시 눌러 재시도하세요.'
        : !next.intensity
          ? 'HDR 추가와 HDR 균형을 번갈아 눌러 그늘의 밝기를 비교해 보세요.'
          : next.rotation
            ? '환경맵만 회전했습니다. 유리 구의 반사와 고정된 그림자 방향을 비교하세요.'
            : 'Pretoria Gardens · 1K HDR · 태양 정렬 · 회색 구의 그늘과 유리 구의 반사를 확인하세요.'
      redraw()
    })
  }
  for (const button of buttons)
    button.onclick = () => change(choices[button.dataset.light as keyof typeof choices])
  for (const input of [intensity, hemi, angle])
    input.onchange = () => {
      const power = Number(intensity.value)
      change(power ? { intensity: power, hemisphere: Number(hemi.value), rotation: Number(angle.value) } : off)
    }
  sync()
  return {
    change,
    lock(value: boolean) {
      locked = value
      sync()
    },
    label: () =>
      options.intensity ? (daylight.snapshot().failed ? ' · HDR 실패' : ' · HDR ' + options.intensity) : '',
  }
}
