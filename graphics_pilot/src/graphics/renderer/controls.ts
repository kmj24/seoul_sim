import {
  baseline,
  nameOf,
  options,
  presets,
  sizeOf,
  update,
  type Preset,
  type Setting,
  type Quality,
} from './quality'

export function qualityControls(set: (q: Quality) => void) {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-preset]')
  const keys = Object.keys(options) as Setting[]
  const inputs = keys.map((key) => document.querySelector<HTMLSelectElement>('#' + key)!)
  const restore = document.querySelector<HTMLButtonElement>('#restore')!
  const summary = document.querySelector<HTMLElement>('#currentB')!
  const pixels = document.querySelector<HTMLElement>('#pixels')!
  const tips = document.querySelector<HTMLElement>('#tip')!
  const advice = {
    scale: '배율은 가로와 세로에 각각 적용됩니다. 2배에서는 픽셀 수가 4배가 됩니다.',
    shadow: '벤치 아래와 나뭇가지 그림자의 경계를 비교해 보세요. 발밑의 접촉 그림자는 유지됩니다.',
    density: '풀·꽃·낙엽의 표시 비율입니다. 나무와 난간, 이동 경로는 그대로 유지됩니다.',
  }
  let q = baseline
  function sync(key?: Setting) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === nameOf(q))))
    keys.forEach((k, i) => (inputs[i].value = String(q[k])))
    summary.textContent = 'B · ' + nameOf(q)
    pixels.textContent = sizeOf(q).join(' × ')
    tips.textContent = key ? advice[key] : '값을 바꾸면 B로 전환됩니다. A로 돌아가도 B 설정은 유지됩니다.'
  }
  function change(next: Quality, key?: Setting) {
    q = next
    sync(key)
    set(q)
  }
  for (const b of buttons) b.onclick = () => change(presets[b.dataset.preset as Preset])
  keys.forEach((k, i) => {
    const input = inputs[i]
    for (const n of options[k])
      input.add(
        new Option(k === 'scale' ? n + '×' : k === 'shadow' ? (n ? n + ' px' : '끄기') : n + '%', String(n)),
      )
    input.onchange = () => change(update(q, k, Number(input.value)), k)
  })
  restore.onclick = () => change(baseline)
  sync()
  return { change, lock: (disabled: boolean) => inputs.forEach((i) => (i.disabled = disabled)) }
}
