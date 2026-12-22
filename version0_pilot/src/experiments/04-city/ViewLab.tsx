import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Camera,
  Check,
  Crosshair,
  RotateCcw,
  Scan,
  TreePine,
  LampFloor,
  ArrowLeftRight,
  X,
  Bookmark,
  RefreshCw,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { CityTabs } from './CityTabs'
import { currentSettings, rememberCity } from '../../systems/city/city'
import { routes } from '../../systems/city/district'
import {
  preset,
  presets,
  initialOptions,
  readShot,
  samePose,
  storageKey,
  aspect,
  type Shot,
  type Options,
} from '../../systems/city/framing'
import { startView, type Reading } from './viewStage'
import '../../components/lab.css'
import './viewLab.css'

function initial(): Shot {
  return { version: 1, city: currentSettings, pose: preset(0, currentSettings), options: initialOptions }
}
function load() {
  try {
    return readShot(localStorage.getItem(storageKey))
  } catch {
    return null
  }
}
export default function ViewLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null),
    help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof startView> | null>(null)
  const [scene, replace] = useState(initial)
  const [saved, store] = useState(load)
  const [opt, setOpt] = useState(scene.options)
  const [m, show] = useState<Reading | null>(null)
  const [pins, pin] = useState(false)
  const [message, notify] = useState('')
  const [restored, restore] = useState(false)
  useLayoutEffect(() => {
    const stage = startView(renderer, host.current!, scene, show)
    lab.current = stage
    return () => {
      stage.dispose()
      lab.current = null
    }
  }, [renderer, scene])
  function change(o: Partial<Options>) {
    const next = { ...opt, ...o }
    setOpt(next)
    lab.current?.options(next)
  }
  function reset() {
    pin(false)
    const next = initial()
    replace(next)
    setOpt(next.options)
    restore(false)
    notify('')
  }
  function save() {
    if (!lab.current) return
    const shot: Shot = { version: 1, city: scene.city, pose: lab.current.pose(), options: opt }
    store(shot)
    restore(false)
    try {
      localStorage.setItem(storageKey, JSON.stringify(shot))
      notify('이 브라우저에 시점을 저장했어요.')
    } catch {
      notify('저장소를 사용할 수 없어 이 화면에서만 유지됩니다.')
    }
  }
  function rebuild() {
    if (!saved) return
    rememberCity(saved.city)
    // 새 객체로 교체해 같은 저장본을 연속해서 불러와도 실제 모델을 다시 만든다.
    replace({ ...saved })
    setOpt(saved.options)
    restore(true)
    notify('')
  }
  const match = !!(
    saved &&
    m &&
    samePose(saved.pose, m.pose) &&
    saved.city.seed === scene.city.seed &&
    saved.city.count === scene.city.count &&
    saved.city.heightScale === scene.city.heightScale &&
    saved.options.trees === opt.trees &&
    saved.options.lamps === opt.lamps &&
    saved.options.trail === opt.trail &&
    saved.options.back === opt.back
  )
  return (
    <>
      <Header phase={4} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot vista">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 04 <span>/</span> CITY VIEW
            </div>
            <h1>타워와 호수</h1>
          </div>
          <div className="actions">
            <button onClick={reset}>
              <RotateCcw />
              초기화
            </button>
            <button className="save-shot" onClick={save}>
              <Bookmark />
              시점 저장
            </button>
          </div>
        </div>
        <CityTabs view />
        <div className="lab-grid">
          <div className="photo-column">
            <section className="lab-stage" aria-label="도시 촬영" style={{ aspectRatio: aspect }}>
              <div ref={host} className="lab-canvas" />
              <div className="finder">
                <span className={m?.both ? 'framed' : ''}>
                  {m?.both ? <Check /> : <Scan />}
                  {m?.both ? '타워와 수면 포착' : '구도 조정 중'}
                </span>
                <span>{m?.pose.fov}°</span>
              </div>
              {pins &&
                m?.markers.map(({ x, y, name }) => (
                  <span
                    aria-hidden="true"
                    key={name}
                    className="target-marker"
                    style={{ left: x + '%', top: y + '%' }}
                  >
                    <b>{name}</b>
                  </span>
                ))}
              <div className="frame-corners" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
            </section>
            <div className="frame-report">
              <button aria-pressed={pins} onClick={() => pin(!pins)}>
                <Crosshair />
                기준점
              </button>
              <span>
                타워 상단 <b>{m?.top}</b>
              </span>
              <span>
                수면 <b>{m?.water}</b>
              </span>
            </div>
          </div>
          <aside className="lab-panel">
            <div className="adjust">
              <h2>
                <Camera />
                촬영 위치
              </h2>
              <div>
                {presets.map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={!!m && samePose(m.pose, preset(i, scene.city))}
                    onClick={() => lab.current?.setPose(preset(i, scene.city))}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <label htmlFor="view-fov">
                수직 화각<output>{m?.pose.fov}°</output>
              </label>
              <input
                id="view-fov"
                type="range"
                min={32}
                max={100}
                value={m?.pose.fov ?? 68}
                onChange={(e) => lab.current?.fov(+e.target.value)}
              />
              <p>드래그로 회전 · 휠로 거리 조절</p>
            </div>
            <div className="adjust">
              <strong>거리 소품</strong>
              <div>
                <button aria-pressed={opt.trees} onClick={() => change({ trees: !opt.trees })}>
                  <TreePine />
                  가로수 {m?.trees}그루
                </button>
                <button aria-pressed={opt.lamps} onClick={() => change({ lamps: !opt.lamps })}>
                  <LampFloor />
                  가로등 {m?.lamps}개
                </button>
              </div>
            </div>
            <div className="adjust">
              <strong>보행 경로</strong>
              <div>
                {['숨김', ...routes.map((r) => r.name)].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={opt.trail === i - 1}
                    onClick={() => change({ trail: i - 1 })}
                  >
                    {i > 0 && <i style={{ background: routes[i - 1].color }} />}
                    {label}
                  </button>
                ))}
              </div>
              {opt.trail !== -1 && (
                <button className="swap" onClick={() => change({ back: !opt.back })}>
                  <ArrowLeftRight />
                  {opt.back ? '호수 → 광장' : '광장 → 호수'} · 방향 전환
                </button>
              )}
            </div>
            <div className="recall">
              <button disabled={!saved} onClick={rebuild}>
                <RefreshCw />
                저장한 시점으로 재생성
              </button>
              <p role="status">
                {restored && match
                  ? '재생성 완료 · 저장한 시점과 일치'
                  : (match && message) ||
                    (saved
                      ? `저장본 · 시드 ${saved.city.seed} · 화각 ${saved.pose.fov}°`
                      : '시점을 저장하면 같은 도시와 구도를 불러올 수 있어요.')}
              </p>
            </div>
          </aside>
          <div className="readings">
            <div>
              <strong>도시 시드</strong>
              <b>{scene.city.seed}</b>
              <small>
                일반 {scene.city.count}동 · 높이 {scene.city.heightScale}배
              </small>
            </div>
            <div>
              <strong>카메라 위치</strong>
              <b>{m?.pose.position.map((v) => v.toFixed(1)).join(', ')}</b>
              <small>X, Y, Z · m</small>
            </div>
            <div>
              <strong>바라보는 점</strong>
              <b>{m?.pose.target.map((v) => v.toFixed(1)).join(', ')}</b>
              <small>X, Y, Z · m</small>
            </div>
            <div>
              <strong>그리기 호출</strong>
              <b>{m?.draws}회</b>
              <small>그림자 포함 · 프레임당</small>
            </div>
          </div>
        </div>
        <section className="study">
          <section>
            <h2>구도 재현</h2>
            <p>
              호수 전경을 저장한 뒤 광장으로 이동하세요. 재생성하면 도시와 카메라, 소품과 경로 설정을
              함께 복원합니다.
            </p>
          </section>
          <section>
            <h2>가림 판정</h2>
            <p>
              기준점을 눌러 타워 높이의 92% 지점과 수면 한 점을 확인하세요. 나뭇잎 사이로 기준점이
              가려져도 판정은 유지됩니다.
            </p>
          </section>
          <section>
            <h2>반복 그리기</h2>
            <p>
              광장에서 가로수를 껐다 켜고 호출 수를 비교하세요. 줄기와 잎을 각각 한 묶음으로 그립니다.
            </p>
          </section>
        </section>
      </main>
      <dialog ref={help} aria-label="조망 실험 안내">
        <article>
          <div className="phase">
            PHASE 04 · L09
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>같은 구도를 다시 만들려면?</h2>
          <ol>
            {[
              '호수 전경에서 타워 상단과 수면이 모두 보이는지 확인하세요. 화각을 줄이면 화면의 가장자리가 잘립니다.',
              '시점 저장은 이 브라우저에 카메라와 도시 설정 한 개를 기억합니다. 다시 저장하면 이전 설정을 교체합니다.',
              '광장이나 산책로에서 나무와 가로등을 켜고 끄세요. 가림 검사는 식생을 제외하고 건물과 지형, 표시 중인 가로등을 확인합니다.',
              '두 길의 진행 방향을 바꿔 보세요. 직접 걸으려면 L08에서 경로와 방향을 선택하세요.',
            ].map((t, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          <p>
            촬영 조건은 L07에서 선택한 도시를 따릅니다. 저장한 시점으로 재생성하면 L07과 L08의 도시
            설정도 함께 복원됩니다.
          </p>
        </article>
      </dialog>
    </>
  )
}
