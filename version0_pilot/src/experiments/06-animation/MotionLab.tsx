import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import {
  Activity,
  ArrowUp,
  Box,
  Camera,
  ChevronRight,
  FileUp,
  Footprints,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  X,
} from 'lucide-react'
import { Header } from '../../components/Header'
import { initPhysics, dt } from '../../systems/physics/physics'
import { decodeCharacter, discard, maxFile } from '../../systems/animation/character'
import { slotKeys, slots, decode, storageKey } from '../../systems/animation/profile'
import { autoMap, type Sample, type Trial } from '../../systems/animation/motion'
import { angles } from './track'
import { startMotion, config, type Status, type Setup } from './motionStage'
import '../../components/lab.css'
import '../03-physics/course.css'
import './motion.css'

const trials = { walk: '10m 걷기', run: '10m 달리기', jump: '점프 · 착지' }
const views = ['입체', '측면', '정면', '후면']
const mm = (value: number | null | undefined) => (value == null ? '—' : value.toFixed(2) + ' mm')
const pct = (n: number) => Math.round(n * 100) + '%'
type Source = File | 'moa' | null
type Props = { renderer: WebGLRenderer }
export default function MotionLab({ renderer }: Props) {
  const host = useRef<HTMLDivElement>(null),
    help = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null)
  const lab = useRef<ReturnType<typeof startMotion> | null>(null)
  const [status, report] = useState<Status | null>(null)
  const [file, choose] = useState<Source>(null),
    [attempt, retry] = useState(0)
  const [model, name] = useState(''),
    [note, say] = useState(''),
    [error, fail] = useState('')
  const [busy, loading] = useState(true),
    [options, set] = useState(config)
  const [samples, save] = useState<Sample[]>([])
  const [camera, look] = useState(0)
  const [bones, hasBones] = useState(true)
  const [original, defaultModel] = useState(true)
  useLayoutEffect(() => {
    const abort = new AbortController()
    loading(true)
    fail('')
    async function load() {
      await initPhysics()
      if (abort.signal.aborted) return
      const filename = file === 'moa' ? 'moa.glb' : (file?.name ?? 'nuri-motion.glb')
      let data: ArrayBuffer
      if (file && file !== 'moa') {
        if (!/\.glb$/i.test(file.name) || file.size > maxFile)
          throw Error('64MB 이하의 GLB 파일을 선택하세요.')
        data = await file.arrayBuffer()
      } else {
        const response = await fetch(import.meta.env.BASE_URL + 'models/' + filename, {
          signal: abort.signal,
        })
        if (!response.ok) throw Error('예제 모델을 읽을 수 없습니다.')
        data = await response.arrayBuffer()
      }
      if (abort.signal.aborted) return
      const character = await decodeCharacter(data, filename)
      if (abort.signal.aborted) {
        discard(character.model)
        return
      }
      const setup: Setup = { file: character, nuri: !file }
      let message = '누리 · 제자리 동작 5개'
      if (file) {
        let profile = ''
        try {
          profile = localStorage.getItem(storageKey(character.info)) ?? ''
        } catch {
          /* 저장소가 없으면 이름으로 연결한다. */
        }
        try {
          if (profile) Object.assign(setup, decode(profile, character.info))
        } catch {
          profile = ''
        }
        const mapping = setup.mapping ?? autoMap(character)
        const missing = slotKeys.filter((k) => mapping[k] == null)
        message =
          (profile ? 'L12.5 저장본' : '이름으로 연결') +
          ' · ' +
          (5 - missing.length) +
          '/5' +
          (missing.length
            ? ' · 기준 자세로 표시할 동작은 ' + missing.map((k) => slots[k]).join(', ') + '입니다.'
            : '')
      }
      lab.current?.dispose()
      lab.current = null
      set(config)
      look(0)
      report(null)
      save([])
      lab.current = startMotion(renderer, host.current!, setup, config, report, (row) =>
        save((old) => [row, ...old].slice(0, 8)),
      )

      name(file ? filename : '누리')
      defaultModel(!file)
      hasBones(character.info.joints.length > 0)
      say(message)
    }
    load()
      .catch((e) => {
        if (!abort.signal.aborted)
          fail(e instanceof Error ? e.message : '모션 실험을 열 수 없습니다.')
      })
      .finally(() => {
        if (!abort.signal.aborted) loading(false)
      })
    return () => abort.abort()
  }, [renderer, file, attempt])
  useLayoutEffect(
    () => () => {
      lab.current?.dispose()
      lab.current = null
    },
    [],
  )
  useLayoutEffect(() => lab.current?.configure(options), [options])
  const locked = busy || !status,
    testing = !!status?.trial
  const state = status?.state ?? 'idle'
  function reset() {
    set(config)
    look(0)
    lab.current?.camera(angles[0])
    lab.current?.reset()
  }
  function reload(source: Source) {
    choose(source)
    retry((v) => v + 1)
  }
  return (
    <>
      <Header
        phase={6}
        onHelp={() => {
          lab.current?.block(true)
          help.current?.showModal()
        }}
      />
      <main className="wrap pilot motion">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 06 <span>/</span> L13 · MOTION
            </div>
            <h1>모션 전환</h1>
          </div>
          <div className="actions">
            <button disabled={locked} onClick={reset} aria-label="초기화">
              <RotateCcw />
              <span>초기화</span>
            </button>
            <button className="motion-play" disabled={locked} onClick={() => lab.current?.pause()}>
              {status?.paused ? (
                <>
                  <Play />
                  계속 재생
                </>
              ) : (
                <>
                  <Pause />
                  일시 정지
                </>
              )}
            </button>
          </div>
        </div>
        <nav className="physics-tabs" aria-label="캐릭터 실험">
          <a href="#06-animation">L12 캐릭터와 피벗</a>
          <a href="#06-import">L12.5 캐릭터 교체</a>
          <a href="#06-motion" aria-current="page">
            L13 모션 전환
          </a>
        </nav>
        <div className="lab-grid">
          <section className="lab-stage" aria-label="수변 트랙">
            <div ref={host} className="lab-canvas" />
            {status && (
              <>
                <div className="motion-caption">
                  <b>
                    <i />
                    {slots[state]} <span>{status.clip}</span>
                  </b>
                  <b>
                    {status.paused
                      ? '일시 정지'
                      : status.wall
                        ? '트랙 끝'
                        : status.ground
                          ? '지면 접촉'
                          : status.up
                            ? '상승 중'
                            : '하강 중'}
                  </b>
                </div>
                <div className="motion-hud">
                  <div>
                    <small>실제 속도</small>
                    <strong>{status.speed.toFixed(2)}</strong> m/s
                  </div>
                  <div>
                    <small>이동 거리</small>
                    <strong>{status.distance.toFixed(2)}</strong> m
                  </div>
                  <div>
                    <small>지면 높이 차</small>
                    <strong>{status.height.toFixed(2)}</strong> m
                  </div>
                  <button
                    title="일시 정지 후 1/60초씩 진행"
                    disabled={!status.paused}
                    onClick={() => lab.current?.frame()}
                  >
                    <SkipForward />한 스텝
                  </button>
                </div>
              </>
            )}
            {!status && (
              <div className="lab-hidden">
                {busy ? (
                  '누리의 동작을 불러오는 중…'
                ) : (
                  <button onClick={() => reload(null)}>다시 불러오기</button>
                )}
              </div>
            )}
          </section>
          <aside className="lab-panel">
            <section className="adjust">
              <strong>
                <Footprints />
                이동 조작
              </strong>
              <div>
                {(['idle', 'walk', 'run'] as const).map((k) => (
                  <button
                    key={k}
                    disabled={locked || testing}
                    aria-pressed={status?.gait === k}
                    onClick={() => lab.current?.choose(k)}
                  >
                    {slots[k]}
                  </button>
                ))}
                <button
                  disabled={locked || testing || !status?.ground}
                  onClick={() => lab.current?.leap()}
                >
                  <ArrowUp />
                  점프
                </button>
              </div>
              <p>W 전진 · S 후진 · Shift 달리기 · Space 점프</p>
            </section>
            <section className="adjust">
              <strong>
                <Gauge />
                재생 설정
              </strong>
              <div>
                <span>재생 속도</span>
                {[0.5, 1].map((rate) => (
                  <button
                    key={rate}
                    disabled={locked || testing}
                    aria-pressed={options.rate === rate}
                    onClick={() => set({ ...options, rate })}
                  >
                    {rate}배
                  </button>
                ))}
              </div>
              <div>
                <span>전환 시간</span>
                {[0, 0.2].map((fade) => (
                  <button
                    key={fade}
                    disabled={locked || testing}
                    aria-pressed={options.fade === fade}
                    onClick={() => set({ ...options, fade })}
                  >
                    {fade}초
                  </button>
                ))}
              </div>
            </section>
            <section className="adjust">
              <strong>
                <Camera />
                관찰 시점
              </strong>
              <div>
                {views.map((v, i) => (
                  <button
                    key={v}
                    disabled={locked}
                    aria-pressed={camera === i}
                    onClick={() => {
                      look(i)
                      lab.current?.camera(angles[i])
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div>
                {(['bones', 'capsule'] as const).map((k) => (
                  <button
                    key={k}
                    disabled={locked || (k === 'bones' && !bones)}
                    aria-pressed={options[k]}
                    onClick={() => set({ ...options, [k]: !options[k] })}
                  >
                    {k === 'bones' ? '뼈대' : '캡슐'}
                  </button>
                ))}
              </div>
            </section>
            <section className="adjust">
              <strong>
                <Box />
                <span title={model}>{model || '캐릭터'}</span>
              </strong>
              <div>
                <button
                  disabled={busy || testing || (original && !error)}
                  onClick={() => reload(null)}
                >
                  누리로 복귀
                </button>
                <button disabled={busy || testing} onClick={() => reload('moa')}>
                  모아
                </button>
                <button disabled={busy || testing} onClick={() => input.current?.click()}>
                  <FileUp />
                  GLB 열기
                </button>
              </div>
              <input
                ref={input}
                hidden
                type="file"
                accept=".glb"
                aria-label="모션 GLB 선택"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) reload(f)
                }}
              />
            </section>
          </aside>
          <section className="motion-weights" aria-label="현재 동작별 가중치">
            <strong>
              <Activity />
              동작 비중
            </strong>
            {slotKeys.map((key) => {
              const w = status?.weights[key] ?? 0
              return (
                <div key={key} data-active={key === state}>
                  <span>
                    {slots[key]}
                    <b>{pct(w)}</b>
                  </span>
                  <div>
                    <i style={{ width: pct(w) }} />
                  </div>
                </div>
              )
            })}
          </section>
        </div>
        {error && (
          <p className="motion-error" role="alert">
            {error}
          </p>
        )}
        <p className="motion-tip">
          {note} ·{' '}
          {original
            ? '화면을 좌우로 드래그해 발 위치를 살펴보세요.'
            : 'L12.5에서 브라우저에 저장한 설정을 사용합니다. 제자리 동작을 권장합니다.'}
        </p>
        <section className="motion-log">
          <div className="motion-samples">
            <h2>이동과 착지 측정</h2>
            <div>
              {testing ? (
                <button onClick={() => lab.current?.reset()}>측정 중단</button>
              ) : (
                (Object.keys(trials) as Trial[]).map((k) => (
                  <button disabled={locked} key={k} onClick={() => lab.current?.reset(k)}>
                    {trials[k]}
                    <ChevronRight />
                  </button>
                ))
              )}
            </div>
          </div>
          {status?.trial ? (
            <p role="status">
              {trials[status.trial]} {pct(status.progress)} {status.paused ? '· 일시 정지' : ''}
              <progress max="1" value={status.progress} />
            </p>
          ) : (
            <p>
              출발점에서 자동으로 측정합니다. 재생 속도와 전환 시간을 바꿔 최근 8개 기록을
              비교하세요.
            </p>
          )}
          {samples.length > 0 && (
            <>
              <div className="motion-table">
                <table>
                  <thead>
                    <tr>
                      <th>실험</th>
                      <th>배율 / 전환</th>
                      <th>시간</th>
                      <th>거리 / 최고점</th>
                      <th>발 미끄러짐</th>
                    </tr>
                  </thead>
                  <tbody>
                    {samples.map((s, i) => (
                      <tr key={i}>
                        <td>{trials[s.kind]}</td>
                        <td>
                          {s.rate}배 / {s.fade}초
                        </td>
                        <td>{((s.touch || s.steps) * dt).toFixed(2)}초</td>
                        <td>{(s.kind === 'jump' ? s.peak : s.distance).toFixed(3)} m</td>
                        <td>{mm(s.slip)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                {original
                  ? '발 미끄러짐은 같은 발이 연속으로 지면에 닿은 스텝당 평균 수평 이동량입니다.'
                  : '발 위치는 누리 전용으로 측정합니다.'}{' '}
                점프 시간은 첫 착지까지입니다.
              </p>
              <button className="motion-clear" onClick={() => save([])}>
                기록 지우기
              </button>
            </>
          )}
        </section>
      </main>
      <dialog
        ref={help}
        aria-label="모션 전환 학습 가이드"
        onClose={() => lab.current?.block(false)}
      >
        <article>
          <div className="phase">
            PHASE 06 · L13
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>발이 땅에서 미끄러지는 이유는?</h2>
          <ol>
            {[
              '측면에서 걷기와 달리기를 바꿔 보세요. 버튼은 계속 이동하며 대기로 멈춥니다. 키보드 W와 S는 누른 동안만 동작합니다. 트랙 끝에서는 반대 키로 돌아오세요.',
              '전환 시간 0.2초에서 일시 정지한 뒤 달리기를 선택하고 한 스텝을 6번 누릅니다. 두 동작의 비중이 절반씩 됩니다. 0초에서는 첫 스텝에 바로 바뀝니다.',
              '10m 걷기를 1배와 0.5배로 실행합니다. 캡슐의 이동 거리는 같아도 절반 속도로 재생한 다리는 몸이 전진한 거리를 따라잡지 못합니다.',
              '점프를 실행하면 물리 접지에 따라 공중과 착지가 결정됩니다. 뼈대와 캡슐을 켜고 착지할 때 무릎이 굽혀지는지 확인하세요.',
              'L12.5에서 동작을 지정하고 브라우저에 저장한 뒤 GLB 열기로 같은 파일을 선택하세요. 저장본이 없으면 Idle, Walk, Run, Jump, Land 이름을 찾습니다. 누락된 동작은 기준 자세로 표시합니다.',
            ].map((s, i) => (
              <li key={s}>
                <span>{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </article>
      </dialog>
    </>
  )
}
