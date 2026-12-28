// 장면은 시간을 소비하고, 앱만 다음 화면 갱신을 예약한다.
export class FrameLoop {
  private ticket: number | null = null
  private previous: number | null = null
  private static readonly live = new Set<FrameLoop>()

  constructor(private readonly render: (seconds: number, now: number) => void) {}

  static get count() {
    return this.live.size
  }
  get running() {
    return this.ticket !== null
  }

  start() {
    if (this.running) return
    this.previous = null
    this.ticket = requestAnimationFrame(this.tick)
    FrameLoop.live.add(this)
  }

  stop() {
    if (this.ticket !== null) cancelAnimationFrame(this.ticket)
    this.ticket = null
    this.previous = null
    FrameLoop.live.delete(this)
  }

  private tick = (now: number) => {
    const seconds = this.previous === null ? 0 : Math.max(0, (now - this.previous) / 1000)
    this.previous = now
    this.ticket = requestAnimationFrame(this.tick)
    this.render(seconds, now)
  }
}
