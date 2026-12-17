import type { Frame } from './camera'
import type { Effects } from './effects'
import type { World } from '../game/world'
import { rating } from '../game/run'
import type { BossPhase, GameEvent, Point } from '../game/types'
import type { Language } from '../ui/locale'
import type { MenuModel } from '../ui/menu'
import type { AudioEngine } from '../audio/AudioEngine'
import { nextObjective } from '../ui/hud'

interface Inspector {
  menu: MenuModel
  world: World
  frame: Frame
  fx: Effects
  cursor: Point
  hitstop: number
  eventCounts: Partial<Record<GameEvent['type'], number>>
}

/** Only return detached, serializable values. Never expose the live world or DOM. */
export function snapshot(data: Inspector) {
  const { menu, world: w, frame: f, fx, cursor, hitstop, eventCounts } = data
  const {
    width,
    height,
    player,
    gate,
    time,
    status,
    rocks,
    anchors,
    cores,
    enemies,
    mines,
    crystals,
    decoys,
    waves,
    tether,
    tutorial,
    score,
    combo,
    comboTime,
    collected,
    upgrades,
    hookRange,
    alert,
  } = w
  const aim = { x: cursor.x + f.x, y: cursor.y + f.y }
  const target = w.getTarget(aim.x, aim.y)
  const objective = nextObjective(w)
  return structuredClone({
    scene: menu.scene,
    page: menu.page,
    language: menu.lang,
    paused: menu.scene === 'paused',
    mode: menu.run.mode,
    depth: w.depthId,
    depthId: w.depthId,
    depthMeters: [400, 1200, 2400, 3800, 5200][w.depthId - 1],
    wave: w.wave,
    inKelp: w.inKelp,
    chargeTime: w.chargeTime,
    medusae: w.medusae,
    kelp: w.kelp,
    vents: w.vents,
    lights: w.lights,
    arcs: w.arcs,
    shockwaves: w.shockwaves,
    boss: w.boss,
    bossPhase: w.boss?.phase ?? 0,
    report: menu.run.total,
    grade:
      status === 'victory'
        ? rating(menu.run.total).rank
        : status === 'upgrade' && !w.wave
          ? rating(menu.run.stage).rank
          : null,
    records: menu.profile,
    status,
    width,
    height,
    time,
    player,
    gate,
    rocks,
    anchors,
    cores,
    enemies,
    mines,
    crystals,
    decoys,
    waves,
    tether,
    tutorial,
    score,
    combo,
    comboTime,
    collected,
    upgrades,
    hookRange,
    alert,
    aim,
    target: target?.id ?? null,
    objective,
    waypoint: w.waypointTo(objective),
    camera: f,
    hitstop,
    slams: fx.slamCount,
    events: eventCounts,
    activeEffects: fx.bursts,
    upgradeOptions: menu.options,
    selectedUpgrade: menu.selected ?? null,
  })
}

export interface Debug {
  getState(): ReturnType<typeof snapshot>
  getAudioStatus(): ReturnType<AudioEngine['getStatus']>
  setLanguage(lang: Language): boolean
  loadDepth(depth: number): boolean
  openUpgradeBay(): void
  startEndless(): void
  setBossPhase(phase: BossPhase | 'finisher'): boolean
  triggerVictory(): void
  triggerGameOver(): void
}
declare global {
  interface Window {
    __ABYSSAL_DEBUG__: Debug
  }
}
