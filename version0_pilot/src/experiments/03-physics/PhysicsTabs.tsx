import './course.css'
export function PhysicsTabs({ course }: { course: boolean }) {
  return (
    <nav className="physics-tabs" aria-label="물리 실험 선택">
      <a href="#03-physics" aria-current={!course ? 'page' : undefined}>
        L05 · 수직 점프
      </a>
      <a href="#03-course" aria-current={course ? 'page' : undefined}>
        L06 · 장애물 보행
      </a>
    </nav>
  )
}
