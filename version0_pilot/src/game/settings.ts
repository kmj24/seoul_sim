import { defaultSettings, rememberCity } from '../experiments/04-city/city'

// 실험 장면이 브라우저에 남긴 설정은 모두 이 접두사를 쓴다. 자유 플레이 진행은 IndexedDB에 따로 있다.
export const prefix = 'seoul-sim.pilot.'

type Store = Pick<Storage, 'length' | 'key' | 'removeItem'>
function sweep(store: Store) {
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key?.startsWith(prefix)) keys.push(key)
  }
  keys.forEach(key => store.removeItem(key))
  return keys
}

// L09 시점, L10 조명 비교, L11 최근 비교, L12.5 모델별 정렬과 P4 도시 설정을 기본값으로 돌린다.
// 실험용 의뢰 저장(L16)과 자유 플레이 저장은 지우지 않는다.
export function resetExperiments(local: Store = localStorage, session: Store = sessionStorage) {
  rememberCity(defaultSettings)
  return [...sweep(local), ...sweep(session)]
}
