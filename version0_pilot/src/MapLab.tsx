import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Header } from './components/Header'
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  ChevronRight,
  CircleCheck,
  Clock3,
  CodeXml,
  Gauge,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  MousePointer2,
  Move,
  Plus,
  Minus,
  MapPinned,
  RotateCw,
  Pause,
  Play,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react'
import { defaults, Lab } from './engine/Lab'
import { stops, widthKm, depthKm } from './engine/geography'
import dataURL from './engine/jamsil.json?url'

const guides = [
  {
    icon: Repeat2,
    title: '장면과 루프의 수명',
    short: '장면을 10회 바꿔도 루프는 하나일까요?',
    steps: [
      '모니터에서 캔버스와 활성 루프가 각각 1인지 확인하세요.',
      '빈 장면을 켜고 10회 전환 테스트를 실행하세요. 모형을 켠 상태에서도 반복해 보세요.',
      '화면을 한 번 클릭해 클릭 처리와 입력이 1씩 늘어나는지 확인하세요.',
    ],
    explain:
      '앱이 캔버스와 requestAnimationFrame 예약을 갖고, 장면은 그 안에서 교체됩니다. 전환할 때 이전 장면의 클릭 리스너를 해제하지 않으면 한 번의 클릭이 여러 번 처리됩니다. 자동 검사에서는 매 전환마다 합성 클릭을 한 번 보내며 직접 클릭한 횟수와 별도로 셉니다.',
    file: 'src/engine/Lab.ts · replace()',
  },
  {
    icon: Clock3,
    title: '탭 복귀와 시간 차이',
    short: '다른 탭에서 돌아오면 시간은 얼마나 흐를까요?',
    steps: [
      '다른 브라우저 탭을 열고 3초 이상 기다린 뒤 돌아오세요.',
      '이 카드를 다시 열어 멈춘 시간과 복귀 첫 프레임을 비교하세요.',
      '일시정지 후 재생해도 같은 결과가 나오는지 살펴보세요.',
    ],
    explain:
      '탭이 숨겨지면 루프를 정지합니다. 돌아올 때 이전 시각을 비워 첫 프레임의 Δt를 0ms로 설정합니다. 그래야 이동 계산에 탭이 닫혀 있던 시간까지 더해져 캐릭터가 순간이동하는 일을 막을 수 있습니다.',
    file: 'src/engine/FrameLoop.ts · start()',
  },
  {
    icon: Activity,
    title: 'React와 렌더 프레임',
    short: '화면을 그릴 때마다 React도 갱신될까요?',
    steps: [
      '초기화 후 이 카드를 열고 아래 누적 수치를 관찰하세요.',
      '10초 동안 입력하지 않고 두 값이 늘어나는 속도를 비교하세요.',
      '일시정지 후에도 UI를 열고 닫을 수 있는지 확인하세요.',
    ],
    explain:
      'Three.js는 매 프레임 화면을 그리고, 모니터는 약 250ms마다 요약을 받습니다. React 커밋은 지도 컴포넌트의 화면 반영 횟수로, 사용자 조작 때도 증가합니다. 두 숫자가 같을 필요는 없습니다.',
    file: 'src/engine/Lab.ts · frame()',
  },
  {
    icon: BookOpen,
    title: '하나의 앱, 두 개의 장면',
    short: '',
    steps: [
      '앱에서 만든 렌더러와 캔버스 하나를 지도와 좌표 실험이 공유합니다.',
      'FrameLoop가 프레임마다 현재 장면에 시간 차이를 전달합니다.',
      '장면을 교체하면 이전 입력과 모형을 정리합니다. 앱을 닫을 때 루프와 렌더러도 해제합니다.',
    ],
    explain:
      '수직 보기로 정사각형 경계를 확인하세요. 지역 버튼으로 입체 시점을 열고 드래그로 이동하세요. Shift를 누른 채 드래그하면 회전합니다. 장면 A와 B 사이에서도 시점은 유지됩니다. 빈 장면에서는 도시와 조명을 제거해 순수한 장면 전환만 검사할 수 있습니다. 아래 실험 노트에서 세 가지 검증 방법을 확인하세요.',
    file: 'MapLab.tsx → Lab.ts → scene.ts',
  },
]
function Chart({ history }: { history: number[] }) {
  const max = Math.max(60, ...history)
  const points = history.map((fps, i) => [(i + 36 - history.length) * 5, 52 - (fps / max) * 41])
  const path = points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ')
  return (
    <svg
      className="chart"
      viewBox="0 0 175 56"
      preserveAspectRatio="none"
      aria-label="최근 9초 프레임 속도"
    >
      <defs>
        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#4289ff" stopOpacity=".25" />
          <stop offset="1" stopColor="#4289ff" stopOpacity=".01" />
        </linearGradient>
      </defs>
      {[11, 32, 52].map((y) => (
        <path key={y} d={'M0 ' + y + 'H175'} stroke="#dce5f1" strokeDasharray="3 4" />
      ))}
      {points.length > 0 && (
        <>
          <path d={path + ' L175 56 L' + points[0][0] + ' 56Z'} fill="url(#fill)" />
          <path d={path} stroke="#3675ed" strokeWidth="2" fill="none" />
          <circle cx="175" cy={points.at(-1)![1]} r="3" fill="#3675ed" />
        </>
      )}
    </svg>
  )
}
export default function MapLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const lab = useRef<Lab | null>(null)
  const [s, set] = useState(defaults)
  const [failed, fail] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [guide, show] = useState(3)
  const [wide, expand] = useState(false)
  const g = guides[guide],
    busy = s.result === 'testing'
  const open = (index: number) => {
    show(index)
    dialog.current?.showModal()
  }
  useLayoutEffect(() => {
    try {
      lab.current = new Lab(host.current!, set, renderer)
    } catch (error) {
      console.error(error)
      fail(true)
    }
    return () => {
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer])
  useEffect(() => {
    lab.current?.committed()
  })
  useEffect(() => {
    const leave = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [])
  return (
    <>
      <Header phase={0} onHelp={() => open(3)} />
      <main className="wrap">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 00 <span>/</span> JAMSIL
            </div>
            <h1>잠실과 한강 일대</h1>
          </div>
          <div className="actions">
            <button disabled={failed} onClick={() => lab.current?.reset()}>
              <RotateCcw />
              초기화
            </button>
            <button disabled={failed || busy} onClick={() => lab.current?.togglePause()}>
              {s.paused ? (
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
        <div className="route-summary">
          <MapPinned /> {widthKm.toFixed(2)} km × {depthKm.toFixed(2)} km <span /> 약{' '}
          {(widthKm * depthKm).toFixed(2)} km²
          <a href="#jamsil-walk" className="map-link">잠실 거리 걷기</a>
        </div>
        <div className="dashboard">
          <section
            className={
              'stage ' +
              (s.id === 'B' ? 'night ' : '') +
              (wide ? 'wide ' : '') +
              (s.empty ? 'empty' : '')
            }
            aria-label="장면 실험"
          >
            <div className="viewport" ref={host} />
            <div className="pin-layer" aria-hidden="true">
              {stops.map((place, index) => (
                <span hidden key={place.name} data-stop={index}>
                  {place.name}
                </span>
              ))}
            </div>
            <div className="viewtools" hidden={s.empty || failed}>
              <button aria-label="지도 확대" title="확대" onClick={() => lab.current?.zoom(1.4)}>
                <Plus />
              </button>
              <small data-zoom="">1.0×</small>
              <button aria-label="지도 축소" title="축소" onClick={() => lab.current?.zoom(1 / 1.4)}>
                <Minus />
              </button>
              <button aria-label="전체 보기" title="시점 초기화" onClick={() => lab.current?.jump(-1)}>
                <RotateCw />
              </button>
            </div>
            <nav className="destinations" aria-label="지도 주요 지점" hidden={s.empty || failed}>
              {['전체', ...stops.map((p) => p.name)].map((name, k) => (
                <button
                  key={name}
                  aria-pressed={s.stop === k - 1}
                  onClick={() => lab.current?.jump(k - 1)}
                >
                  {name}
                </button>
              ))}
            </nav>
            <div className="switch">
              {(['A', 'B'] as const).map((id) => (
                <button
                  key={id}
                  disabled={failed || busy}
                  aria-pressed={s.id === id}
                  onClick={() => lab.current?.select(id)}
                >
                  {id === 'A' ? <Sun /> : <Moon />}장면 {id}
                </button>
              ))}
            </div>
            <button
              hidden={s.empty || failed}
              className="projection"
              onClick={() => lab.current?.toggleProjection()}
            >
              {s.overhead ? '입체 보기' : '수직 보기'}
            </button>
            <button className="expand" aria-label={wide ? '축소' : '확대'} onClick={() => expand(!wide)}>
              {wide ? <Minimize2 /> : <Maximize2 />}
            </button>
            {failed ? (
              <div className="error">
                WebGL 2를 시작하지 못했습니다.
                <br />
                그래픽 가속을 지원하는 브라우저에서 열어 주세요.
              </div>
            ) : s.paused ? (
              <button className="resume" onClick={() => lab.current?.togglePause()}>
                <Play />
                재생
              </button>
            ) : null}
            <div className="stageFoot">
              <span>
                {s.empty ? (
                  <>
                    <MousePointer2 />
                    클릭하여 입력 확인
                  </>
                ) : (
                  <>
                    <Move />
                    드래그 이동 · 휠 확대<span className="shift"> · Shift + 드래그 회전</span>
                  </>
                )}
              </span>
              <button
                role="switch"
                aria-checked={s.empty}
                disabled={failed || busy}
                onClick={() => lab.current?.select(s.id, !s.empty)}
              >
                빈 장면 <i />
              </button>
            </div>
          </section>
          <section className="monitor">
            <div className="monHead">
              <h2>
                <Activity />
                실시간 모니터
              </h2>
              <b className={s.running ? 'live' : ''}>
                {failed ? '오류' : s.running ? 'LIVE' : 'PAUSED'}
              </b>
            </div>
            <div className="fps">
              <div>
                <strong>{s.fps || '–'}</strong> FPS
              </div>
              <Chart history={s.history} />
            </div>
            <div className="metrics">
              <div>
                <Layers />
                캔버스 <b data-testid="canvases">{s.canvases}</b>
              </div>
              <div>
                <RefreshCw />
                활성 루프 <b data-testid="loops">{s.loops}</b>
              </div>
              <div>
                <ArrowLeftRight />
                장면 전환{' '}
                <b data-testid="switches">
                  {s.switches}
                  <small>회</small>
                </b>
              </div>
              <div title="직접 누른 입력에 대한 처리 횟수">
                <MousePointer2 />
                클릭 처리 / 입력{' '}
                <b data-testid="clicks">
                  {s.handled} <em>/</em> {s.clicks}
                </b>
              </div>
            </div>
            <button className="run" disabled={failed || busy} onClick={() => lab.current?.test()}>
              {busy ? (
                <>
                  <RefreshCw className="spin" />
                  전환 중 {s.step} / 10
                </>
              ) : (
                <>
                  <Play fill="currentColor" />
                  10회 전환 테스트
                </>
              )}
            </button>
            {s.result !== 'idle' && (
              <p className={'result ' + s.result} role="status">
                {busy ? (
                  '루프와 클릭 처리를 검사하고 있어요'
                ) : s.result === 'pass' ? (
                  <>
                    <CircleCheck />
                    통과 · 루프 1개 · 자동 클릭 {s.checks}/10
                  </>
                ) : (
                  '실패 · 장면별 처리 횟수를 확인하세요'
                )}
              </p>
            )}
          </section>
        </div>
        <div className="source">
          건물 일부 누락 · 높이와 교량 세부 일부 추정{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>{' '}
          ·{' '}
          <a href={dataURL} download="jamsil.json">
            가공 데이터 (ODbL)
          </a>
        </div>
        <div className="noteTitle">
          <h2>실험 노트</h2>
          <span>03</span>
        </div>
        <div className="notes">
          {guides.slice(0, 3).map(({ icon: Icon, title, short }, i) => (
            <button key={title} onClick={() => open(i)}>
              <span>
                <Icon />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{short}</p>
              </div>
              <ChevronRight />
            </button>
          ))}
        </div>
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="guideTitle"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <article>
          <div className="phase">
            {guide === 3 ? 'PILOT GUIDE' : '실험 0' + (guide + 1)}
            <button aria-label="닫기" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          <h2 id="guideTitle">{g.title}</h2>
          <ol>
            {g.steps.map((v, i) => (
              <li key={v}>
                <span>{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
          {guide !== 3 && (
            <div className="measure">
              <Gauge />
              {guide === 0
                ? '캔버스 ' + s.canvases + ' · 루프 ' + s.loops + ' · 자동 클릭 ' + s.checks + '/10'
                : guide === 1
                  ? s.resumeDelta === null
                    ? '아직 복귀 기록이 없습니다'
                    : '멈춘 시간 ' + Math.round(s.gap) + 'ms · 첫 Δt ' + s.resumeDelta + 'ms'
                  : '렌더 프레임 ' + s.frames + ' · React 커밋 ' + s.commits}
            </div>
          )}
          <p>{g.explain}</p>
          <code>
            <CodeXml />
            {g.file}
          </code>
        </article>
      </dialog>
    </>
  )
}
