import { trials } from './benchmark'
import type { Score } from './lakeStage'

const key = 'seoul-sim.pilot.L11.last.v1'
export function readScore(): Score | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (!value || typeof value.pixels !== 'string' || !/^\d+ × \d+$/.test(value.pixels)) return
    const { results, images } = value
    if (
      !Array.isArray(images) ||
      !Array.isArray(results) ||
      images.length !== trials.length ||
      results.length !== trials.length
    )
      return
    if (!images.every((v) => typeof v === 'string' && /^data:image\/(webp|png);base64,/.test(v))) return
    if (!results.every((r) => r && [r.mean, r.p95, r.draws].every((v) => Number.isFinite(v) && v >= 0)))
      return
    return value
  } catch {
    return
  }
}
export function storeScore(score?: Score) {
  try {
    if (score) sessionStorage.setItem(key, JSON.stringify(score))
    else sessionStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
