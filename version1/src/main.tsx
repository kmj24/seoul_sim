import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { WebGLRenderer, PCFShadowMap } from 'three'
import {
  ArrowUp,
  Images,
  MessageCircleMore,
  Leaf,
  ScrollText,
  Medal,
  Binoculars,
  Sparkles,
  Check,
  CircleHelp,
  Expand,
  Footprints,
  Map as MapIcon,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Shrink,
  X,
  TriangleAlert,
  ChevronsUp,
} from 'lucide-react'
import { listen, route, type Mode } from './engine/routes'
import { initial, start, type Session } from './game/session'
import { ground, slope, gradeStart, gradeEnd } from './world/terrain'
import { course, guidance } from './game/course'
import { active, questAvailable, viewIndex } from './game/quest'
import { dialogue, hostName } from './game/host'
import { AlbumPanel, PhotoControls, PhotoTalk } from './Album'
import { QuestBook } from './QuestBook'
import { SoundButton, SoundPanel } from './Sound'
import { MapPanel } from './Map'
import '@fontsource-variable/pretendard/dynamic-subset.css'
import './style.css'

const trial = new URLSearchParams(location.search).get('terrain') === 'grade'
const terrain = trial ? 'grade' : 'flat'

function MapCredit() {
  return (
    <a className="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
      © OpenStreetMap contributors
    </a>
  )
}

function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<Session | null>(null)
  const [stats, report] = useState(initial)
  const [mode, setMode] = useState(() => route(location.hash))
  const shown = useRef(mode)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const [full, setFull] = useState(false)
  const [run, setRun] = useState(false)
  const [panel, setPanel] = useState<
    'help' | 'pause' | 'view' | 'quest' | 'talk' | 'photoTalk' | 'album' | 'viewAlbum' | null
  >(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const journal = panel === 'quest'
  const questing = active(stats.quest)
  const finished = stats.quest.phase === 'complete'
  const showQuest = !trial && (questAvailable || finished)
  // hashchange는 늦게 도착한다. 이미 반영한 화면이면 그 사이에 연 창을 닫지 않는다.
  function show(value: Mode) {
    if (value === shown.current) return
    shown.current = value
    setPanel(null)
    setMode(value)
  }
  function go(value: Mode) {
    location.hash = value
    show(value)
  }
  const navigate = () => go(route(location.hash) === 'map' ? 'walk' : 'map')
  function openQuest() {
    if (finished) setAcknowledged(true)
    setPanel('quest')
  }
  function changeQuest(action: 'accept' | 'cancel') {
    session.current?.changeQuest(action)
    close()
  }
  const map = mode === 'map'
  const modal = useRef<HTMLDialogElement>(null)
  const album = session.current?.album
  const albumOpen = panel === 'album' || panel === 'viewAlbum'
  const viewing = panel === 'view' || panel === 'viewAlbum'
  const sharing = panel === 'photoTalk'
  const talking = panel === 'talk' || sharing
  const line = dialogue[stats.quest.phase]
  const aim =
    stats.prompt === 'left'
      ? '왼쪽'
      : stats.prompt === 'right'
        ? '오른쪽'
        : stats.prompt === 'up'
          ? '위쪽'
          : null
  const interact = () => {
    const action = session.current?.interact()
    if (action) setPanel(action)
  }
  const paused = map || !!panel
  const close = () => {
    if (map) go('walk')
    // 앨범과 사진 대화는 열었던 화면으로 한 단계만 돌아간다.
    setPanel(panel === 'viewAlbum' ? 'view' : sharing ? 'talk' : null)
    canvas.current?.focus()
  }

  useEffect(() => {
    const abort = new AbortController()
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({
        canvas: canvas.current!,
        antialias: true,
        powerPreference: 'high-performance',
      })
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = PCFShadowMap
    } catch {
      setError(true)
      return
    }
    start(renderer, abort.signal, report, terrain)
      .then((game) => {
        if (abort.signal.aborted) return game.dispose()
        session.current = game
        setAcknowledged(game.completedOnLoad)
        setReady(true)
      })
      .catch((reason) => {
        if (!abort.signal.aborted) {
          console.error(reason)
          setError(true)
        }
      })
    return () => {
      abort.abort()
      session.current?.dispose()
      session.current = null
      renderer.dispose()
    }
  }, [])
  useEffect(() => listen(window, show), [])
  useEffect(() => {
    if (!ready) return
    session.current?.pause(paused, viewing ? 'view' : talking ? 'talk' : null)
    if (paused) modal.current?.showModal()
    else {
      modal.current?.close()
      canvas.current?.focus({ preventScroll: true })
    }
  }, [ready, paused, panel])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!ready || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyL' && album) {
        if (albumOpen) close()
        else if (!paused || viewing) setPanel(viewing ? 'viewAlbum' : 'album')
        return
      }
      if (e.code === 'KeyN' && !talking && !journal) {
        session.current?.sound.toggle()
        return
      }
      if (albumOpen || viewing || talking) return
      if (e.code === 'KeyQ' && showQuest) {
        if (journal) close()
        else if (!paused || map) openQuest()
        return
      }
      if (journal) return
      if (e.code === 'KeyE' && !paused) interact()
      if (e.code === 'KeyM') navigate()
      if (e.code === 'KeyH' && !map) setPanel((v) => (v === 'help' ? null : 'help'))
      if (e.code === 'Escape' && !paused && !document.fullscreenElement) {
        e.preventDefault()
        setPanel('pause')
      }
    }
    function changed() {
      setFull(!!document.fullscreenElement)
    }
    window.addEventListener('keydown', key)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [ready, map, paused, viewing, talking, journal, finished, albumOpen, album])
  function toggleRun() {
    if (session.current) {
      session.current.controls.runToggle = !run
      setRun(!run)
      canvas.current?.focus()
    }
  }
  function reset() {
    setAcknowledged(finished)
    session.current?.reset()
    close()
  }
  const heading = (((-stats.yaw - (0.55 * 180) / Math.PI) % 360) + 360) % 360
  const bearing = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(heading / 45) % 8]
  const guide = guidance(stats.next, stats)
  const guiding = stats.next >= 0
  const notice = finished && !acknowledged
  const toTower = stats.quest.phase === 'view'
  const reachedView = toTower && stats.prompt !== 'away'
  const remaining = guide
    ? Math.max(0, guide.meters - (toTower && stats.next > 0 ? course[viewIndex].remaining : 0))
    : 0
  function toggleCourse() {
    session.current?.toggleCourse()
    close()
  }
  const temp = stats.saved === '임시 저장'
  return (
    <main className={viewing ? 'panorama' : talking ? 'talking' : ''}>
      <canvas ref={canvas} aria-label="석촌호수 3인칭 산책" tabIndex={0} />
      {!ready ? (
        <div className="loading" role="status">
          <MapPin size={36} />
          <b>석촌호수</b>
          {error ? (
            <>
              <p>장면을 열 수 없습니다. WebGL 2와 연결 상태를 확인해 주세요.</p>
              <button onClick={() => location.reload()}>다시 시도</button>
            </>
          ) : (
            <>
              <progress />
              산책로를 준비하고 있습니다
            </>
          )}
        </div>
      ) : (
        <>
          <div className="shade" />
          <header>
            <div className="place">
              <span>
                <MapPin size={15} strokeWidth={2.7} /> SEOUL SIM <i /> JAMSIL
              </span>
              <h1>
                석촌호수 <small>{trial ? '경사 시험' : '동호 남측'}</small>
              </h1>
            </div>
            <div className="compass" aria-label={`방향 ${bearing} ${Math.round(heading) % 360}도`}>
              <div>
                <b>{bearing}</b>
                {String(Math.round(heading) % 360).padStart(3, '0')}°
              </div>
              <span style={{ backgroundPositionX: `${-heading * 1.4}px` }} />
            </div>
            <nav aria-label="산책 메뉴">
              {showQuest && (
                <button
                  className="quest-entry"
                  aria-label="의뢰 일지"
                  title="의뢰 일지 (Q)"
                  onClick={openQuest}
                >
                  {finished ? <Medal /> : <ScrollText />}
                  <span>{finished ? '의뢰 완료' : '의뢰'}</span>
                  <kbd>Q</kbd>
                </button>
              )}
              {album && (
                <button title="산책 앨범 (L)" aria-label="산책 앨범" onClick={() => setPanel('album')}>
                  <Images />
                </button>
              )}
              <button title="구역 지도 (M)" aria-label="구역 지도" onClick={navigate}>
                <MapIcon />
              </button>
              <SoundButton sound={session.current!.sound} done={() => canvas.current?.focus()} />
              <button title="조작법 (H)" aria-label="조작법" onClick={() => setPanel('help')}>
                <CircleHelp />
              </button>
              {document.fullscreenEnabled && (
                <button
                  title={full ? '전체 화면 해제' : '전체 화면'}
                  onClick={() =>
                    void (
                      full ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                    ).catch(() => {})
                  }
                >
                  {full ? <Shrink /> : <Expand />}
                </button>
              )}
              <button title="일시정지 (Esc)" aria-label="일시정지" onClick={() => setPanel('pause')}>
                <Pause fill="currentColor" size={17} />
              </button>
            </nav>
          </header>
          <button className="minimap" aria-label="지도 크게 보기" onClick={navigate}>
            <MapPanel trial={trial} stats={stats} tiles={session.current!.tiles} />
            <span>M</span>
          </button>
          {trial && (
            <div className="altitude">
              모의 지면 <b>+{ground(terrain, stats.z).toFixed(2)} m</b>
            </div>
          )}
          {notice && (
            <button className="guide quest-notice" onClick={openQuest}>
              <Medal />
              <span>
                의뢰 완료<b>동호 산책 도장 보기</b>
              </span>
            </button>
          )}
          {guiding && !notice && (
            <button
              className={questing ? 'guide quest-guide' : 'guide'}
              onClick={questing ? openQuest : guide ? navigate : toggleCourse}
              aria-label={questing ? '의뢰 진행 상황' : guide ? '호숫길 코스 지도' : '완주 안내 닫기'}
            >
              {guide ? (
                <>
                  {reachedView ? (
                    <Binoculars />
                  ) : (
                    <ArrowUp style={{ transform: `rotate(` + guide.angle + 'deg)' }} />
                  )}
                  <span>
                    {questing ? (toTower ? '1/2 · 타워 감상' : '2/2 · 호숫길 도착') : guide.name}
                    <b>
                      {reachedView
                        ? '금색 원에서 타워 보기'
                        : (stats.next === 0 ? '출발점까지 ' : '남은 거리 ') + remaining.toFixed(1) + ' m'}
                    </b>
                  </span>
                </>
              ) : (
                <>
                  <Check />
                  <span>
                    호숫길 완주<b>{course[0].remaining.toFixed(1)} m · 안내 닫기</b>
                  </span>
                </>
              )}
              <span className="track">
                <i style={{ width: (Math.max(0, stats.next - 1) / (course.length - 1)) * 100 + '%' }} />
              </span>
            </button>
          )}
          {!paused && stats.canTalk && (
            <div className="lookout host-prompt">
              <button onClick={interact}>
                <kbd>E</kbd> {hostName}과 대화하기 <MessageCircleMore size={19} />
              </button>
            </div>
          )}
          {!paused && (aim || stats.prompt === 'ready') && (
            <div className="lookout">
              {aim ? (
                <button onClick={() => session.current?.aimTower()}>
                  <Binoculars size={21} />
                  <span>
                    타워는 {aim}에 있어요<b>시선 맞추기</b>
                  </span>
                </button>
              ) : (
                <button onClick={interact}>
                  <kbd>E</kbd>롯데월드타워 감상하기
                </button>
              )}
            </div>
          )}
          <div className="status">
            <strong>
              <Footprints size={18} />
              {stats.meters.toFixed(1)} <small>m</small>
              <i />
              {stats.motion}
            </strong>
            <div className={temp ? 'warn' : ''}>
              {temp ? <TriangleAlert /> : <Check />}
              {temp ? '저장 불가 · 이 탭에서만 유지' : stats.saved}
            </div>
          </div>
          <div className="hints">
            <span>
              <kbd>WASD</kbd> 이동
            </span>
            <span>
              <kbd>Shift</kbd> 달리기
            </span>
            <span>
              <kbd>Space</kbd> 점프
            </span>
            <span>
              <kbd>드래그</kbd> 시점
            </span>
          </div>
          <div className="pad">
            {(['W', 'A', 'S', 'D'] as const).map((key, i) => (
              <button
                key={key}
                aria-label={key}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  session.current?.controls.press(e.pointerId, key)
                }}
                onLostPointerCapture={(e) => session.current?.controls.press(e.pointerId)}
              >
                <ArrowUp style={{ transform: `rotate(${[0, 270, 180, 90][i]}deg)` }} />
              </button>
            ))}
          </div>
          <div className="touch">
            <button aria-pressed={run} onClick={toggleRun}>
              달리기
            </button>
            <button aria-label="점프" onClick={() => session.current?.jump()}>
              <ChevronsUp />
            </button>
          </div>
          {stats.edge && <div className="edge">산책 구역의 끝입니다</div>}
          {!viewing && <MapCredit />}
          <dialog
            className={
              albumOpen
                ? 'album'
                : journal
                  ? 'quest-book'
                  : viewing
                    ? 'postcard'
                    : talking
                      ? 'conversation'
                      : ''
            }
            aria-describedby={talking ? 'host-line' : undefined}
            ref={modal}
            onCancel={(e) => {
              e.preventDefault()
              close()
            }}
            aria-labelledby="dialog-title"
          >
            <button className="close" aria-label="닫기" onClick={close}>
              <X />
            </button>
            {albumOpen && album ? (
              <AlbumPanel album={album} fromView={viewing} close={close}>
                <MapCredit />
              </AlbumPanel>
            ) : talking ? (
              <>
                <h2 id="dialog-title">
                  <Leaf size={19} /> {hostName} <small>동호 산책 안내원</small>
                </h2>
                {sharing && album ? (
                  <PhotoTalk album={album} back={close} />
                ) : (
                  <>
                    <p id="host-line">
                      {showQuest
                        ? line.line
                        : '오늘은 호숫가에서 자유롭게 산책해 보세요. 금색 원에서 타워를 감상할 수 있어요.'}
                    </p>
                    {album && (
                      <button className="show-photo" onClick={() => setPanel('photoTalk')}>
                        <Images size={17} /> 전망 사진 보여주기
                      </button>
                    )}
                    <div className="reply">
                      <button className="reset" onClick={close}>
                        대화 마치기
                      </button>
                      {showQuest && (
                        <button className="continue" onClick={openQuest}>
                          {finished ? <Medal size={17} /> : <ScrollText size={17} />} {line.action}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            ) : journal ? (
              <QuestBook
                quest={stats.quest}
                visited={stats.visited}
                saved={stats.saved}
                change={changeQuest}
                close={close}
              />
            ) : viewing ? (
              <>
                <MapCredit />
                <div className="stamp">
                  <Sparkles size={16} />{' '}
                  {stats.quest.phase === 'walk'
                    ? '전망 감상 완료 · 이제 도착점까지 걸어보세요'
                    : '전망 감상 완료'}
                </div>
                <h2 id="dialog-title">롯데월드타워</h2>
                <p>석촌호수 동호 · 남측 산책로</p>
                {album && <PhotoControls album={album} open={() => setPanel('viewAlbum')} close={close} />}
              </>
            ) : (
              <>
                <div className="eyebrow">SEOUL SIM / 01</div>
                <h2 id="dialog-title">
                  {map ? '동호 남측 지도' : panel === 'help' ? '산책 조작법' : '산책 일시정지'}
                </h2>
                {map ? (
                  <>
                    <div className="bigmap">
                      <MapPanel trial={trial} tiles={session.current!.tiles} stats={stats} large />
                    </div>
                    <div className="row">
                      <b>구역 0{stats.tile} / 04</b>
                      <span>한 칸 50 × 50 m</span>
                    </div>
                    <div className="legend">
                      <span>산책로 합류</span>
                      <span>자전거도로와 차도 접점</span>
                      {!trial && <span className="host-key">안내원 {hostName}</span>}
                      {!trial && (
                        <span className={stats.visited && !toTower ? 'seen' : 'viewpoint'}>
                          {stats.visited && !toTower ? '감상 완료' : '전망 지점'}
                        </span>
                      )}
                    </div>
                    <p>
                      {trial
                        ? `노란 점선을 따라 걸으면 ${gradeEnd - gradeStart}m 동안 지면이 ${ground('grade', gradeEnd).toFixed(2)}m 높아집니다. 시험용으로 설정한 경사입니다.`
                        : '민트색 표식을 따라 걷거나, ◆에서 호수 쪽 타워를 바라보세요. 차도 접점의 횡단보도 여부는 미확인입니다.'}
                    </p>
                    {questing && (
                      <button className="course" onClick={openQuest}>
                        <ScrollText size={17} />
                        의뢰 진행 상황
                      </button>
                    )}
                    {!trial && !questing && course.length > 0 && (
                      <button className="course" onClick={toggleCourse}>
                        <MapPin size={17} />
                        {guiding
                          ? '호숫길 안내 종료'
                          : '호숫길 안내 시작 · ' + course[0].remaining.toFixed(1) + ' m'}
                      </button>
                    )}
                    <a className="switch" href={trial ? './#walk' : '?terrain=grade#walk'}>
                      {trial ? '평지 산책으로 돌아가기' : `모의 경사 ${slope * 100}% 시험하기`}
                    </a>
                  </>
                ) : panel === 'help' ? (
                  <>
                    <dl>
                      <dt>W A S D</dt>
                      <dd>걷기 · 1.6 m/s</dd>
                      <dt>Shift + 이동</dt>
                      <dd>달리기 · 4 m/s</dd>
                      <dt>Space</dt>
                      <dd>점프</dd>
                      <dt>드래그 / 휠</dt>
                      <dd>시점 회전 / 확대</dd>
                      {!trial && (
                        <>
                          <dt>Q / 의뢰</dt>
                          <dd>의뢰 일지 열기 · 닫기</dd>
                          <dt>E / 터치</dt>
                          <dd>안내원과 대화 · 타워 감상</dd>
                          <dt>P / L</dt>
                          <dd>전망 사진 촬영 / 산책 앨범</dd>
                        </>
                      )}
                      <dt>M / N</dt>
                      <dd>지도 / 소리 켜기 · 끄기</dd>
                      <dt>Esc</dt>
                      <dd>일시정지 · 음량 조절</dd>
                    </dl>
                    <p>
                      출발점 왼쪽에 안내원 다온이 있어요. 금색 원에서는 타워를 바라보세요. 시선 맞추기 버튼도
                      쓸 수 있습니다. 호숫길 안내를 켜면 화살표가 다음 표식을 가리킵니다. 새로고침하거나
                      출발점으로 돌아가면 안내가 끝납니다.
                    </p>
                    <p>터치 화면에서는 방향 버튼과 달리기, 점프를 이용하세요. 시선은 화면을 끌어 바꿉니다.</p>
                  </>
                ) : (
                  <>
                    <div className="row">
                      <span>이번 산책</span>
                      <b>{stats.meters.toFixed(1)} m</b>
                    </div>
                    <SoundPanel sound={session.current!.sound} />
                    <p>
                      출발점으로 돌아가면 이번 산책 거리가 초기화됩니다.{' '}
                      {questing && '진행 중인 의뢰도 취소됩니다.'}
                      {finished && '이미 받은 동호 산책 도장은 유지됩니다.'}
                    </p>
                    <p>
                      {temp
                        ? '저장 불가 · 새로고침하면 최근 변경을 잃을 수 있습니다.'
                        : trial
                          ? '위치와 시선 방향을 이 브라우저에 저장합니다.'
                          : '위치, 시선 방향과 의뢰 기록을 이 브라우저에 저장합니다.'}
                    </p>
                    <button className="reset" onClick={reset}>
                      <RotateCcw size={16} />
                      출발점으로 돌아가기
                    </button>
                  </>
                )}
                <button className="continue" onClick={close}>
                  <Play size={16} fill="currentColor" />
                  산책 계속하기
                </button>
              </>
            )}
          </dialog>
        </>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
