import { StrictMode, Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { WebGLRenderer } from 'three'
import '@fontsource-variable/pretendard/dynamic-subset.css'
import './style.css'

// 지도 데이터는 잠실 지도를 열 때만 읽는다. 기존 루트 주소도 지도를 가리킨다.
const MapLab = lazy(() => import('./MapLab'))
const BasicScene = lazy(() => import('./experiments/01-basic-scene'))
const Character = lazy(() => import('./experiments/02-character'))
const Physics = lazy(() => import('./experiments/03-physics'))
const Course = lazy(() => import('./experiments/03-physics/CourseLab'))
const City = lazy(() => import('./experiments/04-city'))
const WalkLab = lazy(() => import('./experiments/04-city/WalkLab'))
const ViewLab = lazy(() => import('./experiments/04-city/ViewLab'))
const Environment = lazy(() => import('./experiments/05-environment'))
const LakeLab = lazy(() => import('./experiments/05-environment/LakeLab'))
const PivotLab = lazy(() => import('./experiments/06-animation'))
const ImportLab = lazy(() => import('./experiments/06-animation/ImportLab'))
const MotionLab = lazy(() => import('./experiments/06-animation/MotionLab'))
const Neighborhood = lazy(() => import('./experiments/07-rpg'))
const Benchmark = lazy(() => import('./experiments/08-optimization'))
const ZoneLab = lazy(() => import('./experiments/08-optimization/ZoneLab'))
const JamsilWalk = lazy(() => import('./game/JamsilWalk'))
const FreePlay = lazy(() => import('./game/FreePlay'))
const routes = [
  { hash: '#00-map', title: '잠실과 한강 일대', scene: MapLab },
  { hash: '#01-basic-scene', title: '좌표와 카메라 투영', scene: BasicScene },
  { hash: '#02-character', title: '3인칭 추적 카메라', scene: Character },
  { hash: '#03-physics', title: '캡슐과 지면', scene: Physics },
  { hash: '#03-course', title: '경사와 가림', scene: Course },
  { hash: '#04-city', title: '가상 도시 생성', scene: City },
  { hash: '#04-walk', title: '광장에서 호수까지', scene: WalkLab },
  { hash: '#04-view', title: '타워와 호수', scene: ViewLab },
  { hash: '#05-environment', title: '정오와 노을, 밤', scene: Environment },
  { hash: '#05-lake', title: '호수와 음향', scene: LakeLab },
  { hash: '#06-animation', title: '캐릭터와 피벗', scene: PivotLab },
  { hash: '#06-import', title: '캐릭터 교체', scene: ImportLab },
  { hash: '#06-motion', title: '모션 전환', scene: MotionLab },
  { hash: '#07-npc', title: 'NPC와 지도', scene: Neighborhood },
  { hash: '#08-load', title: '반복 건물 부하 시험', scene: Benchmark },
  { hash: '#08-zones', title: '구역 생명주기', scene: ZoneLab },
  { hash: '#jamsil-walk', title: '잠실 거리 걷기', scene: JamsilWalk },
  { hash: '#play', title: '자유 플레이', scene: FreePlay },
]
const currentPhase = () => routes.find((route) => route.hash === location.hash) ?? routes[0]

function App() {
  const [phase, setPhase] = useState(currentPhase)
  const [renderer, setRenderer] = useState<WebGLRenderer | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    function select() {
      setPhase(currentPhase())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', select)
    return () => window.removeEventListener('hashchange', select)
  }, [])
  useEffect(() => {
    document.title = phase.title + ' · Seoul Sim Lab'
  }, [phase])

  // 각 단계는 같은 WebGL 컨텍스트를 빌려 쓴다. 장면이 바뀔 때는 해당 단계의 자원만 반환한다.
  useLayoutEffect(() => {
    try {
      const shared = new WebGLRenderer({ alpha: true, antialias: true })
      setRenderer(shared)
      return () => shared.dispose()
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [])
  if (failed)
    return (
      <main className="wrap" role="alert">
        WebGL 2를 시작할 수 없습니다. 그래픽 가속을 지원하는 브라우저에서 열어 주세요.
      </main>
    )
  const Experiment = phase.scene
  return (
    <Suspense fallback={<main className="wrap">실험을 불러오는 중…</main>}>
      {renderer && <Experiment renderer={renderer} />}
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
