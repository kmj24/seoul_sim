import { loadTile } from '../src/world/area'
import { plan } from '../src/world/zones'

// 불러오기와 무관한 검사에서 남측 주변 5×5칸을 한 번에 준비한다.
export const loadSouth = () => Promise.all([...plan({ x: -10, z: -10 }).keys()].map(loadTile))
