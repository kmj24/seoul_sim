import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { WebGLRenderer } from 'three'
import { Header } from '../components/Header'
import { map, type Pair } from '../engine/geography'
import { slots } from '../systems/animation/profile'
import { destinations } from './jamsil'
import { loadAvatar } from './avatar'
import { startJamsil, type Position } from './jamsilStage'
import '../components/lab.css'
import '../systems/movement/walk.css'
import './jamsil.css'

const line = (points: Pair[]) => 'M' + points.map(([x, z]) => [x * map.unitMeters, z * map.unitMeters].join(' ')).join('L')
const Terrain = memo(function Terrain() {
  return <g>
    <rect x="-1925" y="-3700" width="3850" height="3850" fill="#f0eee2" />
    <path fill="#c0deac" fillRule="evenodd" d={map.parks.flat().map(line).join('')} />
    <path fill="#87d3ec" fillRule="evenodd" d={map.water.flat().map(line).join('')} />
    <path stroke="white" strokeWidth="10" fill="none" d={map.roads.filter(([w]) => w >= 0.07).map(([, p]) => line(p)).join('')} />
    <path fill="#6f829a" d={line(map.bridge)} />
    {destinations.map(({ name, x, z }) => <g key={name}>
      <circle cx={x} cy={z} r="32" fill="#345172" />
      <text x={x + 65} y={z + 24}>{name}</text>
    </g>)}
  </g>
})

export default function JamsilWalk({ renderer }: { renderer: WebGLRenderer }) {
  const host = useRef<HTMLDivElement>(null)
  const lab = useRef<ReturnType<typeof startJamsil>>(null)
  const help = useRef<HTMLDialogElement>(null)
  const [point, setPoint] = useState<Position>()
  const [failed, setFailed] = useState(false)
  const [running, setRunning] = useState(false)
  useLayoutEffect(() => {
    const abort = new AbortController()
    loadAvatar(abort.signal).then(avatar => {
      if (abort.signal.aborted) return avatar.dispose()
      lab.current = startJamsil(renderer, host.current!, avatar, setPoint)
      if (help.current?.open) lab.current.pause(true)
    }).catch(error => {
      if (!abort.signal.aborted) { console.error(error); setFailed(true) }
    })
    return () => {
      abort.abort()
      lab.current?.dispose()
      lab.current = null
    }
  }, [renderer])
  return <>
    <Header phase={0} onHelp={() => { lab.current?.pause(true); help.current?.showModal() }} />
    <main className="wrap pilot jamsil">
      <div className="heading">
        <div><div className="phase">JAMSIL <span>/</span> 3.85 KM</div><h1>잠실 거리 걷기</h1></div>
        <a className="map-link" href="#00-map">관찰 지도로</a>
      </div>
      <div className="lab-grid">
        <section className="lab-stage">
          <div className="lab-canvas walk" ref={host} />
          <span className="walk-tip">{failed ? '장면을 열지 못했습니다. 새로고침해 주세요.' : !point
            ? '잠실 지도를 여는 중…' : 'WASD 이동 · Shift 달리기 · 드래그 회전 · 휠 확대'}</span>
          <div className="walk-pad">
            {(['W','A','S','D'] as const).map(k => <button key={k}
              onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); lab.current?.controls.press(e.pointerId, k) }}
              onLostPointerCapture={e => lab.current?.controls.press(e.pointerId)}>{k}</button>)}
          </div>
          {point && <span className="walk-readout">{slots[point.motion]} · {point.distance.toFixed(1)} m</span>}
        </section>
        <aside className="lab-panel">
          <h2>출발 지점</h2>
          <svg className="local-map" viewBox="-1925 -3700 3850 3850" role="img" aria-label="잠실 지도와 내 위치">
            <Terrain />
            {point && <g transform={`translate(${point.x},${point.z}) rotate(${-point.yaw})`}>
              <circle r="94" fill="#195ff4" opacity=".25" />
              <path d="M0 -118 L76 74 L0 43 L-76 74 Z" stroke="white" strokeWidth="17" fill="#1353df" />
            </g>}
          </svg>
          <div className="spawn-list">
            {destinations.map(({name}, i) => <button key={name} disabled={!point} onClick={() => {
              lab.current?.go(i)
              host.current?.scrollIntoView({ block: 'nearest' })
            }}>{name}</button>)}
          </div>
          <label><input type="checkbox" disabled={!point} checked={running} onChange={e => {
            if (lab.current) lab.current.controls.runToggle = e.target.checked
            setRunning(e.target.checked)
          }} /> 항상 달리기</label>
          <small>출발 지점을 선택하면 이동 거리가 초기화됩니다. 건물 높이와 교량 경사는 추정값입니다.</small>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        </aside>
      </div>
    </main>
    <dialog ref={help} onClose={() => lab.current?.pause(false)}>
      <article><h2>잠실 보행 실험</h2>
        <p>잠실대교 남단에서 W와 Shift를 눌러 북단으로 달려 보세요. 미니맵의 화살표는 카메라 방향입니다.</p>
        <p>지도 1단위를 100m로 바꿉니다. 건물과 물가에서 이동을 막고 잠실대교 상판에 경사로를 연결했습니다. 지면은 평평하게 가정하며 실제 보행로와 다를 수 있습니다. 이 화면에서는 의뢰 진행이나 위치를 저장하지 않습니다.</p>
        <button onClick={() => help.current?.close()}>닫기</button>
      </article>
    </dialog>
  </>
}
