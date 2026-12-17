import '../03-physics/course.css'

export function EnvironmentTabs({ lake }: { lake: boolean }) {
  return (
    <nav className="physics-tabs" aria-label="환경 실험">
      <a href="#05-environment" aria-current={!lake ? 'page' : undefined}>
        L10 노을과 야간
      </a>
      <a href="#05-lake" aria-current={lake ? 'page' : undefined}>
        L11 호수와 음향
      </a>
    </nav>
  )
}
