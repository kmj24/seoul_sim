import { arrowsFor } from '../../systems/city/district'
import { useRef, useState, useLayoutEffect } from 'react'
import type { WebGLRenderer } from 'three'
import { Pause, Play, RotateCcw, Route, X, Footprints, Waves, Timer, ArrowLeftRight } from 'lucide-react'
import { Header } from '../../components/Header'
import { initPhysics } from '../../systems/physics/physics'
import { CityTabs } from './CityTabs'
import { currentSettings } from '../../systems/city/city'
import { land, lake, lengthOf, measureRoutes, routes, type District, type Result } from '../../systems/city/routes'
import { emptyReport, startWalk, type Report } from '../../systems/city/walkStage'
import '../../components/lab.css'
import '../../systems/movement/walk.css'
import '../../systems/city/walkLab.css'

function MiniMap({ district, m }: { district: District; m: Report }) {
  const selected = routes[m.route]
  // 정해진 동선 안에서는 지도를 고정하고 바깥을 탐색할 때만 플레이어를 따라간다.
  const x = Math.sign(m.x) * Math.max(0, Math.abs(m.x) - 68)
  const z = 42 + Math.sign(m.z - 42) * Math.max(0, Math.abs(m.z - 42) - 50)
  const goal = selected.path[m.back ? selected.path.length - 1 - m.next : m.next]
  return (
    <svg
      className="district-map"
      viewBox={`${x - 91} ${z - 66} 182 132`}
      role="img"
      aria-label="북쪽이 위인 실시간 보행 지도"
    >
      <rect x="-150" y="-150" width="300" height="300" fill="#edf2f7" />
      <path
        d="M-90 -150V150M-30 -150V30M30 -150V83M90 -150V150M-150 -90H150M-150 -30H150M-150 30H150"
        stroke="#dbe4ef"
        strokeWidth="7"
      />
      <rect
        x={lake.left}
        y={lake.near}
        width={lake.right - lake.left}
        height={lake.far - lake.near}
        fill="#87dce6"
      />
      {district.city.buildings.map((b) => (
        <rect
          key={b.id}
          x={b.position.x - b.width / 2}
          y={b.position.z - b.depth / 2}
          width={b.width}
          height={b.depth}
          rx="2"
          fill={b === district.mall ? '#fcd4ab' : b.use === 'tower' ? '#adcafa' : '#c2cfdb'}
        />
      ))}
      {routes.map((r, i) => (
        <polyline
          key={i}
          points={r.path.map((p) => p.join(',')).join(' ')}
          fill="none"
          stroke={r.color}
          opacity={i === m.route ? 1 : 0.35}
          strokeWidth={i === m.route ? 3 : 1.8}
          strokeLinejoin="round"
        />
      ))}
      {!m.free &&
        arrowsFor(m.route, m.back, 22).map(({ x, z, dx, dz }, i) => (
          <path
            key={i}
            transform={`translate(${x} ${z}) rotate(${(Math.atan2(-dx, dz) * 180) / Math.PI})`}
            d="M-2 -1.7L0 1.5L2 -1.7"
            stroke="white"
            strokeWidth="1.45"
            fill="none"
          />
        ))}
      <g fontSize="8" fontWeight="700" textAnchor="middle" fill="#244263">
        <text x="0" y="3">
          타워
        </text>
        <text x={district.mall.position.x} y={district.mall.position.z + 3}>
          몰
        </text>
        <text x="-11" y="65">
          광장
        </text>
        <text x="38" y="104">
          호수
        </text>
      </g>
      {!m.finished && !m.free && (
        <circle
          cx={goal[0]}
          cy={goal[1]}
          r="3.5"
          fill="white"
          stroke={selected.color}
          strokeWidth="1.7"
        />
      )}
      <g transform={`translate(${m.x} ${m.z}) rotate(${-m.yaw})`}>
        <path d="M0 -10 L-4 -4 L4 -4 Z" fill="#163461" />
        <circle r="4.4" fill="#ff7c24" stroke="#fff" strokeWidth="1.6" />
      </g>
    </svg>
  )
}
export default function WalkLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null),
    help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof startWalk> | null>(null)
  const [district] = useState(() => land(currentSettings))
  const [m, show] = useState(emptyReport)
  const [paused, pause] = useState(false),
    [guide, open] = useState(false)
  const [fast, speed] = useState(false),
    [marked, mark] = useState(true)
  const [results, record] = useState<Result[]>([])
  const [status, ready] = useState<'loading' | 'failed' | 'ready'>('loading')
  const [attempt, retry] = useState(0)
  const loading = status !== 'ready'
  useLayoutEffect(() => {
    let cancelled = false
    initPhysics()
      .then(() => {
        if (cancelled) return
        lab.current = startWalk(renderer, host.current!, district, show)
        ready('ready')
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error)
          ready('failed')
        }
      })
    return () => {
      cancelled = true
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer, district, attempt])
  useLayoutEffect(() => lab.current?.pause(paused || guide), [paused, guide, status])
  useLayoutEffect(() => lab.current?.options(fast, marked), [fast, marked, status])
  function start(mode: 'manual' | 'auto' | 'water', route = m.route, back = m.back) {
    lab.current?.start(route, back, mode)
    pause(false)
    if (mode !== 'manual') {
      host.current?.scrollIntoView({ block: 'nearest' })
      host.current?.querySelector('canvas')?.focus({ preventScroll: true })
    }
  }
  const running = m.water || m.auto
  const state = paused
    ? '일시정지'
    : m.water
      ? '수변 이탈 중'
      : m.free
        ? '자유 보행'
        : m.finished
          ? '도착'
          : m.auto
            ? '자동 보행'
            : m.seconds
              ? '직접 보행'
              : '출발 대기'
  const path = routes[m.route]
  return (
    <>
      <Header
        phase={4}
        onHelp={() => {
          open(true)
          help.current?.showModal()
        }}
      />
      <main className="wrap pilot promenade">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 04 <span>/</span> CITY WALK
            </div>
            <h1>광장에서 호수까지</h1>
          </div>
          <div className="actions">
            <button disabled={loading} onClick={() => start('manual')}>
              <RotateCcw />
              출발점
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
        <CityTabs walk />
        <div className="lab-grid">
          <section className="lab-stage" aria-label="광장과 수변 보행">
            <div className="lab-canvas walk" ref={host} />
            {loading ? (
              <div className="lab-hidden">
                {status === 'failed' ? (
                  <button
                    onClick={() => {
                      ready('loading')
                      retry(attempt + 1)
                    }}
                  >
                    다시 시도
                  </button>
                ) : (
                  '보행 장면 준비 중…'
                )}
              </div>
            ) : (
              <>
                <span className="walk-tip">
                  <Footprints />
                  {state} · {m.seconds.toFixed(1)}초
                </span>
                <button className="lock" aria-pressed={marked} onClick={() => mark(!marked)}>
                  경로 표시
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
                <button
                  className="leap"
                  disabled={paused || running}
                  onClick={() => lab.current?.jump()}
                >
                  점프 <kbd>Space</kbd>
                </button>
              </>
            )}
          </section>
          <aside className="lab-panel">
            <div className="route-map">
              <h2>
                <Route />
                보행 경로 <small>시드 {district.city.settings.seed}</small>
              </h2>
              <MiniMap district={district} m={m} />
              <p>
                {m.free
                  ? '자유 보행 · 출발점에서 기록 재시작'
                  : m.finished
                    ? '도착 · 기록 완료'
                    : `다음 지점 ${m.next} / ${path.path.length - 1} · 흰 원을 따라가세요`}
              </p>
            </div>
            <div className="route-run">
              <div className="adjust">
                <div>
                  {routes.map((r, i) => (
                    <button
                      key={r.name}
                      disabled={loading}
                      aria-pressed={i === m.route}
                      onClick={() => start('manual', i)}
                    >
                      <i style={{ background: r.color }} />
                      {r.name} {lengthOf(i)}m
                    </button>
                  ))}
                </div>
              </div>
              <button
                className="route-dir"
                disabled={loading}
                onClick={() => start('manual', m.route, !m.back)}
              >
                {m.back ? '호수 → 광장' : '광장 → 호수'} <ArrowLeftRight /> 방향 전환
              </button>
              <div className="route-go">
                <button disabled={loading} onClick={() => start(running ? 'manual' : 'auto')}>
                  <Footprints />
                  {running ? '중지 후 출발점' : '자동 보행'}
                </button>
                <button disabled={loading} aria-pressed={fast} onClick={() => speed(!fast)}>
                  4배속
                </button>
              </div>
              <button className="route-water" disabled={loading} onClick={() => start('water')}>
                <Waves />
                수변 이탈 실험
              </button>
            </div>
          </aside>
          <div className="readings">
            <div>
              <strong>보행 기록</strong>
              <b>
                {m.distance.toFixed(1)} m · {m.seconds.toFixed(2)}초
              </b>
              <small>누적 생략 시간 {m.dropped.toFixed(2)}초</small>
            </div>
            <div>
              <strong>현재 위치 X, Z</strong>
              <b>
                {m.x.toFixed(1)}, {m.z.toFixed(1)} m
              </b>
              <small>
                {m.grounded ? '접지' : '공중'} · 접촉 {m.face}
              </small>
            </div>
            <div>
              <strong>건물 접촉</strong>
              <b>{m.contacts}회</b>
              <small>카메라 가림 · {m.hit}</small>
            </div>
            <div>
              <strong>낙하 복귀</strong>
              <b data-testid="recoveries">{m.recoveries}회</b>
              <small>마지막 안전 지점</small>
            </div>
          </div>
        </div>
        <section className="study-run">
          <h2>
            <Timer />
            양방향 보행 비교
          </h2>
          <p>
            다른 물리 월드에서 같은 두 길을 양방향으로 걷습니다. 속도는 4 m/s이고 현재 위치는 유지됩니다.
          </p>
          <button disabled={loading} onClick={() => record(measureRoutes(district))}>
            네 방향 측정
          </button>
          {results.length > 0 && (
            <table>
              <thead>
                <tr>
                  {['경로', '방향', '이동 거리', '소요 시간', '건물 접촉'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    <td>{routes[r.route].name}</td>
                    <td>{r.back ? '호수 → 광장' : '광장 → 호수'}</td>
                    <td>{r.distance.toFixed(1)}m</td>
                    <td>{r.finished ? r.seconds.toFixed(2) + '초' : '미완주'}</td>
                    <td>{r.contacts}회</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="study">
          <section>
            <h2>직접 걷기</h2>
            <p>
              WASD나 화면 버튼으로 움직이고 드래그로 시점을 돌려 보세요. 흰 원에서 2m 이내로 다가가면
              다음 지점이 표시됩니다.
            </p>
          </section>
          <section>
            <h2>화면과 물리</h2>
            <p>
              경로 표시를 꺼도 발밑은 그대로입니다. 수변 이탈 실험에서는 물 위에 바닥이 없어서 캐릭터가
              떨어집니다.
            </p>
          </section>
          <section>
            <h2>시간 비교</h2>
            <p>
              4배속은 자동 보행의 재생 속도만 바꿉니다. 같은 경로를 다시 걸어 시뮬레이션 시간을
              비교하세요.
            </p>
          </section>
        </section>
      </main>
      <dialog ref={help} aria-label="도시 보행 안내" onClose={() => open(false)}>
        <article>
          <div className="phase">
            PHASE 04 · L08
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>두 길은 얼마나 다를까요?</h2>
          <ol>
            {[
              '광장 앞 몰에서 출발합니다. 타워 길은 타워 남쪽을 돌아가고 수변 길은 호숫가로 바로 내려갑니다. 지도 위쪽이 북쪽입니다.',
              '경로와 방향을 고른 뒤 자동 보행을 누르세요. 중간에 WASD를 누르면 직접 조작할 수 있습니다. 출발점은 이번 보행 기록을 지웁니다.',
              '네 방향 측정으로 경로별 실제 물리 스텝 수를 비교하세요. 건물을 향해 계속 걸을 때 연속 접촉은 한 번으로 셉니다.',
              '수변 이탈 실험은 전망점에서 호수로 걸어갑니다. 발이 지면보다 3m 아래로 내려가면 마지막으로 안전했던 위치로 돌아옵니다. 복귀 누계는 이 화면을 떠날 때까지 유지됩니다.',
            ].map((t, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          <p>300m 가상 구역입니다. L07에서 바꾼 설정은 새로고침 전까지 유지됩니다.</p>
        </article>
      </dialog>
    </>
  )
}
