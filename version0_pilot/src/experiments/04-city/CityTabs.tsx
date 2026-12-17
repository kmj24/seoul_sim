import '../03-physics/course.css'
export function CityTabs({ walk = false, view = false }: { walk?: boolean; view?: boolean }) {
  return (
    <nav className="physics-tabs" aria-label="도시 실험 선택">
      <a href="#04-city" aria-current={walk || view ? undefined : 'page'}>
        L07 · 도시 생성
      </a>
      <a href="#04-walk" aria-current={walk ? 'page' : undefined}>
        L08 · 지면과 동선
      </a>
      <a href="#04-view" aria-current={view ? 'page' : undefined}>
        L09 · 반복 소품과 조망
      </a>
    </nav>
  )
}
