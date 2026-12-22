import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Activity,
  Camera,
  Clock3,
  Headphones,
  RotateCcw,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { aspect } from '../../systems/city/framing'
import { EnvironmentTabs } from './EnvironmentTabs'
import { periods, timeText } from '../../systems/environment/daylight'
import { ambience, listener, sourceCount, walkLength } from './ambience'
import { initial, lakeStage, views, type Score } from './lakeStage'
import { readScore, storeScore } from './lastScore'
import { trials, samples } from './benchmark'
import '../../components/lab.css'
import './environment.css'
import './lake.css'

function Listening() {
  const [sound] = useState(() => ambience())
  const [state, set] = useState<'off' | 'starting' | 'playing' | 'error'>('off')
  const [distance, move] = useState(0)
  const [volume, changeVolume] = useState(50)
  const generation = useRef(0)
  const mix = listener(distance)
  const share = Math.round(mix.shore * 100)
  function mute() {
    ++generation.current
    sound.stop()
    set('off')
  }
  useLayoutEffect(() => {
    function hide() {
      if (document.hidden) mute()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      ++generation.current
      sound.stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [sound])
  const on = state === 'starting' || state === 'playing'
  async function toggle() {
    if (on) return mute()
    const id = ++generation.current
    set('starting')
    try {
      await sound.start()
      if (id === generation.current) set('playing')
    } catch {
      if (id === generation.current) set('error')
    }
  }
  return (
    <section className="adjust lake-audio">
      <div>
        <strong>
          <Headphones />
          환경음
        </strong>
        <button onClick={toggle} aria-pressed={on}>
          {on ? (
            <>
              <VolumeX />
              음소거
            </>
          ) : (
            <>
              <Volume2 />
              소리 켜기
            </>
          )}
        </button>
      </div>
      <label htmlFor="listen">
        청취 위치{' '}
        <output>
          {distance} / {walkLength} m
        </output>
      </label>
      <input
        id="listen"
        type="range"
        min={0}
        max={walkLength}
        value={distance}
        onChange={(e) => {
          const d = e.target.valueAsNumber
          move(d)
          sound.move(d)
        }}
      />
      <p>
        <b>광장 {100 - share}%</b>
        <b>호수 {share}%</b>
      </p>
      <div className="lake-mix">
        <i style={{ width: 100 - share + '%' }} />
      </div>
      <label htmlFor="volume">
        전체 음량 <output>{volume}%</output>
      </label>
      <input
        id="volume"
        type="range"
        min={0}
        max={100}
        value={volume}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          changeVolume(v)
          sound.volume(v / 100)
        }}
      />
      <p role="status">
        {state === 'error' ? (
          '재생 실패 · 브라우저 소리 권한을 확인하세요.'
        ) : state === 'starting' ? (
          '소리 준비 중…'
        ) : (
          <>
            재생 음원 {sourceCount()}개 <span>물가까지 {mix.shoreDistance} m</span>
          </>
        )}
      </p>
    </section>
  )
}

export default function LakeLab({ renderer }: { renderer: WebGLRenderer }) {
  const [config, set] = useState(initial)
  const [trial, progress] = useState(-1)
  const [score, showScore] = useState<Score | undefined>(readScore)
  const [notice, notify] = useState('')
  const preview = useRef<HTMLDialogElement>(null)
  const [photo, selectPhoto] = useState(0)
  function finish(result: Score | null) {
    if (!result) {
      notify('측정을 중단했습니다.')
      return
    }
    showScore(result)
    notify(
      storeScore(result)
        ? '측정 완료 · 이 탭에 최근 결과를 저장했습니다.'
        : '측정 완료 · 이 화면에서만 결과를 볼 수 있습니다.',
    )
  }
  const host = useRef<HTMLDivElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const stage = useRef<ReturnType<typeof lakeStage> | null>(null)
  useLayoutEffect(() => {
    const lab = lakeStage(renderer, host.current!, progress, finish)
    stage.current = lab
    return () => {
      stage.current = null
      lab.dispose()
    }
  }, [renderer])
  useLayoutEffect(() => stage.current?.set(config), [config])
  const busy = trial >= 0
  const current = busy ? { ...initial, ...trials[trial] } : config
  return (
    <>
      <Header phase={5} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot lighting lake">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 05 <span>/</span> L11 · LAKE
            </div>
            <h1>호수와 음향</h1>
          </div>
          <div className="actions">
            <button
              disabled={busy}
              onClick={() => {
                set(initial)
                showScore(undefined)
                storeScore()
                notify('')
              }}
            >
              <RotateCcw />
              화면 초기화
            </button>
            <button
              className="save-light"
              onClick={() => {
                if (busy) stage.current?.cancel()
                else {
                  stage.current?.run()
                }
              }}
            >
              <Activity />
              {busy ? '측정 중단' : '성능 비교'}
            </button>
          </div>
        </div>
        <EnvironmentTabs lake />
        <div className="lab-grid">
          <div className="light-controls">
            <section className="lake-view" aria-label="호수 관찰">
              <div className="lab-stage" style={{ aspectRatio: aspect }}>
                <div className="lab-canvas" ref={host} />
                <div className="light-caption">
                  <span>
                    <Clock3 />
                    {timeText(current.hour)}
                  </span>
                  <span>
                    <Camera />
                    {views[current.view]}
                  </span>
                </div>
              </div>
              <div className="lake-presets adjust">
                <div>
                  {views.map((name, i) => (
                    <button
                      key={name}
                      disabled={busy}
                      aria-pressed={current.view === i}
                      onClick={() => set({ ...config, view: i })}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <aside className="lab-panel">
              <section className="adjust">
                <strong>
                  <Clock3 />
                  시간대
                </strong>
                <div>
                  {periods.map(({ hour, name }) => (
                    <button
                      key={name}
                      disabled={busy}
                      aria-pressed={current.hour === hour}
                      onClick={() => set({ ...config, hour })}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </section>
              <section className="adjust">
                <strong>
                  <Waves />
                  환경 효과
                </strong>
                <div className="lake-switches">
                  {(
                    [
                      ['waves', '물결'],
                      ['mirror', '수면 반사'],
                      ['fog', '안개'],
                      ['shadow', '그림자'],
                    ] as const
                  ).map(([key, label]) => {
                    const night = key === 'shadow' && current.hour === 22
                    return (
                      <button
                        key={key}
                        aria-pressed={current[key] && !night}
                        disabled={busy || night}
                        onClick={() => set({ ...config, [key]: !config[key] })}
                      >
                        {label}
                        <i />
                      </button>
                    )
                  })}
                </div>
                {current.hour === 22 && <p>밤에는 태양 그림자가 사라집니다.</p>}
              </section>
              <Listening />
            </aside>
          </div>
          <section className="lake-score" aria-label="성능 비교 결과">
            <h2>
              <Activity />
              프레임 간격 <small>{score?.pixels}</small>
            </h2>
            <p role="status">
              {busy
                ? '측정 중 · ' + (trial + 1) + '/3 · ' + trials[trial].name
                : notice ||
                  (score
                    ? '최근 측정 결과입니다.'
                    : '성능 비교를 누르면 세 조건을 차례로 측정합니다.')}{' '}
              호숫가 · 18시 · 조건당 {samples}프레임
            </p>
            {score && (
              <div className="lake-strip">
                {score.images.map((image, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      selectPhoto(i)
                      preview.current?.showModal()
                    }}
                  >
                    <img src={image} alt={trials[i].name + ' 비교 화면'} />
                    <span>{trials[i].name} · 확대</span>
                  </button>
                ))}
              </div>
            )}
            {score && (
              <table>
                <thead>
                  <tr>
                    <th>조건</th>
                    <th>평균</th>
                    <th>P95</th>
                    <th>그리기 호출</th>
                  </tr>
                </thead>
                <tbody>
                  {score.results.map((row, i) => (
                    <tr key={i}>
                      <th>{trials[i].name}</th>
                      <td>{row.mean.toFixed(2)} ms</td>
                      <td>{row.p95.toFixed(2)} ms</td>
                      <td>{row.draws}회</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {score && (
              <p>
                사진을 누르면 확대됩니다. P95는 프레임 간격의 95백분위입니다. 화면 주사율과 브라우저
                부하도 결과에 영향을 줍니다.
              </p>
            )}
          </section>
        </div>
      </main>
      <dialog ref={preview} className="capture" aria-label="비교 사진 확대">
        {score && (
          <article>
            <div className="phase">
              18시 · {trials[photo].name}
              <button aria-label="사진 닫기" onClick={() => preview.current?.close()}>
                <X />
              </button>
            </div>
            <img src={score.images[photo]} alt={trials[photo].name + ' 확대 사진'} />
            <a
              href={score.images[photo]}
              download={
                'lake-' +
                (photo + 1) +
                (score.images[photo].startsWith('data:image/png') ? '.png' : '.webp')
              }
            >
              사진 저장
            </a>
          </article>
        )}
      </dialog>
      <dialog ref={help} aria-label="호수 실험 안내">
        <article>
          <div className="phase">
            PHASE 05 · L11
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>반사와 소리를 따로 관찰하려면?</h2>
          <ol>
            {[
              '호숫가에서 물결을 끄고 수면 반사를 전환해 보세요. 물에 비친 건물 윤곽과 수면 자체의 색을 구분할 수 있습니다. 안개는 먼 건물일수록 강하게 보입니다.',
              '소리 켜기를 누르고 청취 위치를 오른쪽으로 움직이세요. 카메라는 그대로 두고 수변 길 88m를 따라 광장의 교통음과 물소리의 볼륨을 섞습니다. 음소거하면 두 음원이 모두 종료됩니다.',
              '성능 비교는 호숫가의 노을로 이동해 물결을 한 순간에 고정합니다. 조건마다 처음 8프레임은 건너뜁니다. 화면 크기를 바꾸거나 탭을 숨기면 측정이 중단됩니다.',
            ].map((text, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {text}
              </li>
            ))}
          </ol>
          <p>
            현재 300m 가상 구역을 사용합니다. 환경음은 브라우저에서 합성합니다. 화면 초기화는 이 탭의
            측정 결과도 지웁니다.
          </p>
        </article>
      </dialog>
    </>
  )
}
