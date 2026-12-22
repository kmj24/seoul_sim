import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Box, Pause, Play, RotateCcw, RotateCw, Route, X, MoveDown, Footprints } from 'lucide-react'
import { Header } from '../../components/Header'
import { PhysicsTabs } from './PhysicsTabs'
import { initPhysics } from '../../systems/physics/physics'
import { lanes } from './course'
import { startCourse, emptyReport, type CourseSettings } from './courseStage'
import '../../components/lab.css'
import '../../systems/movement/walk.css'
import './course.css'

export default function CourseLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null),
    help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof startCourse> | null>(null)
  const [m, show] = useState(emptyReport)
  const [paused, pause] = useState(false)
  const [guide, open] = useState(false)
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading')
  const [attempt, retry] = useState(0)
  const s = m.settings
  const loading = status !== 'ready'
  // 좁은 화면에서는 실행 버튼이 캔버스 아래에 있으므로 코스를 다시 보여 준다.
  function begin(action: 'walk' | 'drop' | 'turn') {
    const stage = host.current
    if (!stage || !lab.current) return
    stage.scrollIntoView({ block: 'nearest' })
    stage.querySelector('canvas')?.focus({ preventScroll: true })
    lab.current[action]()
  }
  const set = (changes: Partial<CourseSettings>) => lab.current?.configure(changes)
  useLayoutEffect(() => {
    let cancelled = false
    initPhysics()
      .then(() => {
        if (cancelled) return
        lab.current = startCourse(renderer, host.current!, show)
        setStatus('ready')
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error)
          setStatus('failed')
        }
      })
    return () => {
      cancelled = true
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer, attempt])
  useLayoutEffect(() => lab.current?.pause(paused || guide), [paused, guide, status])
  return (
    <>
      <Header
        phase={3}
        onHelp={() => {
          open(true)
          help.current?.showModal()
        }}
      />
      <main className="wrap pilot course">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 03 <span>/</span> PHYSICS
            </div>
            <h1>경사와 가림</h1>
          </div>
          <div className="actions">
            <button
              disabled={loading}
              onClick={() => {
                lab.current?.reset()
                pause(false)
              }}
            >
              <RotateCcw />
              초기화
            </button>
            <button disabled={loading} onClick={() => pause(!paused)}>
              {paused ? (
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
        <PhysicsTabs course />
        <div className="lab-grid">
          <section className="lab-stage" aria-label="장애물 코스">
            <div className="lab-canvas walk" ref={host} />
            {loading ? (
              <div className="lab-hidden">
                {status === 'failed' ? (
                  <>
                    <p>보행 장면을 시작할 수 없습니다.</p>
                    <button
                      onClick={() => {
                        setStatus('loading')
                        retry(attempt + 1)
                      }}
                    >
                      다시 시도
                    </button>
                  </>
                ) : (
                  '물리 엔진 준비 중…'
                )}
              </div>
            ) : (
              <>
                <span className="walk-tip">
                  <Footprints />
                  {paused ? '일시정지' : m.grounded ? '접지' : '공중'} · {m.height.toFixed(2)} m
                </span>
                <button className="lock" aria-pressed={s.debug} onClick={() => set({ debug: !s.debug })}>
                  <Box />
                  충돌면 표시
                </button>
                <div className="walk-pad">
                  {(['W', 'A', 'S', 'D'] as const).map((k) => (
                    <button
                      key={k}
                      disabled={paused}
                      aria-pressed={m.keys.includes(k)}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId)
                        lab.current?.press(e.pointerId, k)
                      }}
                      onLostPointerCapture={(e) => lab.current?.press(e.pointerId)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <button className="leap" disabled={paused} onClick={() => lab.current?.jump()}>
                  점프 <kbd>Space</kbd>
                </button>
                {m.recoveries > 0 && <span className="recovered">안전 복귀 {m.recoveries}회</span>}
              </>
            )}
          </section>
          <aside className="lab-panel">
            <div className="course-group">
              <h2>
                <Route />
                출발 지점
              </h2>
              <div className="adjust">
                <div>
                  {lanes.map((lane, i) => (
                    <button
                      key={lane.name}
                      disabled={loading}
                      aria-pressed={s.lane === i}
                      onClick={() => set({ lane: i })}
                    >
                      <i style={{ backgroundColor: '#' + lane.color.toString(16) }} />
                      {lane.name}
                    </button>
                  ))}
                </div>
                <div>
                  {[1, -1].map((side) => (
                    <button
                      key={side}
                      disabled={loading}
                      aria-pressed={s.side === side}
                      onClick={() => set({ side })}
                    >
                      {side === 1 ? '남쪽 출발' : '북쪽 출발'}
                    </button>
                  ))}
                </div>
              </div>
              <button className="turn" disabled={paused || loading} onClick={() => begin('walk')}>
                <Footprints />
                {m.running ? '걷기 중단' : '자동으로 걷기'}
              </button>
            </div>
            <div className="adjust">
              <label htmlFor="max-step">
                허용 턱 높이<output>{Math.round(s.step * 100)} cm</output>
              </label>
              <input
                id="max-step"
                aria-label="허용 턱 높이"
                type="range"
                disabled={!s.auto || loading}
                min="20"
                max="60"
                step="5"
                value={Math.round(s.step * 100)}
                onChange={(e) => set({ step: Number(e.target.value) / 100 })}
              />
              <div>
                <button disabled={loading} aria-pressed={s.auto} onClick={() => set({ auto: true })}>
                  자동 넘기기
                </button>
                <button disabled={loading} aria-pressed={!s.auto} onClick={() => set({ auto: false })}>
                  끄기
                </button>
              </div>
            </div>
            <div className="adjust course-cam">
              <strong>카메라 가림 검사</strong>
              <div>
                <button disabled={loading} aria-pressed={s.ball} onClick={() => set({ ball: true })}>
                  구체 · 22cm
                </button>
                <button disabled={loading} aria-pressed={!s.ball} onClick={() => set({ ball: false })}>
                  광선
                </button>
              </div>
              <div>
                <button disabled={loading || paused || m.turning} onClick={() => begin('turn')}>
                  <RotateCw />
                  {m.turning ? '회전 중' : '360° 회전'}
                </button>
                <button disabled={loading || paused || !m.grounded} onClick={() => begin('drop')}>
                  <MoveDown />
                  낙하 실험
                </button>
              </div>
            </div>
          </aside>
          <div className="readings">
            <div>
              <strong>접촉면</strong>
              <b data-testid="surface">
                {m.contact} · {m.slope}°
              </b>
              <small>수평면 기준</small>
            </div>
            <div>
              <strong>카메라 거리</strong>
              <b>{m.distance.toFixed(2)} m</b>
              <small>방위 {m.angle}°</small>
            </div>
            <div>
              <strong>가림 물체</strong>
              <b>{m.hit}</b>
              <small>
                접촉 거리 {m.contactDistance === null ? '—' : m.contactDistance.toFixed(2) + ' m'}
              </small>
            </div>
            <div>
              <strong>물리 스텝</strong>
              <b>{m.steps.toLocaleString()}회</b>
              <small>버린 시간 {m.dropped.toFixed(2)}초</small>
            </div>
          </div>
        </div>
        <div className="study">
          <section>
            <h2>01　직접 걷기</h2>
            <p>
              WASD나 화면 키로 움직이고 드래그로 방향을 바꾸세요. 휠로 거리를 조절합니다. 주황 경계
              밖으로 떨어지면 마지막 안전 지점으로 돌아옵니다.
            </p>
          </section>
          <section>
            <h2>02　38cm 턱 넘기</h2>
            <p>
              턱을 선택하고 허용 높이를 35cm와 45cm로 바꿔 각각 자동으로 걸어 보세요. 자동 걷기는 선택한
              출발 지점에서 다시 시작합니다.
            </p>
          </section>
          <section>
            <h2>03　벽 앞에서 회전</h2>
            <p>
              벽까지 자동으로 걸은 뒤 충돌면 표시를 켜고 360° 회전하세요. 빨간 화살표는 접촉면의 수직
              방향이고, 금색은 시야를 가린 물체입니다.
            </p>
          </section>
        </div>
      </main>
      <dialog ref={help} aria-label="장애물 보행 안내" onClose={() => open(false)}>
        <article>
          <div className="phase">
            PHASE 03 · L06
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>캐릭터와 카메라의 충돌</h2>
          <ol>
            {[
              '경사로에서 자동으로 걷기를 누르세요. 오르막에서 발 높이가 늘어나는 동안에도 접지로 표시됩니다. 반대편에서도 시도해 보세요.',
              '벽과 난간에서는 앞으로 가는 움직임이 막힙니다. W와 D를 함께 눌러 옆으로 미끄러지거나 Space로 점프해 보세요.',
              '벽 앞에서 카메라를 돌리면 시야를 가리는 물체가 가까울수록 카메라가 당겨집니다. 아주 가까워지면 캐릭터를 잠시 숨깁니다. 광선은 폭이 없어 모서리를 놓칠 수 있습니다.',
              '낙하 실험은 외곽 상공으로 이동합니다. 발이 지면 아래 3m를 지나면 마지막으로 안전했던 평지에 복귀합니다.',
            ].map((v, i) => (
              <li key={v}>
                <span>{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
        </article>
      </dialog>
    </>
  )
}
