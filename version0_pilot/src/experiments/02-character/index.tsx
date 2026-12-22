import { useLayoutEffect, useRef, useState, useMemo } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Camera,
  RotateCcw,
  X,
  Timer,
  Pause,
  Play,
  MousePointer2,
  RotateCw,
  ArrowUp,
  Move3D,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { emptyReading, settings, startField } from './field'
import { compare } from '../../systems/movement/movement'
import { compareTracking } from '../../systems/movement/follow'
import '../../components/lab.css'
import '../../systems/movement/walk.css'

export default function Character({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const lab = useRef<ReturnType<typeof startField> | null>(null)
  const set = (changes: Partial<ReturnType<typeof settings>>) => lab.current?.configure(changes)
  const [m, show] = useState(emptyReading)
  const s = m.config
  const tracking = useMemo(() => compareTracking(s.rate), [s.rate])
  const [pause, stop] = useState(false)
  const pauseBefore = useRef(false)
  const help = useRef<HTMLDialogElement>(null)
  const rows = useMemo(() => compare(s.speed, 0), [s.speed])
  useLayoutEffect(() => {
    const field = startField(renderer, host.current!, show)
    lab.current = field
    return () => {
      field.dispose()
      lab.current = null
    }
  }, [renderer])
  useLayoutEffect(() => {
    lab.current?.pause(pause)
  }, [pause])
  function reset() {
    lab.current?.reset()
    stop(false)
  }
  function slider(
    key: 'yaw' | 'pitch' | 'radius' | 'rate' | 'fov' | 'speed',
    name: string,
    unit: string,
    min: number,
    max: number,
    step = 1,
  ) {
    return (
      <div className="adjust">
        <label htmlFor={key}>
          {name}
          <output>
            {key === 'radius' ? s[key].toFixed(1) : Math.round(s[key] * 10) / 10}
            {unit}
          </output>
        </label>
        <input
          id={key}
          aria-label={name}
          type="range"
          min={min}
          max={max}
          step={step}
          value={s[key]}
          onChange={(e) => set({ [key]: +e.target.value })}
        />
      </div>
    )
  }
  return (
    <>
      <Header
        phase={2}
        onHelp={() => {
          pauseBefore.current = pause
          stop(true)
          help.current?.showModal()
        }}
      />
      <main className="wrap pilot follow-lab">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 02 <span>/</span> FOLLOW CAMERA
            </div>
            <h1>3인칭 추적 카메라</h1>
          </div>
          <div className="actions">
            <button onClick={reset}>
              <RotateCcw />
              초기화
            </button>
            <button onClick={() => stop(!pause)}>
              {pause ? (
                <>
                  <Play />
                  재생
                </>
              ) : (
                <>
                  <Pause />
                  일시정지
                </>
              )}
            </button>
          </div>
        </div>
        <div className="lab-grid">
          <section className="lab-stage">
            <div className="lab-canvas walk" ref={host} />
            <div className="walk-tip">
              <Move3D />
              {m.mode === 'locked'
                ? '마우스 회전 · Esc 해제'
                : m.mode === 'fallback'
                  ? '고정 불가 · 드래그로 회전'
                  : '드래그 회전 · 휠 줌'}
            </div>
            <button
              disabled={pause}
              className="lock"
              aria-pressed={m.mode === 'locked'}
              onClick={() => lab.current?.toggleLock()}
            >
              <MousePointer2 />
              {m.mode === 'locked' ? '고정 해제' : '마우스 고정'}
            </button>
            <span className="reticle" aria-hidden="true" />
            <div className="walk-pad">
              {(['W', 'A', 'S', 'D'] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={m.keys.includes(k)}
                  disabled={pause}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    lab.current?.press(e.pointerId, k)
                  }}
                  onLostPointerCapture={(e) => lab.current?.press(e.pointerId)}
                  onPointerUp={(e) => lab.current?.press(e.pointerId)}
                  onPointerCancel={(e) => lab.current?.press(e.pointerId)}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') lab.current?.press(-1, k)
                  }}
                  onKeyUp={() => lab.current?.press(-1)}
                  onBlur={() => lab.current?.press(-1)}
                >
                  {k}
                </button>
              ))}
            </div>
            {pause && (
              <div className="lab-hidden">
                <button onClick={() => stop(false)}>
                  <Play />
                  재생
                </button>
              </div>
            )}
            <button
              className="leap"
              disabled={pause}
              onKeyDown={(e) => {
                if (e.repeat) e.preventDefault()
              }}
              onClick={() => lab.current?.jump()}
            >
              <ArrowUp />
              점프 <kbd>Space</kbd>
            </button>
          </section>
          <section className="lab-panel">
            <h2>
              <Camera />
              카메라 설정
            </h2>
            <div className="orbit-fields">
              {slider('yaw', '수평 회전', '°', 0, 360)}
              {slider('pitch', '상하 회전', '°', -5, 70)}
              {slider('radius', '추적 거리', ' m', 1, 10, 0.1)}
              {slider('fov', '세로 화각', '°', 35, 90)}
            </div>
            <div className="adjust follow-mode">
              {slider('rate', '추적 반응', ' /s', 4, 24)}
              <div className="modes">
                {[true, false].map((timed) => (
                  <button
                    key={String(timed)}
                    aria-pressed={s.timed === timed}
                    onClick={() => set({ timed })}
                  >
                    {timed ? '시간 기반' : '고정 비율'}
                  </button>
                ))}
              </div>
            </div>
            <button className="turn" onClick={() => lab.current?.turn()} disabled={pause || m.measuring}>
              <RotateCw />
              {m.measuring ? '측정 중…' : '90° 회전 측정'}
            </button>
          </section>
          <section className="readings">
            <div>
              <strong>현재 방향</strong>
              <b data-testid="rig-yaw">{(Math.round(m.yaw * 10) / 10) % 360}°</b>
              <small>목표 {(Math.round(s.yaw * 10) / 10) % 360}°</small>
            </div>
            <div>
              <strong>회전 오차</strong>
              <b data-testid="angle-error">{m.error.toFixed(1)}°</b>
              <small>목표와의 차이</small>
            </div>
            <div>
              <strong>추적 지연</strong>
              <b>{m.lag.toFixed(2)} m</b>
              <small>피벗의 위치 오차</small>
            </div>
            <div>
              <strong>90° 안정 시간</strong>
              <b data-testid="turn-time">
                {m.measuring ? '측정 중' : m.settledMs === null ? '—' : m.settledMs + ' ms'}
              </b>
              <small>오차 1° 이내</small>
            </div>
          </section>
        </div>
        <section className="study-run walk-control">
          <h2>
            <Move3D />
            이동과 표시
          </h2>
          <div className="walk-settings">
            {slider('speed', '이동 속도', ' m/s', 1, 10)}
            <div className="adjust">
              <strong>카메라 방향</strong>
              <div>
                {[0, 90, 180, 270].map((yaw) => (
                  <button key={yaw} aria-pressed={s.yaw === yaw} onClick={() => set({ yaw })}>
                    {yaw}°
                  </button>
                ))}
              </div>
            </div>
            <div className="adjust">
              <strong>표시 제한</strong>
              <div>
                {[30, 60, 0].map((limit) => (
                  <button key={limit} aria-pressed={s.limit === limit} onClick={() => set({ limit })}>
                    {limit ? limit + ' Hz' : '없음'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="walk-stats">
            <span>
              이동 거리 <b data-testid="walked">{m.distance.toFixed(2)} m</b>
            </span>
            <span>
              월드 X, Z{' '}
              <b data-testid="xz">
                {m.x.toFixed(2)}, {m.z.toFixed(2)}
              </b>
            </span>
            <span>
              점프 <b data-testid="jumps">{m.jumps}회</b>
            </span>
            <span>
              표시 간격 <b>{m.ms.toFixed(1)} ms</b>
            </span>
            <span>
              버린 시간 <b>{(1000 * m.dropped).toFixed(1)} ms</b>
            </span>
          </div>
        </section>
        <div className="comparisons">
          <section className="study-run">
            <h2>
              <Camera />
              90° 회전 비교
            </h2>
            <p>
              0°에서 90°로 돌린 뒤 오차가 1° 이하가 될 때까지의 모의 시간입니다. 두 방식은 60Hz에서 같은
              비율로 따라갑니다.
            </p>
            <table>
              <thead>
                <tr>
                  <th>표시 주기</th>
                  <th>시간 기반</th>
                  <th>고정 비율</th>
                </tr>
              </thead>
              <tbody>
                {tracking.map((r) => (
                  <tr key={r.hz}>
                    <td>{r.hz} Hz</td>
                    <td className={s.timed ? 'chosen' : ''}>{r.timed} ms</td>
                    <td className={!s.timed ? 'chosen' : ''}>{r.fixed} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="study-run">
            <h2>
              <Timer />
              10초 이동 비교
            </h2>
            <p>
              방위 0°에서 속도 {s.speed} m/s로 10초간 입력한 모의 결과입니다. 실제 기기 주사율과 무관하며
              설정에 따라 다시 계산합니다.
            </p>
            <table>
              <thead>
                <tr>
                  <th>표시 주기</th>
                  <th>직진 W</th>
                  <th>대각선 W+D</th>
                  <th>최대 오차</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.hz}>
                    <td>{r.hz} Hz</td>
                    <td>{r.straight.toFixed(2)} m</td>
                    <td>{r.diagonal.toFixed(2)} m</td>
                    <td>{r.error.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </main>
      <dialog ref={help} aria-label="이동 실험 안내" onClose={() => stop(pauseBefore.current)}>
        <article>
          <div className="phase">
            PHASE 02
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>어깨 너머로 바라보는 시점</h2>
          <ol>
            {[
              'WASD 또는 화면 키로 이동하세요. 드래그로 좌우와 상하를 돌리고 휠로 거리를 바꿉니다. 마우스 고정을 선택하면 드래그 없이 회전합니다. Esc로 해제하세요.',
              '90° 회전 측정으로 실제 화면에서 걸린 시간을 잽니다. 표시 제한을 30Hz로 바꿔 시간 기반과 고정 비율을 비교하세요. 추적 반응이 클수록 빠르게 따라옵니다.',
              '파란 기둥을 바라보고 추적 거리와 세로 화각을 따로 바꿔 보세요. 거리만 바꾸면 가까운 물체와 먼 물체의 상대 크기도 달라집니다.',
              '화면을 클릭하고 Space를 누르거나 점프 버튼을 누르세요. 착지하기 전의 추가 입력은 무시합니다. 한 칸은 1m입니다.',
            ].map((v, i) => (
              <li key={v}>
                <span>{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
          <p>
            이 장면은 이동을 측정하는 평면입니다. 초록 표식은 10m 간격으로 배치했고 충돌은 P3에서
            다룹니다.
          </p>
        </article>
      </dialog>
    </>
  )
}
