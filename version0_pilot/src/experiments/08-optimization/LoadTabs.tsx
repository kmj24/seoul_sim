import '../03-physics/course.css'

export function LoadTabs({ zones }: { zones: boolean }) {
  return (
    <nav className="physics-tabs" aria-label="성능 실험">
      <a href="#08-load" aria-current={!zones ? 'page' : undefined}>
        L17 반복 건물
      </a>
      <a href="#08-zones" aria-current={zones ? 'page' : undefined}>
        L18 구역 생명주기
      </a>
    </nav>
  )
}
