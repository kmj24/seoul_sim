import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Header } from '../../components/Header'
import {
  Box,
  CheckCircle2,
  Download,
  Focus,
  Grid2X2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import {
  defaultSettings,
  currentSettings,
  rememberCity,
  generateCity,
  uses,
  verifyCity,
  validateBuildings,
  type CitySettings,
  type City,
} from '../../systems/city/city'
import { CityTabs } from './CityTabs'
import { startCity } from './stage'
import '../../components/lab.css'
import './city.css'

function download(city: City) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(city, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `city-${city.settings.seed}-${city.settings.count}-x${city.settings.heightScale}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function CityLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const pin = useRef<HTMLSpanElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const stage = useRef<ReturnType<typeof startCity> | null>(null)
  const [city, setCity] = useState(() => generateCity(currentSettings))
  const [selected, select] = useState('T-01')
  const [seed, edit] = useState(String(currentSettings.seed))
  const [verification, report] = useState<boolean | null>(null)
  const [sample, choose] = useState<'valid' | 'id' | 'height'>('valid')
  const s = city.settings
  const b = city.buildings.find((row) => row.id === selected) ?? city.buildings[0]
  const valid = /^\d{1,6}$/.test(seed)
  useLayoutEffect(() => {
    const view = startCity(renderer, host.current!, pin.current!, select)
    stage.current = view
    return () => {
      view.dispose()
      stage.current = null
    }
  }, [renderer])
  useLayoutEffect(() => {
    stage.current?.replace(city)
  }, [renderer, city])
  useLayoutEffect(() => stage.current?.highlight(b), [b, renderer])
  function update(changes: Partial<CitySettings>) {
    const next = generateCity({ ...s, ...changes })
    if (!next.buildings.some((row) => row.id === selected)) select('T-01')
    if (changes.seed !== undefined) edit(String(changes.seed))
    rememberCity(next.settings)
    setCity(next)
    report(null)
    choose('valid')
  }
  function reset() {
    update(defaultSettings)
    select('T-01')
    stage.current?.view(false)
  }
  function rebuild() {
    const next = generateCity(s)
    report(verifyCity(city, next))
    setCity(next)
  }
  // 오류 예제는 별도 배열에만 적용한다. 내보내는 데이터와 3D 장면은 보존한다.
  const rows = city.buildings.slice()
  if (sample === 'id') rows[2] = { ...rows[2], id: rows[1].id }
  if (sample === 'height') rows[2] = { ...rows[2], height: -4 }
  const problems = validateBuildings(rows)
  return (
    <>
      <Header phase={4} onHelp={() => help.current?.showModal()} />
      <main className="wrap pilot city">
        <div className="heading">
          <div>
            <div className="phase">
              PHASE 04 <span>/</span> CITY
            </div>
            <h1>가상 도시 생성</h1>
          </div>
          <div className="actions">
            <button onClick={reset}>
              <RotateCcw />
              초기화
            </button>
            <button disabled={!valid} onClick={() => download(city)}>
              <Download />
              JSON 저장
            </button>
          </div>
        </div>
        <CityTabs />
        <div className="lab-grid">
          <section className="lab-stage" aria-label="가상 도시">
            <div ref={host} className="lab-canvas" />
            <span ref={pin} className="city-pin">
              {b.id}
            </span>
            <div className="lab-tools">
              <button onClick={() => stage.current?.view(false)}>
                <Focus />
                전체 보기
              </button>
              <button onClick={() => stage.current?.view(true)}>
                <Grid2X2 />
                수직 보기
              </button>
            </div>
            <div className="city-zoom">
              <button aria-label="도시 확대" onClick={() => stage.current?.zoom(1.2)}>
                <Plus />
              </button>
              <button aria-label="도시 축소" onClick={() => stage.current?.zoom(1 / 1.2)}>
                <Minus />
              </button>
            </div>
            <div className="lab-status">
              <span>300 m × 300 m</span>
              <span>드래그 회전 · 휠 확대 · 건물 선택</span>
            </div>
          </section>
          <aside className="lab-panel">
            <h2>
              <SlidersHorizontal />
              생성 설정
            </h2>
            <div className="adjust city-seed">
              <label htmlFor="city-seed">도시 시드</label>
              <div>
                <input
                  id="city-seed"
                  inputMode="numeric"
                  autoComplete="off"
                  value={seed}
                  aria-invalid={!valid}
                  onChange={(e) => {
                    const text = e.target.value
                    if (/^\d{1,6}$/.test(text)) update({ seed: Number(text) })
                    edit(text)
                  }}
                  onBlur={() => {
                    if (valid) edit(String(s.seed))
                  }}
                />
                <button
                  aria-label="다른 시드"
                  onClick={() =>
                    update({ seed: (s.seed + 1 + Math.floor(Math.random() * 999999)) % 1000000 })
                  }
                >
                  <Shuffle />
                  다른 시드
                </button>
              </div>
              {!valid && <p role="alert">0~999999 정수를 입력하세요. 현재 시드는 {s.seed}입니다.</p>}
            </div>
            <div className="adjust">
              <label htmlFor="building-count">
                일반 건물 수<output>{s.count}동</output>
              </label>
              <input
                type="range"
                aria-label="일반 건물 수"
                id="building-count"
                min="10"
                max="20"
                step="1"
                value={s.count}
                onChange={(e) => update({ count: +e.target.value })}
              />
              <div>
                {[10, 15, 20].map((n) => (
                  <button key={n} aria-pressed={s.count === n} onClick={() => update({ count: n })}>
                    {n}동
                  </button>
                ))}
              </div>
            </div>
            <div className="adjust city-height">
              <strong>높이 배율</strong>
              <div>
                {[1, 2].map((n) => (
                  <button
                    key={n}
                    aria-pressed={s.heightScale === n}
                    onClick={() => update({ heightScale: n })}
                  >
                    {n}배
                  </button>
                ))}
              </div>
            </div>
            <div className="city-repeat">
              <button disabled={!valid} onClick={rebuild}>
                <RefreshCw />
                같은 시드로 재생성
              </button>
              <p role="status">
                {verification === null
                  ? `중심 타워 포함 총 ${city.buildings.length}동`
                  : verification
                    ? `${city.buildings.length}동 모두 일치 · ID, 위치, 크기, 용도, 충돌`
                    : '재생성 결과가 다릅니다.'}
              </p>
            </div>
          </aside>
          <div className="readings">
            <div>
              <strong>
                <Box />
                선택한 건물
              </strong>
              <select aria-label="건물 선택" value={b.id} onChange={(e) => select(e.target.value)}>
                {city.buildings.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.id} · {uses[row.use]}
                  </option>
                ))}
              </select>
              <small>용도별 건물 ID</small>
            </div>
            <div>
              <strong>바닥 중심</strong>
              <b data-testid="city-position">
                {b.position.x}, {b.position.y}, {b.position.z} m
              </b>
              <small>X, Y, Z</small>
            </div>
            <div>
              <strong>건물 크기</strong>
              <b data-testid="city-size">
                {b.width} × {b.depth} × {b.height} m
              </b>
              <small>폭 × 깊이 × 높이</small>
            </div>
            <div>
              <strong>충돌 설정</strong>
              <b>{b.collision ? '사용' : '사용 안 함'}</b>
              <small>보행용 데이터</small>
            </div>
          </div>
        </div>
        <section className="city-check">
          <div>
            <h2>
              <CheckCircle2 />
              데이터 검사
            </h2>
            <p>복사본에 오류를 넣어 보세요. 현재 도시와 저장할 원본은 유지됩니다.</p>
          </div>
          <div className="adjust">
            <div>
              {(
                [
                  ['valid', '원본'],
                  ['id', '중복 ID'],
                  ['height', '음수 높이'],
                ] as const
              ).map(([v, title]) => (
                <button key={v} aria-pressed={sample === v} onClick={() => choose(v)}>
                  {title}
                </button>
              ))}
            </div>
          </div>
          <p role="status" className={problems.length ? 'invalid' : 'valid'}>
            {problems.length
              ? problems.join(' ')
              : `검사 통과 · 건물 ${rows.length}동의 데이터가 유효합니다.`}
          </p>
          <details>
            <summary>{b.id} 원본 JSON 보기</summary>
            <pre>{JSON.stringify(b, null, 2)}</pre>
          </details>
        </section>
      </main>
      <dialog ref={help} aria-label="도시 생성 안내">
        <article>
          <div className="phase">
            PHASE 04 · L07
            <button aria-label="닫기" onClick={() => help.current?.close()}>
              <X />
            </button>
          </div>
          <h2>같은 도시를 다시 만들려면?</h2>
          <ol>
            {[
              '시드는 건물 배치를 정하는 시작 숫자입니다. 같은 설정으로 재생성하면 모든 건물의 데이터를 비교합니다. 다른 시드를 눌러 배치가 어떻게 바뀌는지 확인하세요.',
              '건물을 누르거나 아래 목록에서 선택하세요. X는 동쪽, Y는 위, Z는 남쪽입니다. 중심 타워의 바닥은 원점입니다.',
              '일반 건물을 10동에서 20동으로 늘려도 앞의 10동은 그대로입니다. 높이를 2배로 바꾸고 같은 ID의 폭과 깊이를 비교하세요.',
              '저장한 JSON에서 buildings 배열을 확인하세요. 화면 아래의 오류 예제는 세 번째 항목을 변경합니다. 인덱스는 0부터 시작합니다.',
            ].map((text, i) => (
              <li key={text}>
                <span>{i + 1}</span>
                {text}
              </li>
            ))}
          </ol>
          <p>
            이 장면은 300m 가상 도시의 배치 모형입니다. 연두색 빈 필지와 회색 구획선은 다음 보행 실험을
            위한 공간입니다.
          </p>
        </article>
      </dialog>
    </>
  )
}
