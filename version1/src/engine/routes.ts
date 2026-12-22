export const route = (hash: string) => (hash === '#map' ? 'map' : 'walk')
export type Mode = ReturnType<typeof route>

export function listen(target: Window, set: (mode: Mode) => void) {
  const sync = () => set(route(target.location.hash))
  sync()
  target.addEventListener('hashchange', sync)
  return () => target.removeEventListener('hashchange', sync)
}
