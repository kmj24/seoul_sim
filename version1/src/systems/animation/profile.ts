export const slots = { idle: '대기', walk: '걷기', run: '달리기', jump: '점프', land: '착지' }
export type Motion = keyof typeof slots
export type Mapping = Partial<Record<Motion, number>>
export const slotKeys = Object.keys(slots) as Motion[]
