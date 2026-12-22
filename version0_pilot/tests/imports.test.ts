import { expect, it } from 'vitest'

it('게임과 공용 코드가 실험 장면이나 스타일에 의존하지 않는다', () => {
  const files = import.meta.glob<string>('../src/{engine,game,systems,components}/**/*.{ts,tsx,css}',
    { query: '?raw', import: 'default', eager: true })
  expect(Object.keys(files).length).toBeGreaterThan(30)
  const dependencies = Object.keys(files).filter(file =>
    /(?:from\s*|import\s*\(?\s*)['"][^'"]*experiments\//.test(files[file]))
  expect(dependencies).toEqual([])
})
