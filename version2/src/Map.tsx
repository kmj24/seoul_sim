import { memo, useLayoutEffect, useRef, useState } from 'react'
import { buildings, hostPoints, streets, tower, towerRing, trees, trialSpawn, type Pair } from './world/site'
import { rings } from './world/lake'
import { bottom, cell, left, right, top } from './world/zones'
import { connections } from './world/connections'
import { gradeEnd } from './world/terrain'
import { spotIds, spots } from './game/lookout'
import { course, detour, lap } from './game/course'
import { hostIds, hosts } from './game/host'
import { looking } from './game/quest'
import { frame, place, whole, type View } from './game/place'
import type { Stats } from './game/session'

const path = (points: Pair[]) => 'M' + points.map((p) => p.join(',')).join('L')
const Cartography = memo(function Cartography() {
  return (
    <>
      <rect x={left - 60} y={top - 60} width={right - left + 120} height={bottom - top + 120} fill="#d5dfbd" />
      <path d={rings.map((r) => path(r) + 'Z').join('')} fill="#55b8d7" fillRule="evenodd" />
      {streets.map((r) => (
        <path
          key={r.id}
          d={path(r.line)}
          fill="none"
          stroke={r.width > 4 ? '#fdf5df' : '#fff9de'}
          strokeWidth={r.width}
        />
      ))}
      {trees.map(([x, z], i) => (
        <circle key={i} cx={x} cy={z} r={1.7} fill="#64a576" />
      ))}
      {buildings.map((b) => (
        <path key={b.osm} d={path(b.ring) + 'Z'} stroke="#aaa990" strokeWidth=".35" fill="#c7c6b7" />
      ))}
      <path d={path(towerRing) + 'Z'} fill="#7ba6bf" stroke="#2f5d78" strokeWidth="1" />
    </>
  )
})

const grid =
  Array.from({ length: (right - left) / cell - 1 }, (_, i) => `M${left + (i + 1) * cell} ${top}V${bottom}`).join('') +
  Array.from({ length: (bottom - top) / cell - 1 }, (_, i) => `M${left} ${top + (i + 1) * cell}H${right}`).join('')

const ink = { south: '#087664', loop: '#7048b6', tower: '#b0452c' }
// s는 표식의 배율이다. 미니맵은 1m를 1로 그리고 큰 지도는 화면 픽셀에 맞춘다.
function Marks({ stats, trial, s, view }: { stats: Stats; trial?: boolean; s: number; view?: View }) {
  const { x, z, yaw } = stats
  const { track, next } = stats
  const points = track.stops.map((c) => c.point)
  const goal = points.at(-1)
  const target = points[next]
  const color = ink[track.id]
  const way = detour(next, stats, track)
  const dashed = { strokeWidth: 1.1 * s, strokeDasharray: `${2 * s} ${s}` }
  return (
    <>
      {trial && (
        <path
          d={'M' + trialSpawn.x + ' ' + trialSpawn.z + ' V' + gradeEnd}
          stroke="#d38416"
          strokeWidth={1.4 * s}
          strokeDasharray={`${2 * s} ${s}`}
        />
      )}
      {!trial && view && next < 0 && (
        <g fill="none" strokeLinejoin="round">
          <path d={path(lap)} stroke={ink.loop} {...dashed} />
          {course.length > 0 && (
            <>
              <path d={path(course.map((c) => c.point))} stroke="#fff" strokeWidth={1.85 * s} />
              <path d={path(course.map((c) => c.point))} stroke={ink.south} {...dashed} />
            </>
          )}
        </g>
      )}
      {!trial && goal && next >= 0 && (
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          {way && (
            <path className="way" d={path(way.points)} stroke={color} strokeWidth={1.3 * s} strokeDasharray={`0 ${2.4 * s}`} />
          )}
          {/* 지나온 길은 흐리게, 남은 길은 진하게 그려 방향을 알린다. */}
          <path d={path(points)} stroke="#fff" strokeWidth={1.85 * s} />
          <path d={path(points)} stroke={color} strokeWidth={1.1 * s} opacity=".3" />
          {target && (
            <path className="left" d={path(points.slice(Math.max(0, next - 1)))} stroke={color} strokeWidth={1.1 * s} />
          )}
          {target && (
            <circle
              className="next"
              cx={target[0]}
              cy={target[1]}
              r={2.1 * s}
              fill="#00cda4"
              stroke="#104646"
              strokeWidth={0.6 * s}
            />
          )}
          <circle
            cx={goal[0]}
            cy={goal[1]}
            r={1.8 * s}
            fill="#104646"
            stroke="white"
            strokeWidth={0.6 * s}
          />
        </g>
      )}
      {view === 'near' &&
        connections.map(({ point: [u, v], street, s: a, t: b }) => (
          <circle
            key={a.road + '-' + b.road}
            cx={u}
            cy={v}
            r={1.85 * s}
            fill={street ? '#bf531d' : '#047765'}
            stroke="white"
            strokeWidth={0.65 * s}
          />
        ))}
      {!trial && spotIds.map((id) => {
        const seen = stats.visited.includes(id) && !looking(stats.journal, id)
        return (
        <g key={id} transform={`translate(${spots[id].x} ${spots[id].z}) scale(${s})`}>
          <title>{spots[id].name + (seen ? ' 감상 완료' : ' 전망 지점')}</title>
          <path
            d="M0 -3.7 3.2 0 0 3.7 -3.2 0Z"
            fill={seen ? '#116553' : '#ffc34f'}
            stroke="#593d14"
            strokeWidth=".5"
          />
          {seen ? (
            <path d="M-1.4 0 -.4 1 1.6 -1" fill="none" stroke="white" strokeWidth=".7" />
          ) : (
            <circle r=".9" fill="#694719" />
          )}
        </g>
        )
      })}
      {hostIds.map((id) => {
        const at = hostPoints[id]
        if (trial || (!view && Math.hypot(x - at.x, z - at.z) <= 7)) return null
        return (
        <g key={id} transform={`translate(${at.x} ${at.z}) scale(${s})`}>
          <title>산책 안내원 {hosts[id].name}</title>
          <path d="M0 0 -4 -7" stroke="#144947" strokeWidth=".7" />
          <circle cx="-4" cy="-7" r="3.2" fill="#144947" stroke="#fff" strokeWidth=".5" />
          {[-1.4, 0, 1.4].map((offset) => (
            <circle key={offset} cx={offset - 4} cy="-7" r=".45" fill="#ffde82" />
          ))}
        </g>
        )
      })}
      <g className="me" transform={`translate(${x} ${z}) rotate(${-yaw}) scale(${s})`}>
        <circle r={view ? 5.6 : 7} fill="#007fff" opacity=".22" />
        <path
          d={view ? 'M0 -4.2L3.2 3.2L0 2.1L-3.2 3.2Z' : 'M0 -5.2L4 4L0 2.6L-4 4Z'}
          fill="#1267f1"
          stroke="white"
          strokeLinejoin="round"
          strokeWidth=".9"
        />
      </g>
    </>
  )
}

export function MiniMap({ stats, trial }: { stats: Stats; trial?: boolean }) {
  const span = 72
  return (
    <svg
      role="img"
      aria-label={`주변 지도, 현재 위치 ${place(stats)}`}
      viewBox={`${stats.x - span / 2} ${stats.z - span / 2} ${span} ${span}`}
    >
      <Cartography />
      <path
        d={`M${left} ${top}H${right}V${bottom}H${left}Z`}
        fill="none"
        stroke="#2a4751"
        strokeWidth=".55"
        strokeDasharray="1.4 1"
      />
      <Marks stats={stats} trial={trial} s={1} />
    </svg>
  )
}

export function BigMap({ stats, trial, view }: { stats: Stats; trial?: boolean; view: View }) {
  const svg = useRef<SVGSVGElement>(null)
  const [pixels, setPixels] = useState(400)
  // 화면이 작아도 글자와 표식의 크기는 유지한다.
  useLayoutEffect(() => {
    const measure = () => setPixels(svg.current?.clientWidth || 400)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])
  const { x, z, width, height } = frame(view, stats)
  const u = width / pixels
  const bar = view === 'whole' ? 100 : 20
  const at = (px: number, py: number) => `translate(${x + px * u} ${z + py * u}) scale(${u})`
  const tall = height / u
  return (
    <svg
      ref={svg}
      role="img"
      aria-label={`${view === 'whole' ? '전체' : '주변'} 지도, 현재 위치 ${place(stats)}`}
      viewBox={`${x} ${z} ${width} ${height}`}
      style={{ aspectRatio: `${whole.width} / ${whole.height}` }}
    >
      <Cartography />
      <path d={grid} fill="none" stroke="#294750" strokeOpacity=".16" strokeWidth={u} />
      <path
        d={`M${left} ${top}H${right}V${bottom}H${left}Z`}
        fill="none"
        stroke="#2a4751"
        strokeWidth={1.4 * u}
        strokeDasharray={`${5 * u} ${3 * u}`}
      />
      <g fontSize={12 * u} strokeWidth={3 * u}>
        <text x={120} y={-140}>
          석촌호수 동호
        </text>
        <text x={tower[0]} y={tower[1] + 32 + 14 * u}>
          롯데월드타워
        </text>
      </g>
      <Marks stats={stats} trial={trial} s={2.2 * u} view={view} />
      <g transform={at(pixels - 24, 24)}>
        <title>실제 북쪽</title>
        <circle r="17" fill="#fffffff0" />
        {/* 지도의 위쪽은 실제 북쪽에서 0.55라디안 돌아가 있다. */}
        <path
          transform={`rotate(${(0.55 * 180) / Math.PI})`}
          d="M0 -13L4.6 6L0 3L-4.6 6Z"
          fill="#c8442c"
          stroke="#fff"
          strokeWidth=".6"
        />
        <text fontSize="11" strokeWidth="3" y="29">
          북
        </text>
      </g>
      <g transform={at(12, tall - 12)} className="scale">
        <path d={`M0 -5V0H${bar / u}V-5`} fill="none" stroke="#fff" strokeWidth="5" />
        <path d={`M0 -5V0H${bar / u}V-5`} fill="none" stroke="#162f49" strokeWidth="2" />
        <text fontSize="11" strokeWidth="3" x={bar / u / 2} y="-8">
          {bar} m
        </text>
      </g>
    </svg>
  )
}
