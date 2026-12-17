import { clamp } from '../engine/math'
import { World } from './world'
import { UPGRADES, type DepthId, type GameEvent, type UpgradeId } from './types'

export type Mode = 'campaign' | 'direct' | 'endless'
export type Rank = 'S' | 'A' | 'B' | 'C'
export const ranks: Rank[] = ['S', 'A', 'B', 'C']
export const depths: DepthId[] = [1, 2, 3, 4, 5]
export function validDepth(n: number): n is DepthId {
  return depths.some((id) => id === n)
}

export const presets: Record<DepthId, readonly UpgradeId[]> = {
  1: [],
  2: ['winch'],
  3: ['siren', 'nova'],
  4: ['winch', 'harmonic', 'siphon'],
  5: ['winch', 'thermal', 'nova', 'titanium'],
}

// Once every permanent slot is fitted, endless dives can still pick a wave supply.
export const supplies = ['repair', 'shield', 'boost'] as const
export type Option = UpgradeId | (typeof supplies)[number]
export function isModule(id: Option): id is UpgradeId {
  return UPGRADES.some((key) => id === key)
}
export function offers(equipped: readonly UpgradeId[], random = Math.random): Option[] {
  const pool: Option[] = UPGRADES.filter((k) => !equipped.includes(k))
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return [...pool, ...supplies].slice(0, 3)
}

export type Report = {
  time: number
  par: number
  score: number
  slams: number
  tactics: number
  peakCombo: number
  hull: number
  collected: number
  required: number
  heart: boolean
  retries: number
}
const targets: Record<DepthId, number> = { 1: 42, 2: 55, 3: 65, 4: 76, 5: 100 }
export function rating(stats: Report) {
  // A direct dive into the arena has no relic route. The heart is its only recovery.
  const completion = stats.required ? stats.collected / stats.required : Number(stats.heart)
  const speed = clamp((2.5 - stats.time / Math.max(stats.par, 1)) / 1.5)
  // Timed traps and boss counters can be further apart than the live combo window.
  const mastery = clamp(Math.max(stats.peakCombo / 4, stats.tactics / 5))
  const points = Math.round(30 * speed + 25 * clamp(stats.hull) + 20 * mastery + 25 * clamp(completion))
  const rank: Rank = points >= 90 ? 'S' : points >= 75 ? 'A' : points >= 55 ? 'B' : 'C'
  return { points, rank }
}

/** A World lasts for one attempt. The run keeps only completed legs and a depth-entry checkpoint. */
export class Run {
  world: World
  readonly legs: Report[] = []
  private slams = 0
  private lostTime = 0
  private retries = 0
  private entryHp = 100
  private entrySupply?: Option
  private entryScore = 0
  private damage = 0
  assisted = false

  constructor(
    readonly mode: Mode = 'campaign',
    readonly startDepth: DepthId = 1,
  ) {
    this.world =
      mode === 'endless'
        ? new World([], 5, 1)
        : mode === 'direct'
          ? new World(presets[startDepth], startDepth)
          : new World()
    this.entryHp = this.world.player.hp
  }

  count(event: GameEvent) {
    if (event.type === 'slam') this.slams++
    if (event.type === 'hit') this.damage += event.amount ?? 0
  }

  get stage(): Report {
    const w = this.world,
      p = w.player
    return {
      time: w.time + this.lostTime,
      par: targets[w.depthId],
      score: w.score - this.entryScore,
      slams: this.slams,
      tactics: w.tactics,
      peakCombo: w.peakCombo,
      collected: w.collected,
      required: w.cores.length,
      // Repairs restore the ship, but a clean passage still earns the best mark.
      hull: clamp((p.hp - Math.max(0, this.damage - (p.maxHp - p.hp)) * 0.35) / p.maxHp),
      heart: w.status === 'victory',
      retries: this.retries,
    }
  }

  get total(): Report {
    const stats = this.stage
    for (const leg of this.legs) {
      stats.time += leg.time
      stats.par += leg.par
      stats.slams += leg.slams
      stats.tactics += leg.tactics
      stats.score += leg.score
      stats.peakCombo = Math.max(stats.peakCombo, leg.peakCombo)
      stats.collected += leg.collected
      stats.required += leg.required
      stats.hull += leg.hull
      stats.retries += leg.retries
    }
    stats.hull /= this.legs.length + 1
    return stats
  }

  private enter(ids: readonly UpgradeId[], depth: DepthId, wave: number) {
    const w = (this.world = new World(ids, depth, wave))
    const p = w.player
    w.score = this.entryScore
    p.hp = this.entrySupply === 'repair' ? p.maxHp : Math.min(this.entryHp, p.maxHp)
    if (this.entrySupply === 'shield') p.invulnerable = 8
    if (this.entrySupply === 'boost') p.boost = 18
    this.slams = this.damage = 0
    return w
  }

  retry() {
    // Endless death ends the streak. Campaign retries roll back all pickups and points.
    if (this.mode === 'endless') {
      this.legs.length = 0
      this.lostTime = this.retries = this.entryScore = 0
      this.entryHp = 100
      this.entrySupply = undefined
      return this.enter([], 5, 1)
    }
    this.lostTime += this.world.time
    this.retries++
    return this.enter(this.world.upgrades, this.world.depthId, 0)
  }

  advance(choice: Option) {
    const w = this.world
    const upgrade = isModule(choice)
    if (w.status !== 'upgrade' || (!w.wave && w.depthId === 5)) return false
    if (upgrade ? w.upgrades.includes(choice) : !w.wave || w.upgrades.length <= UPGRADES.length - 3)
      return false
    const ids = [...w.upgrades]
    if (upgrade) ids.push(choice)
    this.legs.push(this.stage)
    this.entryScore = w.score
    this.entrySupply = choice
    const repaired = Math.max(w.player.hp + (w.wave ? 12 : 24), w.wave ? 1 : 65)
    this.entryHp = repaired + (choice === 'titanium' ? 35 : 0)
    this.lostTime = this.retries = 0
    this.enter(ids, w.wave ? 5 : ((w.depthId + 1) as DepthId), w.wave ? w.wave + 1 : 0)
    return true
  }
}
