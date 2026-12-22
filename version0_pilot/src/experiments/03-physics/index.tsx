import { PhysicsTabs } from './PhysicsTabs'
import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { ArrowUp, Atom, Box, Pause, Play, RotateCcw, X, SlidersHorizontal } from 'lucide-react'
import { Header } from '../../components/Header'
import { initPhysics, prediction, type JumpWorld } from '../../systems/physics/physics'
import { scale, startStage } from './stage'
import '../../components/lab.css'
import './physics.css'

export default function Physics({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const lab = useRef<ReturnType<typeof startStage> | null>(null)
  const help = useRef<HTMLDialogElement>(null)
  const [m, show] = useState<ReturnType<JumpWorld['snapshot']>>()
  const [paused, pause] = useState(false)
  const [guide, open] = useState(false)
  const [wire, setWire] = useState(false)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useLayoutEffect(() => {
    let cancelled = false
    initPhysics()
      .then(() => {
        // WASM을 기다리는 동안 다른 실험으로 이동한 경우 장면을 만들지 않는다.
        if (!cancelled) lab.current = startStage(renderer, host.current!, show)
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error)
          fail(true)
        }
      })
    return () => {
      cancelled = true
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer, attempt])
  useLayoutEffect(() => lab.current?.pause(paused || guide), [paused, guide, m !== undefined])
  function reset() {
    lab.current?.reset()
    pause(false)
    setWire(false)
  }
  function slider(
    key: 'gravity' | 'speed',
    name: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    values: number[],
  ) {
    if (!m) return
    const change = (value: number) => lab.current?.configure({ ...m.config, [key]: value })
    return (
      <div className="adjust">
        <label htmlFor={key}>
          {name}
          <output>
            {m.config[key].toFixed(1)} {unit}
          </output>
        </label>
        <input
          id={key}
          aria-label={name}
          type="range"
          min={min}
          max={max}
          step={step}
          value={m.config[key]}
          disabled={m.locked}
          onChange={(e) => change(+e.target.value)}
        />
        <div>
          {values.map((v) => (
            <button
              key={v}
              aria-pressed={m.config[key] === v}
              disabled={m.locked}
              onClick={(e) => {
                change(v)
                if (e.detail) host.current?.querySelector('canvas')?.focus({ preventScroll: true })
              }}
            >
              {v} {unit}
            </button>
          ))}
        </div>
      </div>
    )
  }
  const span = m ? scale(m.config) : 1
  const bottom = (y: number) => 20 + (y * 64) / span + '%'
  const theory = m && prediction(m.config)
  return (
    <>
      <Header
        phase={3}
        onHelp={() => {
          open(true)
          help.current?.showModal()
        }}
      />
      <main className="wrap pilot physics">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 03 <span>/</span> PHYSICS
            </div>
            <h1>캡슐과 지면</h1>
          </div>
          <div className="actions">
            <button disabled={!m} onClick={reset}>
              <RotateCcw />
              초기화
            </button>
            <button disabled={!m} onClick={() => pause(!paused)}>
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
        <PhysicsTabs course={false} />
        <div className="lab-grid">
          <section className="lab-stage" aria-label="점프 측정">
            <div className="lab-canvas" ref={host} />
            {failed ? (
              <div className="lab-hidden" role="alert">
                <p>물리 엔진을 시작하지 못했습니다.</p>
                <button
                  onClick={() => {
                    fail(false)
                    retry(attempt + 1)
                  }}
                >
                  다시 시도
                </button>
              </div>
            ) : !m ? (
              <div className="lab-hidden">물리 엔진 준비 중…</div>
            ) : (
              <>
                <div className="lab-tools">
                  <span className="air" data-ground={m.grounded}>
                    <i />
                    {paused ? '일시정지' : m.grounded ? '접지' : m.velocity > 0 ? '상승' : '하강'} ·{' '}
                    {m.height.toFixed(2)} m
                  </span>
                  <button aria-pressed={wire} onClick={() => setWire(lab.current!.toggle())}>
                    <Box />
                    충돌체 표시
                  </button>
                </div>
                <div className="meter" aria-hidden="true">
                  {Array.from({ length: Math.floor(span) + 1 }, (_, y) => y)
                    .filter((y) => span < 7 || y % 2 === 0)
                    .map((y) => (
                      <span key={y} style={{ bottom: bottom(y) }}>
                        {y} m
                      </span>
                    ))}
                  <i style={{ bottom: bottom(m.height) }} />
                </div>
                <div className="predicted" style={{ bottom: bottom(theory!.peak) }}>
                  예상 {theory!.peak.toFixed(2)} m
                </div>
                <button
                  className="launch"
                  disabled={paused || m.locked}
                  onClick={() => lab.current?.jump()}
                >
                  <ArrowUp />
                  점프 <kbd>Space</kbd>
                </button>
              </>
            )}
          </section>
          {m && theory && (
            <>
              <aside className="lab-panel">
                <h2>
                  <SlidersHorizontal />
                  점프 설정
                </h2>
                {slider('gravity', '중력 크기', 'm/s²', 3, 20, 0.1, [9.8, 4.9])}
                {slider('speed', '점프 초속', 'm/s', 2, 8, 0.5, [3, 5, 7])}
                <div className="estimate">
                  <strong>이론값</strong>
                  <p>
                    정점 <b>{theory.peak.toFixed(3)} m</b>
                  </p>
                  <p>
                    착지까지 <b>{theory.seconds.toFixed(3)} 초</b>
                  </p>
                </div>
              </aside>
              <div className="readings">
                <div>
                  <strong>수직 속도</strong>
                  <b>{m.velocity.toFixed(2)} m/s</b>
                  <small data-testid="takeoffs">이륙 {m.jumps}회</small>
                </div>
                <div>
                  <strong>정점 높이</strong>
                  <b data-testid="jump-peak">{m.peak ? m.peak.toFixed(3) + ' m' : '—'}</b>
                  <small>발밑 기준</small>
                </div>
                <div>
                  <strong>{m.grounded ? '착지 시간' : '체공 중'}</strong>
                  <b data-testid="flight-time">{m.seconds ? m.seconds.toFixed(3) + ' 초' : '—'}</b>
                  <small>물리 시간</small>
                </div>
                <div>
                  <strong>물리 스텝</strong>
                  <b>{m.steps.toLocaleString()}회</b>
                  <small>버린 시간 {m.dropped.toFixed(2)}초</small>
                </div>
              </div>
            </>
          )}
        </div>
        {m && (
          <section className="trials">
            <h2>
              <Atom />
              중력별 점프 기록
            </h2>
            <p>
              초속 {m.config.speed.toFixed(1)} m/s에서 중력만 바꿔 점프하세요. 착지하면 최근 결과가 남고,
              초속을 바꾸면 표가 비워집니다.
            </p>
            {Array.from(new Set([9.8, 4.9, ...m.records.keys(), m.config.gravity])).map((g) => {
              const r = m.records.get(g)
              return (
                <div className="trial" key={g}>
                  <strong>{g} m/s²</strong>
                  <div>
                    <i
                      style={{
                        width:
                          (r ? (r.peak / prediction({ ...m.config, gravity: 3 }).peak) * 100 : 0) + '%',
                      }}
                    />
                  </div>
                  <b>{r ? r.peak.toFixed(3) + ' m' : '—'}</b>
                  <b>{r ? r.seconds.toFixed(3) + ' 초' : '—'}</b>
                </div>
              )
            })}
          </section>
        )}
      </main>
      <dialog ref={help} aria-label="물리 실험 안내" onClose={() => open(false)}>
        <article>
          <div className="phase">
            PHASE 03
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>중력을 절반으로 줄이면?</h2>
          <ol>
            {[
              '점프 버튼을 누르거나 장면을 클릭한 뒤 Space를 누르세요. 공중에서 다시 눌러도 착지 전에는 점프할 수 없습니다.',
              '초속 5m/s로 중력 9.8과 4.9에서 각각 점프하고 아래 기록을 비교하세요. 점프 중에는 설정이 고정됩니다.',
              '충돌체 표시를 켜고 공중에서 일시정지해 보세요. 선은 물리 캡슐의 모양입니다. 눈과 허리띠는 충돌에 영향을 주지 않습니다.',
              '정점의 이론값은 초속의 제곱을 중력 크기의 두 배로 나눈 값입니다. Rapier는 1/60초씩 계산하므로 실측값은 조금 다릅니다.',
            ].map((v, i) => (
              <li key={v}>
                <span>{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
          <p>하늘색 눈금 옆의 점은 발 높이입니다. 이 실험에서는 평지에서 수직 점프만 측정합니다.</p>
        </article>
      </dialog>
    </>
  )
}
