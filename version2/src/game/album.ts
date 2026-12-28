export type Photo = { blob: Blob; takenAt: number; width: number; height: number }
export type PhotoStore = {
  read(): Promise<Photo | null>
  write(photo: Photo): Promise<void>
}

const maxEdge = 1920

export function isPhoto(value: unknown): value is Photo {
  const p = value as Photo | null
  return (
    !!p &&
    p.blob instanceof Blob &&
    p.blob.type === 'image/jpeg' &&
    p.blob.size > 0 &&
    Number.isSafeInteger(p.takenAt) &&
    p.takenAt > 0 &&
    Number.isFinite(new Date(p.takenAt).getTime()) &&
    [p.width, p.height].every((n) => Number.isInteger(n) && n > 0 && n <= maxEdge)
  )
}

// WebGL의 그리기 버퍼가 비워지기 전에 같은 작업에서 복사한다. DOM은 사진에 들어가지 않는다.
export function captureFrame(source: HTMLCanvasElement): Promise<Photo> {
  if (!source.width || !source.height) throw Error('화면 크기 오류')
  const takenAt = Date.now()
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height))
  const frame = document.createElement('canvas')
  frame.width = Math.max(1, Math.round(source.width * scale))
  frame.height = Math.max(1, Math.round(source.height * scale))
  const ctx = frame.getContext('2d')
  if (!ctx) throw Error('사진 캔버스를 준비할 수 없습니다.')
  ctx.drawImage(source, 0, 0, frame.width, frame.height)
  return new Promise((resolve, reject) => {
    // Chrome은 프레임 사이의 여유 시간에 JPEG를 만든다. 전망에서는 렌더 루프가 멈춰 있어
    // 그대로 두면 변환이 몇 초 늦어질 수 있으므로, 끝날 때까지만 빈 프레임을 요청한다.
    let tick = requestAnimationFrame(function wake() {
      tick = requestAnimationFrame(wake)
    })
    frame.toBlob(
      (blob) => {
        cancelAnimationFrame(tick)
        const photo = { blob, takenAt, width: frame.width, height: frame.height }
        if (isPhoto(photo)) resolve(photo)
        else reject(Error('사진 인코딩 실패'))
      },
      'image/jpeg',
      0.92,
    )
  })
}

export type Status =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'capturing'
  | 'saving'
  | 'saved'
  | 'temporary'
  | 'readError'
  | 'captureError'
type Snapshot = { photo: Photo | null; status: Status; conflict?: boolean }

// 전망과 앨범이 같은 인스턴스를 구독한다. 창을 닫아도 진행 중인 쓰기는 끝까지 처리한다.
export class WalkAlbum {
  private state: Snapshot = { photo: null, status: 'idle' }
  private listeners = new Set<() => void>()
  constructor(
    private store: PhotoStore,
    private capture: () => Promise<Photo>,
  ) {}

  snapshot = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private update(status: Status, photo = this.state.photo, conflict = false) {
    this.state = conflict ? { status, photo, conflict } : { status, photo }
    for (const listener of this.listeners) listener()
  }

  async load() {
    if (this.state.status !== 'idle' && this.state.status !== 'readError') return
    this.update('loading')
    try {
      this.update('ready', await this.store.read())
    } catch {
      this.update('readError')
    }
  }

  async shoot() {
    if (this.busy) return
    const previous = this.state.status
    this.update('capturing')
    try {
      const photo = await this.capture()
      await this.persist(photo)
    } catch {
      this.update(previous === 'temporary' ? 'temporary' : 'captureError')
    }
  }

  get busy() {
    return ['loading', 'capturing', 'saving'].includes(this.state.status)
  }

  async retry() {
    if (this.state.status === 'temporary' && this.state.photo) await this.persist(this.state.photo)
  }
  private async persist(photo: Photo) {
    this.update('saving', photo)
    try {
      await this.store.write(photo)
      this.update('saved')
    } catch (error) {
      this.update('temporary', photo, error instanceof Error && error.name === 'SaveConflict')
    }
  }
}
