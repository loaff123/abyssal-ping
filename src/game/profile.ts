import { depths, ranks, rating, type Rank, type Report, type Run } from './run'
import type { DepthId } from './types'

const KEY = 'abyssal-ping.records.v2'
export type RecordEntry = { rank: Rank; score: number; time: number }
export interface Profile {
  campaign?: RecordEntry
  depths: Partial<Record<DepthId, RecordEntry>>
  endless: { score: number; wave: number }
}
type Store = Pick<Storage, 'getItem' | 'setItem'>
const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
function entry(data?: RecordEntry): RecordEntry | undefined {
  if (
    !data ||
    !ranks.includes(data.rank) ||
    !natural(data.score) ||
    !Number.isFinite(data.time) ||
    data.time < 0
  )
    return
  return { rank: data.rank, score: data.score, time: data.time }
}

export function loadProfile(store?: Store): Profile {
  const profile: Profile = { depths: {}, endless: { score: 0, wave: 0 } }
  try {
    const saved = JSON.parse((store ?? localStorage).getItem(KEY) ?? 'null') as Profile | null
    if (!saved) return profile
    for (const depth of depths) {
      const best = entry(saved.depths?.[depth])
      if (best) profile.depths[depth] = best
    }
    profile.campaign = entry(saved.campaign)
    if (natural(saved.endless?.score) && natural(saved.endless?.wave)) {
      profile.endless = { score: saved.endless.score, wave: saved.endless.wave }
    }
  } catch {
    /* Storage may be unavailable. Keep playing with session records. */
  }
  return profile
}

// These are independent records. A faster clear never erases the best rank or high score.
function best(previous: RecordEntry | undefined, report: Report): RecordEntry {
  const { rank } = rating(report)
  if (!previous) return { rank, time: report.time, score: report.score }
  return {
    rank: ranks[Math.min(ranks.indexOf(rank), ranks.indexOf(previous.rank))],
    score: Math.max(previous.score, report.score),
    time: Math.min(previous.time, report.time),
  }
}

export function recordRun(profile: Profile, run: Run, store?: Store) {
  if (run.assisted) return false
  const w = run.world
  if (run.mode === 'endless') {
    const old = profile.endless
    if (w.score <= old.score && w.wave <= old.wave) return false
    profile.endless = { score: Math.max(w.score, old.score), wave: Math.max(w.wave, old.wave) }
  } else {
    if (w.status !== 'victory' && w.status !== 'upgrade') return false
    profile.depths[w.depthId] = best(profile.depths[w.depthId], run.stage)
    if (w.status === 'victory' && run.mode === 'campaign' && run.legs.length === 4)
      profile.campaign = best(profile.campaign, run.total)
  }
  try {
    ;(store ?? localStorage).setItem(KEY, JSON.stringify(profile))
  } catch {
    /* In-memory fallback. */
  }
  return true
}
