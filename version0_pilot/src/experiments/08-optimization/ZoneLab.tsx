import { useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Download, Home, Play, Square } from 'lucide-react'
import { Header } from '../../components/Header'
import { LoadTabs } from './LoadTabs'
import { compared, zoneStage, type Snapshot, type Trip, type ZoneStage } from './zoneStage'
import { trip, type Latency } from './zones'
import { initPhysics } from '../../systems/physics/physics'
import '../../components/lab.css'
import './load.css'

const latencies: [Latency, string][] = [['instant', '즉시'], ['delayed', '지연 400ms'], ['reverse', '역순 완료']]
const speeds: [number, string][] = [[2, '보통 · 2초'], [0.4, '빠름 · 0.4초']]
const names: Record<(typeof compared)[number], string> = {
  near: '상세 구역', far: '단순 구역', zoneTextures: '구역 텍스처', shared: '공유 자원',
  textures: 'GPU 텍스처', geometries: 'GPU 지오메트리', colliders: '충돌체',
}
const label = (t: Trip) => latencies.find(([l]) => l === t.latency)![1] + ' · ' + t.legSeconds + '초'

export default function ZoneLab({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const lab = useRef<ZoneStage | null>(null)
  const [stats, show] = useState<Snapshot | null>(null)
  const [latency, setLatency] = useState<Latency>('reverse')
  const [speed, setSpeed] = useState(0.4)
  const [running, setRunning] = useState(false)
  const [trips, record] = useState<Trip[]>([])
  const [message, report] = useState('지도를 클릭해 관찰 위치를 옮기거나 경계 왕복을 시작하세요.')
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    let alive = true
    let view: ZoneStage | undefined
    initPhysics().then(() => {
      if (alive) view = lab.current = zoneStage(renderer, host.current!, s => alive && show(s))
    }, error => {
      console.error(error)
      if (alive) setFailed(true)
    })
    return () => {
      alive = false
      view?.dispose()
      lab.current = null
    }
  }, [renderer])
  useLayoutEffect(() => {
    if (!running) return
    function hidden() {
      if (document.hidden) cancel('탭이 가려져 왕복을 중단했습니다.')
    }
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [running])
  function cancel(reason: string) {
    lab.current?.cancel()
    setRunning(false)
    report(reason)
  }
  function start() {
    const view = lab.current
    if (!view) return
    view.setLatency(latency)
    setRunning(true)
    report('출발점 구역을 준비한 뒤 경계를 5회 왕복합니다.')
    view.run(speed, t => {
      record(previous => [...previous, t])
      setRunning(false)
      report(t.passed ? '왕복 완료 · 기준값과 같은 상태로 돌아왔습니다.' : '왕복 완료 · 기준값과 다른 항목이 있습니다.')
    })
  }
  function choose(mode: Latency) {
    setLatency(mode)
    lab.current?.setLatency(mode)
  }
  function download() {
    const gl = renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const data = { saved: new Date().toISOString(), agent: navigator.userAgent, gpu, grid: '8x5 · 50m', near: 1, far: 2,
      trip, trips }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.download = 'seoul-l18.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const last = trips.at(-1)
  return <>
    <Header phase={8} onHelp={() => help.current?.showModal()} />
    <main className="wrap pilot load">
      <div className="heading">
        <div><div className="phase">PHASE 08 <span>/</span> L18</div><h1>구역 생명주기</h1></div>
        <div className="actions">
          <button disabled={!trips.length || running} onClick={download}><Download />원본 JSON</button>
        </div>
      </div>
      <LoadTabs zones />
      {failed && <p role="alert">물리 엔진을 시작하지 못했습니다. 새로고침 후 다시 시도하세요.</p>}
      <div className="load-layout">
        <section className="load-view">
          <div ref={host} role="img" aria-label="구역 격자와 관찰 위치" />
          <div className="load-stats zone-stats">
            <span>상세 구역 <b>{stats?.near ?? '-'}</b></span>
            <span>단순 구역 <b>{stats?.far ?? '-'}</b></span>
            <span>대기 요청 <b>{stats?.loading ?? '-'}</b></span>
            <span>GPU 텍스처 <b>{stats?.textures ?? '-'}</b></span>
            <span>GPU 지오메트리 <b>{stats?.geometries ?? '-'}</b></span>
            <span>충돌체 <b>{stats?.colliders ?? '-'}</b></span>
          </div>
        </section>
        <aside className="load-controls">
          <h2>구역 로딩 <small>격자 8 × 5 · 50m</small></h2>
          <fieldset disabled={running}>
            <legend>응답 모의</legend>
            {latencies.map(([mode, name]) => <button key={mode} aria-pressed={latency === mode}
              onClick={() => choose(mode)}>{name}</button>)}
          </fieldset>
          <fieldset disabled={running}>
            <legend>한 구간 이동 시간</legend>
            {speeds.map(([seconds, name]) => <button key={seconds} aria-pressed={speed === seconds}
              onClick={() => setSpeed(seconds)}>{name}</button>)}
          </fieldset>
          {running ? <button onClick={() => cancel('왕복을 중단했습니다.')}><Square />왕복 중단</button> :
            <>
              <button disabled={!stats} onClick={start}><Play />경계 5회 왕복</button>
              <button className="load-all" disabled={!stats} onClick={() => lab.current?.home()}><Home />출발점으로</button>
            </>}
          <p role="status">{message}</p>
          <dl className="zone-counters">
            <dt>요청</dt><dd>{stats?.requests ?? 0}</dd>
            <dt>적용</dt><dd>{stats?.loaded ?? 0}</dd>
            <dt>늦은 응답 폐기</dt><dd>{stats?.stale ?? 0}</dd>
            <dt>해제</dt><dd>{stats?.released ?? 0}</dd>
            <dt>되살아난 구역</dt><dd>{stats?.revived ?? 0}</dd>
          </dl>
        </aside>
      </div>
      <section className="load-results">
        <h2>왕복 전후 비교 <small>{trips.length}회</small></h2>
        <p>출발 구역이 모두 준비된 상태를 기준으로 삼고 경계를 10번 넘은 뒤 다시 준비될 때까지 기다립니다. 화면을 떠나면 기록이 지워집니다.</p>
        {last && <div><table className="zone-compare">
          <thead><tr><th>{label(last)}</th><th>왕복 전</th><th>최대</th><th>왕복 후</th></tr></thead>
          <tbody>{compared.map(key => <tr key={key} data-changed={last.before[key] !== last.after[key] || undefined}>
            <td>{names[key]}</td><td>{last.before[key]}</td><td>{last.peak[key]}</td><td>{last.after[key]}</td></tr>)}</tbody>
        </table></div>}
        <div><table>
          <thead><tr>{['응답 · 구간', '경계 통과', '이동 (초)', '요청', '적용', '늦은 응답 폐기', '되살아난 구역', '판정'].map(s => <th key={s}>{s}</th>)}</tr></thead>
          <tbody>{trips.map((t, i) => <tr key={i}><td>{label(t)}</td><td>{t.crossings}</td><td>{t.seconds.toFixed(1)}</td>
            <td>{t.after.requests - t.before.requests}</td><td>{t.after.loaded - t.before.loaded}</td>
            <td>{t.after.stale - t.before.stale}</td><td>{t.after.revived}</td>
            <td>{t.passed ? '통과' : '불일치'}</td></tr>)}</tbody>
        </table></div>
      </section>
    </main>
    <dialog ref={help} aria-label="구역 생명주기 안내"><article>
      <h2>구역은 언제 만들고 언제 버릴까요?</h2>
      <p>빨간 표시가 있는 구역과 인접 구역 9개는 건물과 충돌체를 가진 상세 모델입니다. 그 바깥 고리는 구역 평균 높이의 상자 하나로 그립니다. 더 먼 구역은 해제합니다.</p>
      <p>응답은 데이터만 전달합니다. 이미 떠난 구역의 응답이나 새 요청보다 먼저 보낸 요청의 응답은 버리고, 유효한 응답만 지오메트리와 충돌체를 만듭니다. 역순 완료에서는 같은 순간에 보낸 요청 중 마지막 요청이 가장 먼저 도착합니다.</p>
      <p>지오메트리·재질·창문 텍스처는 여러 구역이 공유합니다. 마지막 구역이 해제될 때만 반납합니다.</p>
      <button onClick={() => help.current?.close()}>닫기</button>
    </article></dialog>
  </>
}
