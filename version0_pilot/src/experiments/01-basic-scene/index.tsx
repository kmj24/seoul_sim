import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Axis3D,
  Box,
  Camera,
  ChevronRight,
  Focus,
  Globe,
  Monitor,
  Move,
  RotateCcw,
  Rotate3D,
  Scan,
  SlidersHorizontal,
  X,
  Grid2x2,
  FlipHorizontal2,
  Download,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { coordinates, defaults, type Settings } from './projection'
import { makeProjectionScene, type Reading } from './scene'
import { captureImage } from './record'
import '../../components/lab.css'

const lessons = [
  [
    '부모 회전',
    '부모를 0°에서 90°로 돌려 보세요.',
    'CSS에서 부모에 transform을 적용해도 자식의 left 값은 그대로입니다. 여기서도 자식은 부모의 +X 방향 2m에 있습니다. 부모가 Y축을 중심으로 90° 돌면 이 방향은 월드의 −Z가 됩니다.',
  ],
  [
    '카메라 화각',
    '같은 위치에서 35°와 90°를 비교하세요.',
    '화각은 렌즈가 위아래로 담는 각도입니다. 화각이 넓어지면 같은 화면에 더 넓은 범위가 들어와 큐브가 작게 보입니다. 로컬, 월드, 카메라 좌표 중 변한 값이 있나요?',
  ],
  [
    '렌더 배율',
    '1×와 2×에서 버퍼 크기와 화면 좌표를 비교하세요.',
    '배율이 2배면 가로와 세로에 각각 2배의 픽셀을 그립니다. HTML 이름표는 CSS 크기로 위치를 계산합니다. 버퍼의 크기를 사용하면 어떻게 될까요?',
  ],
]
const placement = ({ x, y }: { x: number; y: number }) => ({ left: x, top: y })
function Readings({ data: d }: { data: Reading }) {
  const items = [
    [Box, '로컬', 'local', coordinates(d.local), '부모 기준 · m'],
    [Globe, '월드', 'world', coordinates(d.world), '원점 기준 · m'],
    [Camera, '카메라', 'camera', coordinates(d.view), '카메라 기준 · m'],
    [
      Monitor,
      '화면',
      'screen',
      d.css ? d.css.x.toFixed(1) + ', ' + d.css.y.toFixed(1) : d.view.z >= 0 ? '카메라 뒤' : '화면 밖',
      '좌측 상단 기준 · px',
    ],
  ] as const
  return (
    <section className="readings" aria-label="큐브 중심 좌표">
      {items.map(([Icon, title, id, value, desc]) => (
        <div key={id}>
          <strong>
            <Icon />
            {title}
          </strong>
          <b data-testid={id}>{value}</b>
          <small>{desc}</small>
          {id !== 'screen' && <ChevronRight />}
        </div>
      ))}
    </section>
  )
}

export default function BasicScene({ renderer }: { renderer: WebGLRenderer }) {
  const [s, set] = useState(defaults)
  const patch = (changes: Partial<Settings>) => set((prev) => ({ ...prev, ...changes }))
  const host = useRef<HTMLDivElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const engine = useRef<ReturnType<typeof makeProjectionScene> | null>(null)
  const drag = useRef<{ x: number; y: number; angle: number; pitch: number; id: number } | null>(null)
  const [size, resize] = useState({ width: 0, height: 0 })
  const [d, report] = useState<Reading>()
  useLayoutEffect(() => {
    const box = host.current!
    const scene = makeProjectionScene()
    engine.current = scene
    const canvas = renderer.domElement
    canvas.setAttribute('aria-label', '좌표 실험 3D 화면')
    box.append(canvas)
    const measure = () => resize({ width: box.clientWidth, height: box.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    measure()
    canvas.addEventListener('webglcontextrestored', measure)
    return () => {
      observer.disconnect()
      canvas.removeEventListener('webglcontextrestored', measure)
      scene.dispose()
      canvas.remove()
      engine.current = null
    }
  }, [renderer])
  useLayoutEffect(() => {
    if (size.width && size.height) renderer.setDrawingBufferSize(size.width, size.height, s.scale)
  }, [renderer, size, s.scale])
  // 정지된 장면은 조작과 크기 변경 때만 다시 그린다.
  useLayoutEffect(() => {
    if (size.width && size.height) report(engine.current!.draw(renderer, s, size))
  }, [renderer, s, size])

  const preview = useRef<HTMLDialogElement>(null)
  const [picture, setPicture] = useState<ReturnType<typeof captureImage>>()
  function save() {
    if (!d) return
    engine.current!.draw(renderer, s, size)
    setPicture(captureImage(renderer.domElement, s, d))
    preview.current?.showModal()
  }
  function slider(key: 'rotation' | 'fov', label: string, min: number, max: number, choices: number[]) {
    return (
      <div className="adjust">
        <label htmlFor={key}>
          {label} <output>{s[key]}°</output>
        </label>
        <input
          id={key}
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={s[key]}
          onChange={(e) => patch({ [key]: +e.target.value })}
        />
        <div>
          {choices.map((n) => (
            <button
              key={n}
              aria-label={label + ' ' + n + '°'}
              aria-pressed={s[key] === n}
              onClick={() => patch({ [key]: n })}
            >
              {n}°
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      <Header phase={1} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 01 <span>/</span> 3D BASICS
            </div>
            <h1>좌표와 카메라 투영</h1>
          </div>
          <div className="actions">
            <button onClick={save} disabled={!d}>
              <Download />
              기록 저장
            </button>
            <button onClick={() => set({ ...defaults })}>
              <RotateCcw />
              초기화
            </button>
          </div>
        </div>
        <div className="lab-grid">
          <section className="lab-stage" aria-label="좌표 실험">
            <div
              ref={host}
              className="lab-canvas"
              onPointerDown={(e) => {
                if (!e.isPrimary || s.behind) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = {
                  x: e.clientX,
                  y: e.clientY,
                  angle: s.yaw,
                  pitch: s.pitch,
                  id: e.pointerId,
                }
              }}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerMove={(e) => {
                const v = drag.current
                if (!v || v.id !== e.pointerId || !e.buttons) return
                patch({
                  yaw: Math.round(v.angle - (e.clientX - v.x) * 0.45),
                  pitch: Math.round(Math.min(70, Math.max(14, v.pitch + (e.clientY - v.y) * 0.3))),
                })
              }}
            />
            <div className="lab-overlay" aria-hidden>
              {s.axes &&
                d?.labels.map(
                  ({ name, point }) =>
                    point && (
                      <span key={name} style={placement(point)} className={'axis axis-' + name}>
                        {name}
                      </span>
                    ),
                )}
              {d?.origin && (!d.css || Math.abs(d.css.x - d.origin.x) > 54 || d.css.y < d.origin.y) && (
                <span className="hub-name" style={placement(d.origin)}>
                  부모
                </span>
              )}
              {d?.css && (
                <span data-testid="cube-label" className="pin-cube" style={placement(d.css)}>
                  <b>자식 큐브</b>
                </span>
              )}
            </div>
            <div className="lab-tools">
              <button aria-pressed={s.axes} onClick={() => patch({ axes: !s.axes })}>
                <Axis3D />축
              </button>
              <button aria-pressed={s.wire} onClick={() => patch({ wire: !s.wire })}>
                <Grid2x2 />
                와이어프레임
              </button>
              <button aria-pressed={s.behind} onClick={() => patch({ behind: !s.behind })}>
                <FlipHorizontal2 />
                {s.behind ? '정면 보기' : '뒤돌기'}
              </button>
            </div>
            {d && !d.css && (
              <div className="lab-hidden">
                <Camera />
                <b>{d.view.z >= 0 ? '큐브가 카메라 뒤에 있습니다' : '큐브 중심이 화면 밖에 있습니다'}</b>
                <p>이름표를 숨겼습니다.</p>
                <button
                  onClick={() =>
                    patch({ behind: false, yaw: defaults.yaw, pitch: defaults.pitch, fov: defaults.fov })
                  }
                >
                  시점 복원
                </button>
              </div>
            )}
            <div className="lab-status">
              <span>
                <Move />
                드래그로 시점 회전
              </span>
              <span>1칸 = 1m · 그리기 {d?.calls ?? 0}회</span>
            </div>
          </section>
          <section className="lab-panel">
            <h2>
              <SlidersHorizontal />
              실험 설정
            </h2>
            {slider('rotation', '부모 Y축 회전', 0, 360, [0, 90, 180, 270])}
            {slider('fov', '세로 화각', 35, 100, [35, 45, 90, 100])}
            <div className="adjust scale">
              <strong>렌더 배율</strong>
              <div>
                {[1, 2].map((n) => (
                  <button
                    key={n}
                    aria-label={'렌더 배율 ' + n + '배'}
                    onClick={() => patch({ scale: n })}
                    aria-pressed={s.scale === n}
                  >
                    {n}×
                  </button>
                ))}
              </div>
              <p>
                CSS{' '}
                <b data-testid="css-size">
                  {size.width} × {size.height}
                </b>
              </p>
              <p>
                버퍼{' '}
                <b data-testid="buffer-size">
                  {d?.bufferWidth} × {d?.bufferHeight}
                </b>
              </p>
            </div>
          </section>
          {d && <Readings data={d} />}
        </div>
        <div className="noteTitle">
          <h2>직접 비교하기</h2>
          <span>03</span>
        </div>
        <div className="study">
          {lessons.map(([title, question, description], i) => {
            const Icon = [Rotate3D, Focus, Scan][i]
            return (
              <section key={title}>
                <h2>
                  <Icon />
                  {title}
                </h2>
                <p>{question}</p>
                <details>
                  <summary>원리 확인</summary>
                  <p>{description}</p>
                </details>
              </section>
            )
          })}
        </div>
      </main>
      <dialog
        ref={preview}
        className="capture"
        aria-label="실험 기록"
        onClose={() => setPicture(undefined)}
      >
        <article>
          <div className="phase">
            실험 기록
            <button aria-label="닫기" onClick={() => preview.current?.close()}>
              <X />
            </button>
          </div>
          {picture && (
            <>
              <img src={picture.url} alt="실험 장면과 측정값" />
              <a href={picture.url} download={picture.name}>
                <Download /> PNG 저장
              </a>
            </>
          )}
        </article>
      </dialog>
      <dialog ref={help} aria-labelledby="basic-guide">
        <article>
          <div className="phase">
            PHASE 01
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2 id="basic-guide">큐브 중심이 화면에 찍히기까지</h2>
          <ol>
            {[
              '큐브 자체의 중심은 (0, 0, 0)입니다. 부모 기준으로는 X축 2m, Y축 0.6m에 놓여 있습니다.',
              '부모를 90° 회전한 후 로컬과 월드 좌표를 비교하세요. 파란 원은 큐브가 지나갈 경로입니다.',
              '드래그로 관찰 위치를 바꾸세요. 카메라 앞은 −Z입니다. 뒤돌면 Z가 양수가 되어 이름표가 사라집니다.',
              '화각과 배율을 따로 바꿔 보세요. 기록 저장을 누르면 현재 장면과 수치가 PNG로 표시됩니다.',
            ].map((text, i) => (
              <li key={text}>
                <span>{i + 1}</span>
                {text}
              </li>
            ))}
          </ol>
          <p>투영 후 정규화 좌표(NDC) · {d?.ndc ? coordinates(d.ndc) : '카메라 뒤'}</p>
          <code>
            x = (nx + 1) × width / 2<br />y = (1 − ny) × height / 2
          </code>
        </article>
      </dialog>
    </>
  )
}
