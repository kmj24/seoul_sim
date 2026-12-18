import { Bot, Sunset, BookOpen, Building2, Box, Atom, Footprints, Gamepad2, Map, Orbit } from 'lucide-react'

export function Header({ phase, onHelp }: { phase: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9; onHelp: () => void }) {
  return (
    <header>
      <div className="wrap">
        <div className="logo">
          <span>
            <Box size={21} strokeWidth={2.25} />
          </span>
          Seoul Sim
          <i />
          <small>Pilot Lab</small>
        </div>
        <nav aria-label="실험 단계" className="phase-links">
          <a href="#00-map" aria-current={phase === 0 ? 'page' : undefined}>
            <Map />
            P0 잠실 지도
          </a>
          <a href="#01-basic-scene" aria-current={phase === 1 ? 'page' : undefined}>
            <Orbit />
            P1 좌표 실험
          </a>
          <a href="#02-character" aria-current={phase === 2 ? 'page' : undefined}>
            <Footprints />
            P2 이동 실험
          </a>
          <a href="#03-physics" aria-current={phase === 3 ? 'page' : undefined}>
            <Atom />
            P3 물리 실험
          </a>
          <a href="#04-city" aria-current={phase === 4 ? 'page' : undefined}>
            <Building2 />
            P4 가상 도시
          </a>
          <a href="#05-environment" aria-current={phase === 5 ? 'page' : undefined}>
            <Sunset />
            P5 빛 실험
          </a>
          <a href="#06-animation" aria-current={phase === 6 ? 'page' : undefined}>
            <Bot />
            P6 캐릭터
          </a>
          <a href="#07-npc" aria-current={phase === 7 ? 'page' : undefined}>
            <Map />
            P7 NPC와 지도
          </a>
          <a href="#08-load" aria-current={phase === 8 ? 'page' : undefined}>
            <Building2 />
            P8 성능
          </a>
          <a href="#play" className="play-link" aria-current={phase === 9 ? 'page' : undefined}>
            <Gamepad2 />
            자유 플레이
          </a>
        </nav>
        <button className="help" onClick={onHelp}>
          <BookOpen />
          학습 가이드
        </button>
      </div>
    </header>
  )
}
