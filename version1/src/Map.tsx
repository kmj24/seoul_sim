import { memo } from 'react'
import { bank, hostPoint, roads, trees, trialSpawn, type Pair, type Tile } from './world/site'
import { connections } from './world/connections'
import { gradeEnd } from './world/terrain'
import { overlook } from './game/lookout'
import { course } from './game/course'
import type { Stats } from './game/session'

const path = (points: Pair[]) => 'M' + points.map((p) => p.join(',')).join('L')
const Cartography = memo(function Cartography({ tiles, large }: { tiles: Tile[]; large: boolean }) {
  return (
    <>
      <rect x="-140" y="-140" width="280" height="280" fill="#eee8d5" />
      <path d="M-140,-140H140V-8L-140,57Z" fill="#a9d28f" />
      <path d={path([...bank, [200, -140], [-140, -140]]) + 'Z'} fill="#55b8d7" />
      {roads.map((r, i) => (
        <path
          key={i}
          d={path(r.line)}
          fill="none"
          stroke={r.width > 4 ? '#fdf5df' : '#fff9de'}
          strokeWidth={r.width}
        />
      ))}
      {trees.map(([x, z], i) => (
        <circle key={i} cx={x} cy={z} r={1.7} fill="#64a576" />
      ))}
      {tiles.flatMap((t) =>
        t.buildings.map((b) => (
          <path key={t.id + b.osm} d={path(b.ring) + 'Z'} stroke="#aaa990" strokeWidth=".35" fill="#c7c6b7" />
        )),
      )}
      {large && (
        <>
          <path
            d="M-50 0H50 M0 -50V50"
            stroke="#294750"
            strokeOpacity=".5"
            strokeWidth=".35"
            strokeDasharray="1.3 1.3"
          />
          <text y="-39">석촌호수 동호</text>
          <text x="12" y="-14">
            호수 산책로
          </text>
          <text x="-16" y="20">
            석촌호수로
          </text>
        </>
      )}
    </>
  )
})

export function MapPanel({
  stats,
  large = false,
  tiles,
  trial,
}: {
  trial?: boolean
  stats: Stats
  large?: boolean
  tiles: Tile[]
}) {
  const { x, z, yaw } = stats
  const seen = stats.visited && stats.quest.phase !== 'view'
  const span = large ? 108 : 72
  return (
    <svg
      role="img"
      aria-label="석촌호수 산책 구역과 내 위치"
      viewBox={large ? '-54 -54 108 108' : `${x - span / 2} ${z - span / 2} ${span} ${span}`}
    >
      <Cartography tiles={tiles} large={large} />
      <rect
        x="-50"
        y="-50"
        width="100"
        height="100"
        fill="none"
        stroke="#2a4751"
        strokeWidth=".55"
        strokeDasharray="1.4 1"
      />
      {trial && (
        <path
          d={'M' + trialSpawn.x + ' ' + trialSpawn.z + ' V' + gradeEnd}
          stroke="#d38416"
          strokeWidth="1.4"
          strokeDasharray="2 1"
        />
      )}
      {!trial && course.length > 0 && (large || stats.next >= 0) && (
        <g fill="none" strokeLinejoin="round">
          <path d={path(course.map((c) => c.point))} stroke="#fff" strokeWidth="1.85" />
          <path
            d={path(course.map((c) => c.point))}
            stroke="#087664"
            strokeWidth="1.1"
            strokeDasharray={stats.next < 0 ? '2 1' : undefined}
          />
          {course[stats.next] && (
            <circle
              cx={course[stats.next].point[0]}
              cy={course[stats.next].point[1]}
              r="2.1"
              fill="#00cda4"
              stroke="#104646"
              strokeWidth=".6"
            />
          )}
          <circle
            cx={course[course.length - 1].point[0]}
            cy={course[course.length - 1].point[1]}
            r="1.8"
            fill="#104646"
            stroke="white"
            strokeWidth=".6"
          />
        </g>
      )}
      {large &&
        connections.map(({ point: [u, v], street, s, t }) => (
          <circle
            key={s.road + '-' + t.road}
            cx={u}
            cy={v}
            r="1.85"
            fill={street ? '#bf531d' : '#047765'}
            stroke="white"
            strokeWidth=".65"
          />
        ))}
      {!trial && (
        <g transform={'translate(' + overlook.x + ' ' + overlook.z + ')'}>
          <title>{seen ? '롯데월드타워 감상 완료' : '롯데월드타워 전망 지점'}</title>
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
      )}
      {!trial && (large || Math.hypot(x - hostPoint.x, z - hostPoint.z) > 7) && (
        <g transform={`translate(${hostPoint.x} ${hostPoint.z})`}>
          <title>산책 안내원 다온</title>
          <path d="M0 0 -4 -7" stroke="#144947" strokeWidth=".7" />
          <circle cx="-4" cy="-7" r="3.2" fill="#144947" stroke="#fff" strokeWidth=".5" />
          {[-1.4, 0, 1.4].map((offset) => (
            <circle key={offset} cx={offset - 4} cy="-7" r=".45" fill="#ffde82" />
          ))}
        </g>
      )}
      <g transform={`translate(${x} ${z}) rotate(${-yaw}) scale(${large ? 0.73 : 1})`}>
        <circle r="7" fill="#007fff" opacity=".22" />
        <path
          d="M0 -5.2L4 4L0 2.6L-4 4Z"
          fill="#1267f1"
          stroke="white"
          strokeLinejoin="round"
          strokeWidth=".9"
        />
      </g>
    </svg>
  )
}
