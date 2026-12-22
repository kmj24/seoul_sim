import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Footprints, RotateCcw, Route as RouteIcon, Settings2 } from 'lucide-react'
import { Header } from '../components/Header'
import { initPhysics } from '../systems/physics/physics'
import { defaultSettings } from '../systems/city/city'
import { land, routes, type District } from '../systems/city/district'
import { startWalk, emptyReport } from '../systems/city/walkStage'
import { lighting } from '../systems/environment/lighting'
import { defaults as sunset } from '../systems/environment/daylight'
import { inventory, objective, quest } from '../systems/rpg/quest'
import { clearSave, loadGame, playDatabase, type Game } from '../systems/rpg/save'
import { useSave } from '../systems/rpg/useSave'
import { atLake, neutral, photoView, type Frame } from '../systems/rpg/photo'
import { residents, type Person } from '../systems/rpg/people'
import { neighborhood } from '../systems/rpg/stage'
import { MapView } from '../systems/rpg/MapView'
import { slots } from '../systems/animation/profile'
import { loadAvatar } from './avatar'
import { bothRoutes, decodeJourney, encodeJourney, inPlaza, routeName, track, type Journey, type Route } from './journey'
import { resetExperiments } from './settings'
import '../components/lab.css'
import '../systems/movement/walk.css'
import '../systems/city/walkLab.css'
import '../systems/rpg/npc.css'
import './play.css'

// 자유 플레이는 실험 설정과 무관하게 기본 도시(시드 2026)와 별도 저장소를 쓴다.
export default function FreePlay({ renderer }: { renderer: WebGLRenderer }) {
  const [district] = useState(() => land(defaultSettings))
  const [game, setGame] = useState<Game>()
  const [generation, regenerate] = useState(0)
  const [reset, setReset] = useState<'idle' | 'pending' | 'blocked' | 'failed'>('idle')
  const clearing = useRef(false)
  useEffect(() => {
    let active = true
    let opened: Game | undefined
    ;(async () => {
      if (clearing.current) {
        clearing.current = false
        try {
          await clearSave(playDatabase, () => { if (active) setReset('blocked') })
          if (active) setReset('idle')
        } catch {
          if (active) setReset('failed')
        }
        if (!active) return
      }
      const result = await loadGame(district, playDatabase, ['journey'])
      if (!active) return result.close()
      opened = result
      setGame(result)
    })()
    return () => {
      active = false
      opened?.close()
    }
  }, [district, generation])
  function restart() {
    setReset('pending')
    clearing.current = true
    setGame(undefined)
    regenerate(g => g + 1)
  }
  if (!game) return <main className="wrap" role="status">
    {reset === 'blocked' ? '삭제 대기 중입니다. 다른 탭의 자유 플레이를 닫으면 자동으로 계속합니다.'
      : reset === 'pending' ? '자유 플레이 기록을 삭제하는 중…' : '자유 플레이 기록을 불러오는 중…'}
  </main>
  return <>
    {reset === 'failed' && <div className="wrap reset-error" role="alert">
      기록 삭제에 실패했습니다. 기존 진행을 확인한 뒤 설정에서 다시 시도해 주세요.
      <button onClick={() => setReset('idle')}>닫기</button>
    </div>}
    <Play key={generation} renderer={renderer} district={district} game={game} restart={restart} />
  </>
}

function Play({ renderer, district, game, restart }: { renderer: WebGLRenderer; district: District; game: Game; restart: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof startWalk> | null>(null)
  const [m, report] = useState(emptyReport)
  const [people, populate] = useState(residents)
  const [target, choose] = useState<string>()
  const [dialog, open] = useState<Person | 'help'>()
  const [failed, fail] = useState(false)
  const [state, dispatch] = useReducer(quest, game.state)
  const { postcards, xp } = inventory(state)
  const [journey, setJourney] = useState<Journey>(() => decodeJourney(game.extras.journey))
  const extras = useMemo(() => ({ journey: encodeJourney(journey) }), [journey.out, journey.back])
  const [shooting, shoot] = useState(false)
  const [lens, adjust] = useState(neutral)
  const [frame, inspect] = useState<Frame>()
  const [notice, notify] = useState('')
  const [ready, setReady] = useState(false)
  const [avatar, setAvatar] = useState('캐릭터를 불러오는 중…')
  const [running, setRunning] = useState(false)
  const [fast, setFast] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [settingsNote, noteSettings] = useState('')
  const { status, flush } = useSave(game, lab, state, ready, extras)

  useLayoutEffect(() => {
    const abort = new AbortController()
    let light: ReturnType<typeof lighting> | undefined
    ;(async () => {
      await initPhysics()
      const body = await loadAvatar(abort.signal).catch(error => {
        if (abort.signal.aborted) throw error
        console.error(error)
        return undefined
      })
      if (abort.signal.aborted) return body?.dispose()
      setAvatar(body ? '누리' : '캐릭터를 읽지 못해 캡슐로 표시합니다.')
      // 기본 노을(18시) 조명. 고정 구도용 카메라 자세는 첫 프레임에서 추적 카메라로 바뀐다.
      light = lighting(defaultSettings, false, district)
      light.update(sunset(defaultSettings))
      const sky = light
      let route = decodeJourney(game.extras.journey)
      lab.current = startWalk(renderer, host.current!, district, report, (scene, world) => {
        const crowd = neighborhood(scene, world, (list, selected) => {
          populate(list)
          choose(selected?.name)
        }, open)
        return {
          update(seconds, yaw, show) {
            sky.follow()
            crowd.update(seconds, yaw, show)
            const next = track(route, world.foot.x, world.foot.z)
            if (next !== route) setJourney(route = next)
          },
          interact: () => crowd.interact(),
          reset: () => crowd.reset(),
        }
      }, { view: light.view, avatar: body, allowWalk: true })
      lab.current.resume(game.point.x, game.point.z)
      lab.current.options(false, true)
      lab.current.pause(!!modal.current?.open)
      setReady(true)
    })().catch(error => {
      if (abort.signal.aborted) return
      console.error(error)
      fail(true)
    })
    return () => {
      abort.abort()
      flush()
      lab.current?.dispose()
      lab.current = null
      light?.dispose()
    }
  }, [district, renderer, game])

  useLayoutEffect(() => {
    lab.current?.pause(!!dialog || shooting)
    if (dialog) modal.current?.showModal()
    else modal.current?.close()
  }, [dialog, shooting])
  useLayoutEffect(() => {
    lab.current?.setView(shooting ? photoView(renderer, lens, inspect) : undefined)
  }, [shooting, lens, renderer])
  useLayoutEffect(() => {
    lab.current?.run(running)
    lab.current?.options(fast, true)
  }, [fast, running, ready])

  function toggleCamera() {
    adjust(neutral)
    notify('')
    shoot(value => !value)
  }
  function capture() {
    lab.current?.capture(photoView(renderer, lens, inspect, image => {
      if (image) {
        dispatch({ type: 'capture', image })
        shoot(false)
        notify('사진 확보 · 타워와 수면을 담았습니다.')
      } else notify('촬영 실패 · 두 지점이 모두 보여야 합니다.')
    }))
  }
  useLayoutEffect(() => {
    if (dialog || !ready) return
    function key(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyC' || (shooting && e.code === 'Escape')) toggleCamera()
      if (shooting && e.code === 'Space') {
        e.preventDefault()
        capture()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog, ready, shooting, lens, renderer])

  // 광장에서는 호숫가로, 호숫가에서는 광장으로 선택한 길을 따라 자동으로 걷는다.
  const here = inPlaza(m.x, m.z) ? 'plaza' : atLake(m.x, m.z) ? 'lake' : null
  function walk(route: Route) {
    lab.current?.start(route, here === 'lake', 'auto')
    flush()
  }
  const both = bothRoutes(journey)

  return <>
    <Header phase={9} onHelp={() => open('help')} />
    <main className="wrap pilot promenade npc play">
      <div className="heading">
        <div><div className="phase">PHASE 09 <span>/</span> L19</div><h1>자유 플레이 · 한 장의 엽서</h1></div>
        <div className="actions">
          <button disabled={!ready} onClick={toggleCamera}>{shooting ? '촬영 종료 · C' : '촬영 모드 · C'}</button>
        </div>
      </div>
      <div className="lab-grid">
        <section className="lab-stage" aria-label="노을의 광장과 호수">
          <div className="lab-canvas walk" ref={host} />
          {failed && <div className="lab-hidden" role="alert">도시를 열 수 없습니다. 새로고침해 주세요.</div>}
          {shooting ? <>
            <span className="walk-tip">{frame?.panorama ? '호수 전경 카메라' : '현재 위치 · 호숫가에서 전경 카메라 활성화'}</span>
            <button className="npc-talk" onClick={capture}>촬영 · Space</button>
          </> : <>
            <span className="walk-tip">{m.auto ? '자동 보행 중 · WASD로 직접 걷기' : 'WASD 이동 · Shift 달리기 · 드래그 회전 · Space 점프'}</span>
            <div className="walk-pad">
              {(['W', 'A', 'S', 'D'] as const).map(k => <button key={k} aria-pressed={m.keys.includes(k)}
                onPointerDown={e => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  lab.current?.press(e.pointerId, k)
                }}
                onLostPointerCapture={e => lab.current?.press(e.pointerId)}>{k}</button>)}
            </div>
            <button className="npc-talk" disabled={!target} onClick={() => lab.current?.interact()}>
              {target ? `${target} · E 대화` : '3m 안에서 바라보세요'}
            </button>
          </>}
        </section>
        <aside className="lab-panel">
          <section className="postcard" aria-label="의뢰 현황">
            <strong>{state.rewarded ? '보상 획득' : state.accepted ? '의뢰 진행 중' : '사진 의뢰'}</strong>
            <span>엽서 {postcards}장 · {xp} EXP</span>
            <p>{objective(state)}</p>
            <small className="save-state" role={status.startsWith('저장 실패') ? 'alert' : undefined}>{status}</small>
            {game.recovered && <small>저장 위치가 안전하지 않아 광장으로 복귀했습니다.</small>}
            {notice && (!state.rewarded || shooting) && <small role="status">{notice}</small>}
            {state.photo && !shooting && <figure>
              <img src={state.photo} alt="타워와 호수를 촬영한 사진" />
              <figcaption>{state.rewarded ? 'SEOUL SIM · 노을의 호수에서' : '보고할 사진'}</figcaption>
            </figure>}
          </section>
          {shooting ? <section className="lens">
            <strong>타워 상단 · {frame?.top}</strong>
            <strong>수면 · {frame?.water}</strong>
            {(['pan', 'tilt', 'zoom'] as const).map(axis => (
              <label key={axis}>{ {pan:'좌우', tilt:'상하', zoom:'확대'}[axis] }
                <input type="range" min={axis === 'zoom' ? 0.7 : -80} max={axis === 'zoom' ? 3 : 80}
                  step={axis === 'zoom' ? 0.1 : 1} value={lens[axis]}
                  onChange={e => { adjust({ ...lens, [axis]: Number(e.target.value) }); notify('') }} />
              </label>
            ))}
            <button onClick={() => { adjust(neutral); notify('') }}>구도 초기화</button>
          </section> : <>
            <section className="journey" aria-label="두 길 기록">
              <h2><RouteIcon />두 길 기록{both && <em>두 길 왕복</em>}</h2>
              <dl>
                <dt>갈 때</dt><dd>{routeName(journey.out)}</dd>
                <dt>올 때</dt><dd>{routeName(journey.back)}</dd>
              </dl>
              <div className="journey-walk">
                {([0, 1] as const).map(r => <button key={r} disabled={!ready || !here || m.auto}
                  onClick={() => walk(r)}><Footprints />{routes[r].name}로 {here === 'lake' ? '돌아오기' : '가기'}</button>)}
              </div>
              <label className="journey-fast"><input type="checkbox" checked={running} onChange={e => setRunning(e.target.checked)} />직접 이동 시 항상 달리기</label>
              <label className="journey-fast"><input type="checkbox" checked={fast} onChange={e => setFast(e.target.checked)} />자동 보행 4배속</label>
              <small>{here ? '광장이나 호숫가에서 길을 고르면 자동으로 걷습니다.' : '광장이나 호숫가에서 자동 보행을 고를 수 있습니다.'} 갈 때와 올 때 다른 길을 걸어 보세요.</small>
            </section>
            <a href="#jamsil-walk" className="map-link">잠실 거리 걷기</a>
            <div className="route-map">
              <h2>광장 지도<small>↑ 북쪽 · −Z</small></h2>
              <MapView district={district} m={m} people={people} />
              <p>▲ 내 위치 · X {m.x.toFixed(1)} / Z {m.z.toFixed(1)} m</p>
            </div>
            <section className="play-settings" aria-label="설정">
              <h2><Settings2 />설정</h2>
              <small>{avatar}{m.motion && ` · ${slots[m.motion]}`}</small>
              <button onClick={() => {
                const removed = resetExperiments()
                noteSettings(`실험 설정 ${removed.length}개를 지우고 도시를 기본값으로 돌렸습니다. 자유 플레이 진행은 그대로입니다.`)
              }}>실험 설정 초기화</button>
              {confirm ? <div className="play-confirm">
                <button className="danger" onClick={restart}><RotateCcw />기록 삭제 후 새로 시작</button>
                <button onClick={() => setConfirm(false)}>취소</button>
              </div> : <button onClick={() => setConfirm(true)}>자유 플레이 새로 시작</button>}
              {settingsNote && <small role="status">{settingsNote}</small>}
            </section>
          </>}
        </aside>
      </div>
    </main>
    <dialog ref={modal} onCancel={() => open(undefined)} aria-labelledby="npc-title">
      <article>
        <div className="phase">자유 플레이 · L19</div>
        <h2 id="npc-title">{dialog === 'help' ? '자유 플레이' : dialog?.name}</h2>
        <p>{dialog === 'help'
          ? '노을 진 광장에서 안내원 하늘의 사진 의뢰를 받으세요. 호숫가에서 타워와 수면을 함께 촬영한 뒤 광장으로 돌아와 보고합니다. 갈 때와 올 때 타워 길과 수변 길을 바꿔 걸으면 두 길 기록이 완성됩니다.'
          : dialog?.guide ? state.rewarded ? '덕분에 멋진 노을 엽서가 완성됐어요. 고마워요!'
            : '노을이 질 때 호숫가에서 타워 상단과 수면이 함께 보이는 사진을 찍어 주실래요? 엽서 한 장과 경험치 100을 드릴게요.'
            : dialog?.line}</p>
        {dialog === 'help' && <p>WASD로 걷고 Shift를 누른 채 이동하면 달립니다. 휠로 확대합니다. 진행은 이 브라우저의 자유 플레이 저장소에만 남습니다. 실험 화면의 시험 저장과 섞이지 않습니다.</p>}
        {dialog && dialog !== 'help' && dialog.guide && !state.rewarded &&
          (!state.accepted ? <button onClick={() => {
            dispatch({ type: 'accept' })
            if (!state.photo) open(undefined)
          }}>의뢰 수락</button> : state.photo ?
            <button onClick={() => { dispatch({ type: 'report' }); open(undefined) }}>사진 보고</button>
            : <p>호숫가에서 C를 눌러 촬영해 주세요.</p>)}
        <button onClick={() => open(undefined)}>닫기</button>
      </article>
    </dialog>
  </>
}
