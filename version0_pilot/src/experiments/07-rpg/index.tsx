import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { inventory, objective, quest } from './quest'
import { loadGame, type Game } from './save'
import { useSave } from './useSave'
import { neutral, photoView, type Frame } from './photo'
import type { WebGLRenderer } from 'three'
import { Compass, RotateCcw } from 'lucide-react'
import { Header } from '../../components/Header'
import { initPhysics } from '../03-physics/physics'
import { currentSettings } from '../04-city/city'
import { land, lake, plaza, overlook, type District } from '../04-city/district'
import { startWalk, emptyReport, type Report } from '../04-city/walkStage'
import { residents, type Person } from './people'
import { neighborhood } from './stage'
import '../../components/lab.css'
import '../02-character/walk.css'
import '../04-city/walkLab.css'
import './npc.css'

function MapView({ district, m, people }: { district: District; m: Report; people: Person[] }) {
  const [x, z] = plaza
  const half = Math.max(32, Math.abs(m.z - z) + 5, (Math.abs(m.x - x) + 5) / 1.4)
  const unit = half / 32
  return (
    <svg className="district-map" role="img" aria-label="북쪽이 위인 광장 지도"
      viewBox={[-half * 1.4, -half, half * 2.8, half * 2].join(' ')}>
      <g transform={`translate(${-x} ${-z})`}>
        <rect x="-150" y="-150" width="300" height="300" fill="#edf2f7" />
        <path d="M-90 -150V150M-30 -150V94M30 -150V94M90 -150V150M-150 -90H150M-150 -30H150M-150 30H150M-86 87H86" stroke="#d6e0ef" strokeWidth="6" />
        <rect x={lake.left} y={lake.near} width={lake.right-lake.left} height={lake.far-lake.near} fill="#87dce6" />
        {district.buildings.map(b => <rect key={b.id} x={b.position.x-b.width/2} y={b.position.z-b.depth/2}
          width={b.width} height={b.depth} rx="1" fill="#bacadc" />)}
        <rect x={lake.left} y={lake.near - 12} width={lake.right - lake.left} height="12" fill="#15bea1" opacity=".18" />
        <text x={x + 5} y={overlook[1] + 1} fontSize="4" fill="#055849">수변 촬영 구역</text>
        {people.map(p => <circle key={p.name} aria-label={p.name} cx={p.x} cy={p.z} r={1.25*unit}
          fill={p.color} stroke="white" strokeWidth={0.4*unit} />)}
        <g aria-label="내 위치" transform={`translate(${m.x} ${m.z}) scale(${unit}) rotate(${-m.yaw})`}>
          <path d="M0 -2.4 L-1.6 1.6 L0 1 L1.6 1.6 Z" fill="#ff862e" stroke="#753c13" strokeWidth=".35" />
        </g>
      </g>
    </svg>
  )
}

export default function Neighborhood({ renderer }: { renderer: WebGLRenderer }) {
  const [district] = useState(() => land(currentSettings))
  const [game, setGame] = useState<Game>()
  useEffect(() => {
    let active = true
    let opened: Game | undefined
    loadGame(district).then(result => {
      if (!active) return result.close()
      opened = result
      setGame(result)
    })
    return () => {
      active = false
      opened?.close()
    }
  }, [district])
  if (!game) return <main className="wrap">광장 기록을 불러오는 중…</main>
  return <Play renderer={renderer} district={district} game={game} />
}

function Play({ renderer, district, game }: { renderer: WebGLRenderer; district: District; game: Game }) {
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
  const [shooting, shoot] = useState(false)
  const [lens, adjust] = useState(neutral)
  const [frame, inspect] = useState<Frame>()
  const [notice, notify] = useState('')
  const [ready, setReady] = useState(false)
  const { status, flush } = useSave(game, lab, state, ready)
  function travel(route: number, back: boolean) {
    lab.current?.start(route, back, 'manual')
    flush()
  }
  useLayoutEffect(() => {
    let cancelled = false
    initPhysics().then(() => {
      if (cancelled) return
      lab.current = startWalk(renderer, host.current!, district, report, (scene, world) =>
        neighborhood(scene, world, (list, selected) => {
          populate(list)
          choose(selected?.name)
        }, open))
      lab.current.resume(game.point.x, game.point.z)
      lab.current.options(false, false)
      lab.current.pause(!!modal.current?.open)
      setReady(true)
    }).catch(error => {
      if (!cancelled) {
        console.error(error)
        fail(true)
      }
    })
    return () => {
      cancelled = true
      flush()
      lab.current?.dispose()
      lab.current = null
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
      } else {
        notify('촬영 실패 · 두 지점이 모두 보여야 합니다.')
      }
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

  return <>
    <Header phase={7} onHelp={() => open('help')} />
    <main className="wrap pilot promenade npc">
      <div className="heading">
        <div><div className="phase">PHASE 07 <span>/</span> L16</div><h1>한 장의 엽서</h1></div>
        <div className="actions">
          <button disabled={!ready} onClick={toggleCamera}>{shooting ? '촬영 종료 · C' : '촬영 모드 · C'}</button>
          {!shooting && <>
            <button disabled={!ready} onClick={() => travel(1, true)}>호수 전망점</button>
            <button disabled={!ready} onClick={() => travel(0, false)}><RotateCcw />광장으로</button>
          </>}
        </div>
      </div>
      <div className="lab-grid">
        <section className="lab-stage" aria-label="광장 산책">
          <div className="lab-canvas walk" ref={host} />
          {failed && <div className="lab-hidden" role="alert">도시를 열 수 없습니다. 새로고침해 주세요.</div>}
          {shooting ? <>
            <span className="walk-tip">{frame?.panorama ? '호수 전경 카메라' : '현재 위치 · 호숫가에서 전경 카메라 활성화'}</span>
            <button className="npc-talk" onClick={capture}>촬영 · Space</button>
          </> : <>
          <span className="walk-tip">WASD 이동 · 드래그 회전 · 휠 확대</span>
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
              <figcaption>{state.rewarded ? 'SEOUL SIM · 호수에서' : '보고할 사진'}</figcaption>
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
          <div className="route-map">
            <h2><Compass />광장 지도<small>↑ 북쪽 · −Z</small></h2>
            <MapView district={district} m={m} people={people} />
            <p>▲ 내 위치 · X {m.x.toFixed(1)} / Z {m.z.toFixed(1)} m</p>
          </div>
          <div className="npc-list">
            {people.map(p => <div key={p.name}>
              <i style={{ background: p.color }} />{p.name}
              <span>{Math.hypot(m.x-p.x, m.z-p.z).toFixed(1)} m</span>
            </div>)}
          </div>
          </>}
        </aside>
      </div>
    </main>
    <dialog ref={modal} onCancel={() => open(undefined)} aria-labelledby="npc-title">
      <article>
        <div className="phase">광장 · L16</div>
        <h2 id="npc-title">{dialog === 'help' ? 'NPC와 지도' : dialog?.name}</h2>
        <p>{dialog === 'help'
          ? '주황색 화살표는 내 위치와 시선입니다. 위쪽이 북쪽입니다. 사람을 향해 3m 안으로 다가가세요. 머리 위 표시가 금색이 되면 E 키나 대화 버튼을 누르세요. 벽 뒤에 있는 사람과는 대화할 수 없습니다.'
          : dialog?.guide ? state.rewarded ? '덕분에 멋진 엽서가 완성됐어요. 고마워요!'
            : '호숫가에서 타워 상단과 수면이 함께 보이는 사진을 찍어 주실래요? 엽서 한 장과 경험치 100을 드릴게요.'
            : dialog?.line}</p>
        {dialog === 'help' && <p>광장에서 남쪽으로 25m 걷거나 호수 전망점으로 이동하세요. C로 촬영 모드를 열고 Space로 촬영합니다. 의뢰 전에 찍은 사진도 인정됩니다.</p>}
        {dialog && dialog !== 'help' && dialog.guide && !state.rewarded &&
          (!state.accepted ? <button onClick={() => {
            dispatch({ type: 'accept' })
            if (!state.photo) open(undefined)
          }}>의뢰 수락</button> : state.photo ?
            <button onClick={() => { dispatch({ type: 'report' }); open(undefined) }}>사진 보고</button>
            : <p>호수 전망점에서 C를 눌러 촬영해 주세요.</p>)}
        <button onClick={() => open(undefined)}>닫기</button>
      </article>
    </dialog>
  </>
}
