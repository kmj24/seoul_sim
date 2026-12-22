import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { decodeCharacter, discard, type CharacterInfo } from '../../systems/animation/character'
import { Library } from './importer'
import '../03-physics/course.css'
import { Box, Footprints, Layers, Move3D, RotateCcw, Route, ScanLine, X } from 'lucide-react'
import { Header } from '../../components/Header'
import { initPhysics } from '../../systems/physics/physics'
import { defaults, align, type Options } from '../../systems/animation/pivot'
import { start, views, type Report } from './stage'
import '../../components/lab.css'
import './pivot.css'

const layers = [
  ['model', '모델'],
  ['capsule', '캡슐'],
  ['bones', '뼈대'],
] as const
const controls = [
  ['size', '모델 크기', 75, 125, 1, '%'],
  ['turn', '앞 방향', 0, 360, 15, '°'],
  ['lift', '높이 보정', -20, 20, 1, ' cm'],
] as const

export default function PivotLab({
  renderer,
  imports = false,
}: {
  renderer: WebGLRenderer
  imports?: boolean
}) {
  const [info, change] = useState<CharacterInfo | null>(null)
  const [busy, loading] = useState(false)
  const [o, set] = useState<Options>(defaults)
  const [m, report] = useState<Report | null>(null)
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof start> | null>(null)
  useLayoutEffect(() => {
    const abort = new AbortController()
    async function load() {
      const response = await fetch(import.meta.env.BASE_URL + 'models/nuri.glb', {
        signal: abort.signal,
      })
      if (!response.ok) throw Error('nuri.glb ' + response.status)
      const data = await response.arrayBuffer()
      await initPhysics()
      if (abort.signal.aborted) return
      const file = await decodeCharacter(data, 'nuri.glb')
      if (abort.signal.aborted) {
        discard(file.model)
        return
      }
      lab.current = start(renderer, host.current!, file, report)
      change(file.info)
    }
    load().catch((err) => {
      if (!abort.signal.aborted) {
        console.error(err)
        fail(true)
      }
    })
    return () => {
      abort.abort()
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer, attempt])
  useLayoutEffect(() => lab.current?.set(o), [o])
  const locked = busy || !m || !!m.running
  const external = imports
  const clip = m?.clip ?? -1
  const score = m?.result
  const gap = m ? Math.round(m.gap * 1000) : 0
  const labels = m?.running ? { model: m.running === 1, capsule: true, bones: false } : o
  return (
    <>
      <Header phase={6} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot pivot">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 06 <span>/</span> {imports ? 'L12.5 · GLB IMPORT' : 'L12 · GLB & PIVOT'}
            </div>
            <h1>{imports ? '캐릭터 교체' : '캐릭터와 피벗'}</h1>
          </div>
          <div className="actions">
            <button
              disabled={locked}
              onClick={() => {
                set(defaults)
                lab.current?.reset()
              }}
            >
              <RotateCcw />
              초기화
            </button>
            <button className="run" disabled={!m || busy} onClick={() => lab.current?.compare()}>
              <Route />
              {m?.running ? '비교 중단' : '이동 비교'}
            </button>
          </div>
        </div>
        <nav className="physics-tabs" aria-label="캐릭터 실험">
          <a href="#06-animation" aria-current={!imports ? 'page' : undefined}>
            L12 캐릭터와 피벗
          </a>
          <a href="#06-import" aria-current={imports ? 'page' : undefined}>
            L12.5 캐릭터 교체
          </a>
          <a href="#06-motion">L13 모션 전환</a>
        </nav>
        {imports && info && (
          <Library
            lab={lab}
            info={info}
            host={host}
            options={o}
            set={set}
            running={!!m?.running}
            clip={clip}
            change={change}
            loading={loading}
          />
        )}
        <div className="lab-grid">
          <section className="lab-stage" aria-label="캐릭터 검사">
            <div ref={host} className="lab-canvas" />
            {!m ? (
              <div className="lab-hidden">
                {error ? (
                  <>
                    <p>모델이나 물리 엔진을 불러오지 못했습니다.</p>
                    <button
                      onClick={() => {
                        fail(false)
                        retry(attempt + 1)
                      }}
                    >
                      다시 시도
                    </button>
                  </>
                ) : (
                  '누리 모델을 불러오는 중…'
                )}
              </div>
            ) : (
              <>
                <div className="pivot-label">
                  <span>
                    <Box />
                    <em title={info?.filename}>
                      {external ? info?.filename.replace(/\.glb$/i, '') : 'NURI'}
                    </em>{' '}
                    <small>GLB</small>
                  </span>
                  <b>
                    {m.running
                      ? m.running +
                        '/2 · ' +
                        (m.running === 1 ? '표시' : '숨김') +
                        ' ' +
                        m.progress +
                        '%'
                      : m.contact + ' · ' + (views[m.view]?.title ?? '자유 시점')}
                  </b>
                </div>
                <div className="pivot-foot">
                  <span>
                    <i />
                    {o.feet ? '발 피벗' : external ? '원본 피벗' : '골반 피벗'}
                  </span>
                  <span>드래그 회전 · 휠 확대</span>
                </div>
              </>
            )}
          </section>
          <aside className="lab-panel">
            <section className="adjust">
              <strong>
                <ScanLine />
                검사 시점
              </strong>
              <div>
                {views.map(({ title }, i) => (
                  <button
                    key={title}
                    aria-pressed={m?.view === i}
                    disabled={locked}
                    onClick={() => lab.current?.select(i)}
                  >
                    {title}
                  </button>
                ))}
              </div>
            </section>
            <section className="adjust">
              <strong>
                <Layers />
                표시 요소
              </strong>
              <div>
                {layers.map(([key, label]) => (
                  <button
                    key={key}
                    disabled={locked || (key === 'bones' && !m?.bones)}
                    title={key === 'bones' && !m?.bones ? '관절이 없는 모델입니다.' : undefined}
                    aria-pressed={labels[key]}
                    onClick={() => set({ ...o, [key]: !o[key] })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
            <section className="adjust">
              <strong>
                <Footprints />
                지면에 맞출 기준점
              </strong>
              <div>
                {(['발바닥', external ? '원본 원점' : '골반'] as const).map((name, i) => (
                  <button
                    key={name}
                    disabled={locked}
                    aria-pressed={o.feet === (i === 0)}
                    onClick={() => set({ ...o, feet: i === 0 })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </section>
            <section className="adjust pivot-sliders">
              <strong>
                <Move3D />
                모델 정렬
              </strong>
              {controls.map(([key, label, min, max, step, unit]) => (
                <div key={key}>
                  <label htmlFor={'pivot-' + key}>
                    {label}
                    <output>
                      {Number(o[key].toFixed(2))}
                      {unit}
                    </output>
                  </label>
                  <input
                    id={'pivot-' + key}
                    type="range"
                    disabled={locked}
                    value={o[key]}
                    min={Math.min(min, Math.floor(o[key]))}
                    max={Math.max(max, Math.ceil(o[key]))}
                    step={key === 'turn' && o.turn % step !== 0 ? 1 : step}
                    onChange={(e) => set({ ...o, [key]: e.target.valueAsNumber })}
                  />
                </div>
              ))}
              <div>
                <button disabled={locked} onClick={() => set(align(o, m?.sourceHeight))}>
                  원본 방향·크기
                </button>
                <button disabled={locked} onClick={() => set(align(o))}>
                  캡슐에 맞추기
                </button>
              </div>
            </section>
          </aside>
          <div className="readings">
            <div>
              <strong>모델 높이</strong>
              <b>{m?.modelHeight.toFixed(3) ?? '–'} m</b>
              <small>원본 {m?.sourceHeight.toFixed(2)} m</small>
            </div>
            <div>
              <strong>{clip >= 0 ? '기준 자세 간격' : '발과 지면'}</strong>
              <b>
                {gap > 0 ? '+' : ''}
                {gap} mm
              </b>
              <small>{gap > 0 ? '떠 있음' : gap < 0 ? '지면 아래' : '지면과 일치'}</small>
            </div>
            <div>
              <strong>{external ? '기준 축' : '전방 축'}</strong>
              <b>{o.turn === 180 ? '−Z' : o.turn % 360 === 0 ? '+Z' : o.turn - 180 + '°'}</b>
              <small>이동 방향 −Z 기준</small>
            </div>
            <div>
              <strong>뼈대</strong>
              <b>{m?.bones ?? '–'}개</b>
              <small>{external ? (m?.bones ? 'GLB 관절' : '뼈대 없음') : '골반 기준 GLB'}</small>
            </div>
          </div>
        </div>
        <section className="pivot-result">
          <h2>
            <Footprints />
            모델 표시와 충돌 검사
          </h2>
          <p role="status">
            {m?.running
              ? '2배속으로 평지 10m와 계단 세 단을 지나 벽까지 이동합니다.'
              : score
                ? (score.pass ? '두 경로 일치' : '두 경로 확인 필요') +
                  ' · 최대 위치 차이 ' +
                  (score.delta * 1000).toFixed(3) +
                  ' mm · 접촉 불일치 ' +
                  score.different +
                  '회'
                : '이동 비교를 누르면 모델을 켜고 끈 상태에서 같은 입력을 270스텝씩 실행합니다.'}
          </p>
          {score && (
            <table>
              <thead>
                <tr>
                  <th>모델</th>
                  <th>10m 통과</th>
                  <th>첫 벽 접촉</th>
                  <th>전진 거리</th>
                  <th>높이</th>
                </tr>
              </thead>
              <tbody>
                {[score.a, score.b].map((s, i) => (
                  <tr key={i}>
                    <th>{i ? '숨김' : '표시'}</th>
                    <td>{s.ten ? s.ten + '스텝' : '미도달'}</td>
                    <td>{s.hit ? s.hit + '스텝' : '없음'}</td>
                    <td>{s.distance.toFixed(3)}m</td>
                    <td>{s.rise.toFixed(3)}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
      <dialog ref={help} aria-label="피벗 실험 안내">
        <article>
          <div className="phase">
            PHASE 06 · {imports ? 'L12.5' : 'L12'}
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>{imports ? '다른 캐릭터로 교체하려면?' : '발이 어디를 기준으로 움직일까요?'}</h2>
          <ol>
            {(imports
              ? [
                  'GLB 가져오기를 누르거나 파일을 점선 안에 놓으세요. 텍스처와 버퍼를 내장한 GLB 2.0을 사용합니다. Draco·Meshopt·KTX2 압축은 지원하지 않습니다.',
                  '누리와 모아를 번갈아 선택해 보세요. 캡슐 높이로 자동 정렬한 뒤 모델의 얼굴이 화살표와 다른 방향을 보면 앞 방향을 조절하세요. 화살표는 모델의 로컬 +Z축입니다. 이동 방향은 −Z입니다.',
                  '모델 정보에서 관절 이름과 내장 동작을 확인합니다. 모아의 동작을 누르면 미리 볼 수 있습니다. 재생 중 간격은 기준 자세의 측정값입니다.',
                  '설정 관리에서 브라우저 저장 또는 JSON 내보내기를 선택합니다. 파일은 자동 보관되지 않습니다. 같은 GLB를 열고 저장본을 복원하거나 JSON을 가져오세요.',
                ]
              : [
                  '누리는 직접 제작한 로봇입니다. 원본은 키 1.60m, 앞 방향 +Z, 원점은 골반입니다. 캡슐에 맞추면 키 1.72m, 앞 방향 −Z가 됩니다.',
                  '정면과 측면에서 뼈대와 캡슐을 함께 켜세요. 골반으로 기준점을 바꿔 다리가 땅속에 들어가는지 확인하세요. 빨간 점은 선택한 피벗이고 파란 화살표는 모델의 앞 방향입니다. 캡슐은 몸통의 충돌 범위입니다.',
                  '계단 위에서 높이 보정을 ±10cm로 바꿔 보세요. 발바닥 기준일 때 키를 바꿔도 밑창은 같은 높이에 남습니다. 캡슐과 바닥의 12mm 간격은 화면에서 보정합니다.',
                  '이동 비교는 평지, 계단과 벽에서 위치·접지·접촉 대상을 비교합니다. 현재는 기본 자세로 이동하며 걷기와 점프 모션은 L13에서 다룹니다.',
                ]
            ).map((txt, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {txt}
              </li>
            ))}
          </ol>
        </article>
      </dialog>
    </>
  )
}
