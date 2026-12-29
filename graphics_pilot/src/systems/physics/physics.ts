import R from '@dimforge/rapier3d-compat'

// StrictMode 재마운트와 빠른 장면 왕복에서도 WASM 초기화는 한 번만 공유한다.
let ready: Promise<void> | undefined
export function initPhysics() {
  return (ready ??= R.init().catch((error) => {
    ready = undefined
    throw error
  }))
}

export const dt = 1 / 60
export const radius = 0.36,
  halfSegment = 0.5,
  center = halfSegment + radius
