import * as T from 'three'
import { map, stops, center, width, depth } from './geography'

export function overview(overhead = false) {
  return { ...center, overhead, y: 0.48, angle: overhead ? 0 : 0.72, zoom: 1, stop: -1 }
}
export type View = ReturnType<typeof overview>
export function focus(index: number): View {
  if (index < 0) return overview()
  const place = stops[index]
  return {
    ...overview(),
    x: place.x,
    z: place.z,
    y: place.height / 2 + 0.2,
    angle: index === 5 || index >= 9 ? 1.31 : 0.63,
    zoom: place.zoom,
    stop: index,
  }
}

// 장면 A/B를 바꿔도 유지할 관찰 위치. CSS 좌표를 지면 위의 이동량으로 환산한다.
export class MapView {
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
  value = overview()
  private aspect = 1
  private get pitch() {
    return this.value.overhead ? Math.PI / 2 : 0.61
  }
  private readonly pins: HTMLElement[]
  private readonly indicator?: HTMLElement | null
  constructor(private host: HTMLElement) {
    this.pins = Array.from(host.parentElement?.querySelectorAll<HTMLElement>('[data-stop]') ?? [])
    this.indicator = host.parentElement?.querySelector<HTMLElement>('[data-zoom]')
    // 북단을 교량 중심보다 먼저 표시한다.
    this.pins.sort((a, b) => Number(a.dataset.stop === '5') - Number(b.dataset.stop === '5'))
    this.apply()
  }
  resize(aspect: number) {
    this.aspect = aspect
    this.apply()
  }
  jump(index: number) {
    this.value = focus(index)
    this.apply()
  }
  toggleProjection() {
    const overhead = !this.value.overhead
    this.value = { ...this.value, overhead, angle: overhead ? 0 : focus(this.value.stop).angle }
    this.apply()
  }
  zoom(factor: number) {
    this.value.zoom = T.MathUtils.clamp(this.value.zoom * factor, 1, 12)
    if (this.value.zoom === 1) {
      this.value = overview(this.value.overhead)
    }
    this.apply()
  }
  drag(start: View, dx: number, dy: number, h: number, rotate: boolean) {
    const { angle } = start
    const [left, far, right, near] = map.bounds
    if (rotate) {
      this.value = { ...start, angle: angle - dx * 0.008 }
    } else {
      const unit = (2 * this.camera.top) / h
      const horizontal = dx * unit,
        depth = (dy * unit) / Math.sin(this.pitch)
      this.value = {
        ...start,
        stop: -2,
        x: T.MathUtils.clamp(
          start.x - horizontal * Math.cos(angle) - depth * Math.sin(angle),
          left,
          right,
        ),
        z: T.MathUtils.clamp(
          start.z + horizontal * Math.sin(angle) - depth * Math.cos(angle),
          far,
          near,
        ),
      }
    }
    this.apply()
  }
  private apply() {
    const { angle, x, y, z, zoom, stop } = this.value,
      c = this.camera
    // 지면 네 모서리를 화면 축으로 투영한다. 세로 투영 길이는 카메라 고도각에 따라 짧아진다.
    const sin = Math.abs(Math.sin(angle)),
      cos = Math.abs(Math.cos(angle))
    const halfX = (width * cos + depth * sin) / 2
    const halfY = ((width * sin + depth * cos) * Math.sin(this.pitch)) / 2
    const half = Math.max(halfY + 1.6, (halfX + 2.3) / this.aspect) / zoom
    c.top = half
    c.bottom = -half
    c.right = half * this.aspect
    c.left = -c.right
    const distance = 90 * Math.cos(this.pitch)
    c.position.set(
      x + distance * Math.sin(angle),
      y + 90 * Math.sin(this.pitch),
      z + distance * Math.cos(angle),
    )
    // 수직 시점에서는 시선과 기본 위쪽 벡터가 평행하므로 지면 방향을 기준으로 삼는다.
    c.up.set(
      -Math.sin(angle) * Math.sin(this.pitch),
      Math.cos(this.pitch),
      -Math.cos(angle) * Math.sin(this.pitch),
    )
    c.lookAt(x, y, z)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    if (this.indicator) this.indicator.textContent = zoom.toFixed(1) + '×'
    // React는 지명과 버튼을 생성하고 카메라가 바뀔 때만 라벨 좌표를 갱신한다.
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    const occupied: { x: number; y: number; r: number }[] = []
    // 확대·회전하면 지명 간격이 달라진다. 지명 배치만 생략하고 이동 버튼은 유지한다.
    for (const pin of this.pins) {
      const index = Number(pin.dataset.stop),
        p = stops[index]
      const v = new T.Vector3(p.x, p.height, p.z).project(c)
      const show = stop < 0 ? [0, 2, 5, 6, 7, 8].includes(index) : stop === index
      pin.dataset.focused = String(stop === index)
      const px = ((1 + v.x) * w) / 2,
        py = ((1 - v.y) * h) / 2
      const r = p.name.length * 6 + 9
      const labelY = py + (index === 6 && stop < 0 ? 33 : -33)
      const overlaps = occupied.some(
        (a) => Math.abs(px - a.x) < r + a.r + 3 && Math.abs(labelY - a.y) < 31,
      )
      pin.hidden =
        !show || overlaps || px < r || px > w - r || labelY < 14 || labelY > h - 14 || py < 0 || py > h
      if (!pin.hidden) occupied.push({ x: px, y: labelY, r })
      pin.style.left = (v.x + 1) * 50 + '%'
      pin.style.top = (1 - v.y) * 50 + '%'
    }
  }
}
