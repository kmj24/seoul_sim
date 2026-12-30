import { original, standard, full, type PavingOptions, type Paving } from '../materials/paving'
export function pavingControls(paving: Paving, selectB: () => void, redraw: () => void) {
  const presets = { original, standard, full }
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-paving]')
  const [color, normal, rough, ao, filter] = ['pColor', 'pNormal', 'pRough', 'pAO', 'pFilter'].map(
    (id) => document.querySelector<HTMLSelectElement>('#' + id)!,
  )
  const hint = document.querySelector<HTMLElement>('#pHint')!
  let options = original,
    locked = false,
    revision = 0
  let ready = Promise.resolve()
  function matches(preset: PavingOptions) {
    return (Object.keys(preset) as (keyof PavingOptions)[]).every((key) => options[key] === preset[key])
  }
  function sync() {
    const lambert = options.model === 'Lambert'
    for (const input of [normal, rough, ao]) input.disabled = locked || lambert
    color.disabled = filter.disabled = locked
    color.value = options.color
    normal.value = String(options.normal)
    rough.value = String(options.roughness)
    ao.value = options.ao ? 'on' : 'off'
    filter.value = String(options.filter)
    for (const b of buttons) {
      const preset = presets[b.dataset.paving as keyof typeof presets]
      b.setAttribute('aria-pressed', String(matches(preset)))
    }
  }
  function change(o: PavingOptions) {
    options = o
    const current = ++revision
    sync()
    hint.textContent = '포장 재질 준비 중…'
    ready = paving.setB(o).then(() => {
      if (current !== revision) return
      hint.textContent =
        o.color === 'grid'
          ? '한 칸은 약 1m입니다. U는 길이, V는 폭 방향입니다.'
          : o.model === 'Lambert'
            ? 'Standard를 눌러 같은 이미지에서 빛의 반응을 비교해 보세요.'
            : '포장 근접에서 노멀 강도와 거칠기를 바꿔 줄눈과 반사광을 비교해 보세요.'
      redraw()
    })
    selectB()
    return ready
  }
  for (const b of buttons) b.onclick = () => change(presets[b.dataset.paving as keyof typeof presets])
  for (const input of [color, normal, rough, ao, filter])
    input.onchange = () =>
      change({
        model: options.model,
        color: color.value as PavingOptions['color'],
        normal: Number(normal.value) as PavingOptions['normal'],
        roughness: rough.value === 'map' ? 'map' : (Number(rough.value) as 0.3 | 0.8),
        ao: ao.value === 'on',
        filter: Number(filter.value) as PavingOptions['filter'],
      })
  hint.textContent = 'Standard를 눌러 같은 이미지에서 빛의 반응을 비교해 보세요.'
  sync()
  return {
    change,
    ready: () => ready,
    lock(value: boolean) {
      locked = value
      sync()
    },
    failed() {
      hint.textContent = '맵을 불러오지 못해 기본값으로 표시합니다. 프리셋을 눌러 다시 시도하세요.'
    },
    label: () =>
      matches(original) ? '' : ' · ' + (options.color === 'grid' ? 'UV' : matches(full) ? 'PBR' : options.model),
  }
}
