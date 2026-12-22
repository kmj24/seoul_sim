import { EnvironmentTabs } from './EnvironmentTabs'
import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Bookmark,
  Camera,
  Clock3,
  Layers,
  LampFloor,
  Moon,
  RotateCcw,
  Sun,
  Sunset,
  X,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { currentSettings } from '../../systems/city/city'
import { aspect, presets, preset, readShot, storageKey as viewKey } from '../../systems/city/framing'
import {
  defaults,
  periods,
  readComparison,
  resolutions,
  storageKey,
  timeText,
  type Comparison,
} from '../../systems/environment/daylight'
import { startEnvironment, type Reading } from './stage'
import '../../components/lab.css'
import './environment.css'

function local(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export default function Environment({ renderer }: { renderer: WebGLRenderer }) {
  const [config, set] = useState(() => defaults(currentSettings))
  const [saved, store] = useState(() => readComparison(local(storageKey)))
  const [custom] = useState(() => readShot(local(viewKey)))
  const [status, notify] = useState('')
  const [m, report] = useState<Reading | null>(null)
  const [images, preview] = useState<string[]>([])
  const host = useRef<HTMLDivElement>(null),
    help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof startEnvironment> | null>(null)
  const { city, hour, resolution, roughness, view } = config
  useLayoutEffect(() => {
    const stage = startEnvironment(renderer, host.current!, config, report, preview)
    lab.current = stage
    return () => {
      lab.current = null
      stage.dispose()
    }
  }, [renderer, city])
  useLayoutEffect(() => lab.current?.set(config), [config])
  function update(changes: Partial<Comparison>) {
    set({ ...config, ...changes })
    notify('')
  }
  function choose(i: number) {
    if (i === 3 && custom) update({ view: i, city: custom.city, pose: custom.pose })
    else update({ view: i, pose: preset(i, city) })
  }
  function save() {
    store(config)
    try {
      localStorage.setItem(storageKey, JSON.stringify(config))
      notify('세 시간대의 비교 설정을 저장했어요.')
    } catch {
      notify('저장소를 사용할 수 없어 이 화면에서만 유지됩니다.')
    }
  }
  function restore() {
    if (!saved) return
    set(saved)
    notify('저장한 도시와 비교 설정을 복원했어요.')
  }
  const title = presets[view] ?? 'L09 저장 시점'
  const TimeIcon = hour >= 19 || hour <= 5 ? Moon : hour >= 16.5 || hour <= 7.5 ? Sunset : Sun

  return (
    <>
      <Header phase={5} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot lighting">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 05 <span>/</span> L10 · LIGHTING
            </div>
            <h1>정오와 노을, 밤</h1>
          </div>
          <div className="actions">
            <button
              onClick={() => {
                set(defaults(currentSettings))
                notify('')
              }}
            >
              <RotateCcw />
              초기화
            </button>
            <button className="save-light" onClick={save}>
              <Bookmark />
              비교 저장
            </button>
          </div>
        </div>
        <EnvironmentTabs lake={false} />
        <div className="lab-grid">
          <div className="light-controls">
            <section className="light-photos" aria-label="시간대별 도시 비교">
              <div className="lab-stage" style={{ aspectRatio: aspect }}>
                <div ref={host} className="lab-canvas" />
                <div className="light-caption">
                  <span>
                    <TimeIcon />
                    {timeText(hour)}
                  </span>
                  <span>
                    <Camera />
                    {title}
                  </span>
                </div>
              </div>
              <div className="light-strip">
                {periods.map(({ name, hour: t }, i) => (
                  <button
                    key={t}
                    aria-label={name}
                    aria-pressed={t === hour}
                    onClick={() => update({ hour: t })}
                  >
                    {images[i] && <img src={images[i]} alt="" />}
                    <span>
                      {name}
                      <small>{timeText(t)}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <aside className="lab-panel">
              <div className="adjust lighting-time">
                <label htmlFor="sun-hour">
                  <strong>
                    <Clock3 />
                    시간대
                  </strong>
                  <output>{timeText(hour)}</output>
                </label>
                <input
                  id="sun-hour"
                  type="range"
                  min="0"
                  max="24"
                  step=".25"
                  value={hour}
                  aria-valuetext={timeText(hour)}
                  onChange={(e) => update({ hour: +e.target.value })}
                />
                <p>
                  <span>00시</span>
                  <span>06시</span>
                  <span>12시</span>
                  <span>18시</span>
                  <span>24시</span>
                </p>
              </div>
              <div className="adjust">
                <strong>
                  <Camera />
                  촬영 위치
                </strong>
                <div>
                  {presets.map((name, i) => (
                    <button key={name} aria-pressed={view === i} onClick={() => choose(i)}>
                      {name}
                    </button>
                  ))}
                </div>
                {custom && (
                  <button className="custom-view" aria-pressed={view === 3} onClick={() => choose(3)}>
                    L09 저장 시점 · 시드 {custom.city.seed}
                  </button>
                )}
                <p>
                  시드 {city.seed} · 일반 {city.count}동 · 높이 {city.heightScale}배
                </p>
              </div>
              <div className="adjust">
                <strong>
                  <Layers />
                  그림자 해상도
                </strong>
                <div>
                  {resolutions.map((r) => (
                    <button
                      key={r}
                      aria-pressed={r === resolution}
                      onClick={() => update({ resolution: r })}
                    >
                      {r || '끄기'}
                    </button>
                  ))}
                </div>
                <p>
                  {!resolution
                    ? '그림자 끔'
                    : m?.span
                      ? `수평 범위 ${m.span}m · 픽셀당 ${((m.span / resolution) * 100).toFixed(1)}cm`
                      : '해가 지면 태양 그림자는 꺼집니다.'}
                </p>
              </div>
              <div className="adjust">
                <label htmlFor="tower-roughness">
                  타워 거칠기<output>{roughness.toFixed(2)}</output>
                </label>
                <input
                  id="tower-roughness"
                  type="range"
                  min=".06"
                  max="1"
                  step=".01"
                  value={roughness}
                  onChange={(e) => update({ roughness: +e.target.value })}
                />
                <p>
                  매끈함<span>지면 거칠기 0.92</span>
                </p>
              </div>
              <div className="light-restore">
                <button disabled={!saved} onClick={restore}>
                  <RotateCcw />
                  저장한 비교 복원
                </button>
                <p role="status">
                  {status ||
                    (saved
                      ? `저장본 · 시드 ${saved.city.seed} · ${presets[saved.view] ?? 'L09 저장 시점'}`
                      : '세 시간대의 구도와 재질 설정을 함께 저장합니다.')}
                </p>
              </div>
            </aside>
          </div>
          <div className="readings">
            <div>
              <strong>
                <Sun />
                태양 고도
              </strong>
              <b>{m?.altitude.toFixed(1)}°</b>
              <small>가상 태양 · 지평선 0°</small>
            </div>
            <div>
              <strong>환경광 세기</strong>
              <b>{m?.ambient.toFixed(2)}</b>
              <small>하늘과 지면의 간접광</small>
            </div>
            <div>
              <strong>
                <LampFloor />
                가로등 밝기
              </strong>
              <b>{Math.round((m?.brightness ?? 0) * 100)}%</b>
              <small>점등 {m?.lit}개</small>
            </div>
            <div>
              <strong>조명 객체</strong>
              <b>{m?.lights}개</b>
              <small>그리기 호출 {m?.draws}회</small>
            </div>
          </div>
        </div>
        <div className="study">
          <section>
            <h2>구도 고정</h2>
            <p>
              세 사진을 번갈아 눌러 같은 건물의 밝은 면과 그늘을 비교하세요. 촬영 위치를 바꾸면 세 사진이
              함께 바뀝니다.
            </p>
          </section>
          <section>
            <h2>그림자 한 픽셀</h2>
            <p>
              정오의 광장에서 512와 2048을 비교해 보세요. 같은 범위라면 한 픽셀이 맡는 길이가 4분의 1로
              줄어듭니다.
            </p>
          </section>
          <section>
            <h2>가로등과 광원</h2>
            <p>
              밤의 산책로에서 전구를 살펴보세요. 모든 가로등은 빛나고, 그중 네 곳에만 주변을 비추는
              점광원이 있습니다.
            </p>
          </section>
        </div>
      </main>
      <dialog ref={help} aria-label="빛 실험 안내">
        <article>
          <div className="phase">
            PHASE 05 · L10
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>한 도시에서 빛만 바꾸려면?</h2>
          <ol>
            {[
              '정오·노을·밤의 사진을 누르거나 시간 슬라이더를 15분씩 움직이세요. 학습용 태양은 05시에 뜨고 19시에 집니다.',
              '해가 낮아지면 긴 그림자를 담기 위해 그림자 범위가 넓어집니다. 같은 시간에 해상도만 바꿔 픽셀당 길이를 비교하세요.',
              '거칠기는 표면에서 빛이 퍼지는 정도입니다. 타워만 바꾸고 거친 지면과 비교하세요. 보는 각도와 빛의 방향에 따라 차이가 작을 수 있습니다.',
              '비교 저장은 도시와 카메라, 시간, 그림자 해상도와 재질을 브라우저에 한 세트 저장합니다. 복원할 때 세 사진을 다시 그립니다. L09 저장본은 그대로 유지됩니다.',
            ].map((v, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {v}
              </li>
            ))}
          </ol>
          <p>
            조명 객체는 방향광과 반구광 각 하나, 점광원 네 개입니다. 시간대를 반복해서 바꾼 뒤에도 개수가
            유지되는지 확인하세요.
          </p>
        </article>
      </dialog>
    </>
  )
}
