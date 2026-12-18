import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Download, Play, Square } from 'lucide-react'
import { Header } from '../../components/Header'
import { aggregate, conditions, duration, height, repeats, seed, warmup, width, type Condition, type Result } from './benchmark'
import { stage } from './stage'
import { LoadTabs } from './LoadTabs'
import '../../components/lab.css'
import './load.css'

function label(c: Condition) {
  return [c.count.toLocaleString('en-US'), c.instanced ? '인스턴싱' : '일반 메시', c.scale + '×'].join(' · ')
}

export default function Benchmark({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ReturnType<typeof stage> | null>(null)
  const [choice, choose] = useState<Condition>(conditions[4])
  const [stats, show] = useState({ calls: 0, triangles: 0 })
  const [rows, record] = useState<Result[]>([])
  const [running, setRunning] = useState(false)
  const [message, report] = useState('조건을 선택하고 측정을 시작하세요.')
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState(false)
  const table = summary ? aggregate(rows) : rows.map(r => ({ ...r, samples: r.frames.length }))
  const started = useRef('')
  function cancel(reason: string) {
    lab.current?.stop()
    setRunning(false)
    report(reason)
  }
  useLayoutEffect(() => {
    const view = stage(renderer, host.current!)
    lab.current = view
    show(view.preview(conditions[4]))
    return () => { view.dispose(); lab.current = null }
  }, [renderer])
  useLayoutEffect(() => {
    if (!running) return
    function hidden() {
      if (document.hidden) cancel('탭이 가려져 중단했습니다. 완료한 회차만 남습니다.')
    }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [running])
  function start(plan: Condition[]) {
    setSummary(false)
    record([])
    setTotal(plan.length * repeats)
    started.current = new Date().toISOString()
    setRunning(true)
    lab.current!.run(plan, (c, i, run, left, counts) => {
      choose(c)
      show(counts)
      report(`${i + 1}/${plan.length} 조건 · ${run ? run + '/3회 측정' : '준비'} · ${left}초 남음`)
    }, r => record(previous => [...previous, r]), () => cancel('측정 완료'))
  }
  function download() {
    const gl = renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const data = { started: started.current, agent: navigator.userAgent, gpu, seed, width, height,
      warmup, duration, repeats, unit: 'ms', rows }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.download = 'seoul-l17.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function option(patch: Partial<Condition>) {
    const next = { ...choice, ...patch }
    choose(next)
    show(lab.current!.preview(next))
  }
  return <>
    <Header phase={8} onHelp={() => help.current?.showModal()} />
    <main className="wrap pilot load">
      <div className="heading">
        <div><div className="phase">PHASE 08 <span>/</span> L17</div><h1>반복 건물 부하 시험</h1></div>
        <div className="actions">
          <button disabled={!rows.length || running} onClick={download}><Download />원본 JSON</button>
        </div>
      </div>
      <LoadTabs zones={false} />
      <div className="load-layout">
        <section className="load-view">
          <div ref={host} role="img" aria-label="고정 시점의 건물 배치" />
          <div className="load-stats">
            <span>그리기 호출 <b>{stats.calls}</b></span>
            <span>삼각형 <b>{stats.triangles}</b></span>
            <span>렌더 해상도 <b>{width * choice.scale} × {height * choice.scale}</b></span>
          </div>
        </section>
        <aside className="load-controls">
          <h2>측정 조건 <small>시드 {seed}</small></h2>
          <fieldset disabled={running}>
            <legend>건물 수</legend>
            {([100, 1000] as const).map(count => <button key={count} aria-pressed={choice.count === count}
              onClick={() => option({ count })}>{count.toLocaleString('en-US')}개</button>)}
          </fieldset>
          <fieldset disabled={running}>
            <legend>렌더링 방식</legend>
            {[false, true].map(instanced => <button key={String(instanced)} aria-pressed={choice.instanced === instanced}
              onClick={() => option({ instanced })}>{instanced ? '인스턴싱' : '일반 메시'}</button>)}
          </fieldset>
          <fieldset disabled={running}>
            <legend>렌더 배율</legend>
            {([1, 0.5] as const).map(scale => <button key={scale} aria-pressed={choice.scale === scale}
              onClick={() => option({ scale })}>{scale}×</button>)}
          </fieldset>
          {running ? <button onClick={() => cancel('측정 중단 · 완료한 회차만 남습니다.')}><Square />측정 중단</button> :
            <>
              <button onClick={() => start([choice])}><Play />선택 조건 측정 · 1분 40초</button>
              <button className="load-all" onClick={() => start(conditions)}>전체 8조건 측정 · 13분 20초</button>
            </>}
          <p role="status">{message}</p>
        </aside>
      </div>
      <section className="load-results">
        <h2>프레임 시간 <small>{rows.length} / {total}회</small></h2>
        <p>조건마다 10초 준비 후 30초씩 3회 측정합니다. 새 측정을 시작하거나 화면을 떠나면 이전 기록이 지워집니다.</p>
        {!running && rows.length >= repeats && <div className="load-switch">
          <button aria-pressed={!summary} onClick={() => setSummary(false)}>회차별 기록</button>
          <button aria-pressed={summary} onClick={() => setSummary(true)}>조건별 중앙값</button>
        </div>}
        {summary && <p>세 번을 마친 조건만 표시합니다. p50과 p95는 각각 세 회차의 중앙값이며 표본 수는 합계입니다.</p>}
        <div><table>
          <thead><tr>{['건물 · 방식 · 배율', '회차', '호출/프레임', '표본 수', 'p50 (ms)', 'p95 (ms)'].map(s => <th key={s}>{s}</th>)}</tr></thead>
          <tbody>{table.map((r, i) => <tr key={i}><td>{label(r)}</td><td>{r.run || '3회'}</td><td>{r.calls}</td>
            <td>{r.samples}</td><td>{r.p50.toFixed(2)}</td><td>{r.p95.toFixed(2)}</td></tr>)}</tbody>
        </table></div>
      </section>
    </main>
    <dialog ref={help} aria-label="부하 시험 안내"><article>
      <h2>어디에서 시간이 걸릴까요?</h2>
      <p>같은 건물 수와 배율에서 일반 메시와 인스턴싱을 비교하세요. 바닥 한 번도 호출에 포함합니다. 다음에는 배율만 절반으로 낮춰 픽셀 수를 ¼로 줄여 보세요.</p>
      <p>p50은 중앙값, p95는 전체 프레임 간격의 95%가 그 이하인 값입니다. 탭을 숨기면 측정을 중지합니다. 결과는 원본 JSON으로 내려받을 수 있습니다.</p>
      <button onClick={() => help.current?.close()}>닫기</button>
    </article></dialog>
  </>
}
