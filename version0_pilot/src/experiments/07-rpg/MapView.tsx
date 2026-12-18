import type { District } from '../04-city/district'
import { lake, plaza, overlook } from '../04-city/district'
import type { Report } from '../04-city/walkStage'
import type { Person } from './people'

export function MapView({ district, m, people }: { district: District; m: Report; people: Person[] }) {
  const [x, z] = plaza
  const half = Math.max(32, Math.abs(m.z - z) + 5, (Math.abs(m.x - x) + 5) / 1.4)
  const unit = half / 32
  return (
    <svg className="district-map" role="img" aria-label="북쪽이 위인 광장 지도"
      viewBox={[-half * 1.4, -half, half * 2.8, half * 2].join(' ')}>
      <g transform={`translate(${-x} ${-z})`}>
        <rect x="-150" y="-150" width="300" height="300" fill="#edf2f7" />
        <path d="M-90 -150V150M-30 -150V94M30 -150V94M90 -150V150M-150 -90H150M-150 -30H150M-150 30H150M-86 87H86" stroke="#d6e0ef" strokeWidth="6" />
        <rect x={lake.left} y={lake.near} width={lake.right-lake.left} height={lake.far-lake.near} fill="#87dce6" />
        {district.buildings.map(b => <rect key={b.id} x={b.position.x-b.width/2} y={b.position.z-b.depth/2}
          width={b.width} height={b.depth} rx="1" fill="#bacadc" />)}
        <rect x={lake.left} y={lake.near - 12} width={lake.right - lake.left} height="12" fill="#15bea1" opacity=".18" />
        <text x={x + 5} y={overlook[1] + 1} fontSize="4" fill="#055849">수변 촬영 구역</text>
        {people.map(p => <circle key={p.name} aria-label={p.name} cx={p.x} cy={p.z} r={1.25*unit}
          fill={p.color} stroke="white" strokeWidth={0.4*unit} />)}
        <g aria-label="내 위치" transform={`translate(${m.x} ${m.z}) scale(${unit}) rotate(${-m.yaw})`}>
          <path d="M0 -2.4 L-1.6 1.6 L0 1 L1.6 1.6 Z" fill="#ff862e" stroke="#753c13" strokeWidth=".35" />
        </g>
      </g>
    </svg>
  )
}
