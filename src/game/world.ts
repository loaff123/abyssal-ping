import { Combat } from './combat'
import { buildDepth } from './depths'
import { bearing, clearSegment, distance, moveBody, tick } from './geometry'
import { findTarget, Harpoon } from './harpoon'
import { Habitat } from './habitat'
import { Leviathan } from './leviathan'
import { Navigation } from './navigation'
import { Sonar } from './sonar'
import type {
  Arc,
  BossPhase,
  Decoy,
  DepthId,
  EventType,
  GameEvent,
  GameInput,
  Point,
  Shockwave,
  Target,
  Tether,
  UpgradeId,
  Wave,
  WorldState,
} from './types'
import { stunEnemy, updateWildlife } from './wildlife'

/** Deterministic simulation. No rendering, DOM, audio or wall-clock access. */
export class World implements WorldState {
  readonly depthId: DepthId
  readonly width
  readonly height
  readonly rocks
  readonly player
  readonly anchors
  readonly cores
  readonly enemies
  readonly mines
  readonly crystals
  readonly gate
  readonly medusae
  readonly kelp
  readonly vents
  readonly lights
  arcs: Arc[] = []
  shockwaves: Shockwave[] = []
  boss: Leviathan | null = null
  readonly upgrades: UpgradeId[] = []
  readonly tutorial = { move: false, ping: false, hook: false, dash: false, decoy: false }
  readonly navigation: Navigation
  decoys: Decoy[] = []
  waves: Wave[] = []
  tether: Tether | null = null
  time = 0
  score = 0
  combo = 0
  comboTime = 0
  tactics = 0
  peakCombo = 0
  collected = 0
  status: WorldState['status'] = 'playing'
  private readonly sonar = new Sonar()
  private readonly harpoon = new Harpoon()
  private habitat: Habitat
  readonly combat = new Combat()
  private events: GameEvent[] = []
  private silent = 0
  private pressureTick = 0

  constructor(
    upgrades: readonly UpgradeId[] = [],
    depthId: DepthId = 1,
    readonly wave = 0,
  ) {
    this.depthId = wave > 0 ? 5 : depthId
    const map = buildDepth(this.depthId, wave)
    this.width = map.width
    this.height = map.height
    this.rocks = map.rocks
    this.player = map.player
    this.anchors = map.anchors
    this.cores = map.cores
    this.enemies = map.enemies
    this.mines = map.mines
    this.crystals = map.crystals
    this.gate = map.gate
    this.medusae = map.medusae
    this.kelp = map.kelp
    this.vents = map.vents
    this.lights = map.lights
    this.habitat = new Habitat(this.mines)
    this.navigation = new Navigation(this.rocks, this.width, this.height)
    for (const id of upgrades) this.applyUpgrade(id)
    if (this.depthId === 5 && !wave) this.boss = new Leviathan(this)
  }

  setBossPhase(phase: BossPhase | 'finisher'): boolean {
    if (!this.boss || ![1, 2, 3, 'finisher'].includes(phase)) return false
    // Restart the encounter from a clean arena while keeping the fitted
    // modules. A projectile or delayed heat blast must not cross a QA jump.
    this.cancelInput()
    this.combat.reset()
    this.shockwaves = []
    this.enemies.length = 0
    this.waves.length = this.decoys.length = 0
    this.events = []
    const map = buildDepth(5, 0)
    this.vents.splice(0, this.vents.length, ...map.vents)
    this.mines.splice(0, this.mines.length, ...map.mines)
    this.crystals.splice(0, this.crystals.length, ...map.crystals)
    this.anchors.forEach((a) => {
      a.glow = 0
    })
    this.habitat = new Habitat(this.mines)
    const { maxHp, maxDecoys } = this.player
    Object.assign(this.player, map.player, { maxHp, hp: maxHp, maxDecoys, decoys: maxDecoys })
    this.silent = this.pressureTick = this.combo = this.comboTime = this.time = 0
    this.tactics = this.peakCombo = 0
    this.status = 'playing'
    this.boss = new Leviathan(this, phase)
    return true
  }

  get chargeTime() {
    return this.upgrades.includes('capacitor') ? 0.45 * 0.65 : 0.45
  }
  get inKelp() {
    const p = this.player
    return this.kelp.some((k) => ((p.x - k.x) / k.rx) ** 2 + ((p.y - k.y) / k.ry) ** 2 <= 1)
  }

  get hookRange() {
    return this.upgrades.includes('winch') ? 430 * 1.3 : 430
  }
  get decoyInterval() {
    return this.upgrades.includes('siren') ? 8.25 : 11
  }
  get alert() {
    if (this.boss && ['telegraph', 'charge', 'chant'].includes(this.boss.state)) return 1
    return this.enemies.some(
      (e) => e.alive && (e.alert > 0 || e.state === 'attack' || e.state === 'telegraph'),
    )
      ? 1
      : 0
  }

  getTarget(aimX: number, aimY: number): Target | null {
    return findTarget(this, aimX, aimY)
  }

  waypointTo(point: Point): Point {
    return this.navigation.next(this.player, point)
  }

  applyUpgrade(id: UpgradeId): boolean {
    if (this.upgrades.includes(id)) return false
    this.upgrades.push(id)
    const p = this.player
    if (id === 'titanium') {
      p.maxHp += 35
      p.hp += 35
    } else if (id === 'siren') {
      p.maxDecoys++
      p.decoys++
      p.decoyCooldown *= 0.75
    }
    return true
  }

  /** Count the successful move once, before any secondary hit, blast or Foley events. */
  tactic() {
    this.tactics++
    this.combo = this.comboTime > 0 ? this.combo + 1 : 1
    this.comboTime = 4.5
    this.peakCombo = Math.max(this.peakCombo, this.combo)
  }

  emit(
    type: EventType,
    at: Point,
    angle: number,
    target?: GameEvent['target'],
    amount?: number,
    combo?: number,
  ) {
    this.events.push({ type, x: at.x, y: at.y, angle, target, amount, combo })
  }

  consumeEvents(): GameEvent[] {
    const out = this.events
    this.events = []
    return out
  }

  cancelInput() {
    this.player.charge = this.player.thrust = 0
    this.player.charging = false
    this.harpoon.cancel(this)
  }

  /** Applied once for each pickup or kill, even if two charges refill together. */
  recharge(seconds: number) {
    const p = this.player
    while (p.decoys < p.maxDecoys) {
      if (seconds < p.decoyCooldown - 1e-9) {
        p.decoyCooldown -= seconds
        return
      }
      seconds = Math.max(0, seconds - p.decoyCooldown)
      p.decoys++
      p.decoyCooldown = p.decoys === p.maxDecoys ? 0 : this.decoyInterval
    }
  }

  blast(type: 'nova' | 'siren' | 'titanium', at: Point, radius: number, duration: number) {
    this.emit(type, at, this.player.angle, undefined, radius)
    for (const enemy of this.enemies) {
      if (
        !enemy.alive ||
        enemy.flight ||
        enemy.state === 'tethered' ||
        distance(at, enemy) > radius ||
        !clearSegment(this.rocks, at, enemy)
      )
        continue
      stunEnemy(enemy, duration)
      const angle = bearing(at, enemy)
      enemy.vx = Math.cos(angle) * 435
      enemy.vy = Math.sin(angle) * 435
    }
  }

  damage(amount: number, angle: number) {
    const p = this.player
    if (p.invulnerable || p.dashTime || this.status !== 'playing' || this.boss?.ending) return
    p.hp = Math.max(0, p.hp - amount)
    p.invulnerable = 0.75
    p.vx += Math.cos(angle) * 154
    p.vy += Math.sin(angle) * 154
    this.emit('hit', p, angle, undefined, amount)
    if (!p.hp) {
      this.status = 'gameover'
      this.emit('defeat', p, angle)
    } else if (this.upgrades.includes('titanium')) {
      this.blast('titanium', p, 158, 0.85)
    }
  }

  private timers(dt: number) {
    const p = this.player
    this.time += dt
    this.comboTime = tick(this.comboTime, dt)
    if (!this.comboTime) this.combo = 0
    p.invulnerable = tick(p.invulnerable, dt)
    p.boost = tick(p.boost, dt)
    p.pingCooldown = tick(p.pingCooldown, dt)
    p.hookCooldown = tick(p.hookCooldown, dt)
    p.dashCooldown = tick(p.dashCooldown, dt)
    const dashing = p.dashTime > 0
    p.dashTime = tick(p.dashTime, dt)
    if (dashing && !p.dashTime) {
      // Ease the burst back into normal drift instead of stopping abruptly.
      p.vx *= 0.47
      p.vy *= 0.47
    }
    this.recharge(dt)
    const reserved = p.pressure
    p.pressure = tick(p.pressure, (dt * 100) / 135)
    if (reserved > 20 && p.pressure <= 20) this.emit('alarm', p, p.angle)
    if (p.pressure === 0) {
      this.pressureTick = tick(this.pressureTick, dt)
      if (!this.pressureTick) {
        this.damage(3, p.angle)
        this.pressureTick = 1.5
      }
    }
  }

  private thrust(input: GameInput, dt: number) {
    const p = this.player
    if (input.aimX !== p.x || input.aimY !== p.y) p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x)
    const length = Math.hypot(input.moveX, input.moveY)
    const dx = input.moveX / Math.max(1, length),
      dy = input.moveY / Math.max(1, length)
    p.thrust = Math.min(1, length)
    if (p.thrust) this.tutorial.move = true
    if (!p.dashTime) {
      // Exact exponential decay gives identical acceleration on both axes.
      // Less drag under tension keeps the lateral part of an anchor swing.
      const anchored = this.tether?.target.kind === 'anchor'
      const speed = p.boost ? 352 : 276
      const rate = anchored ? 1.62 : p.thrust ? 5.6 : 3.45
      const alpha = 1 - Math.exp(-rate * dt)
      p.vx += (dx * speed - p.vx) * alpha
      p.vy += (dy * speed - p.vy) * alpha
    }
    const launch = this.harpoon.input(this, input, dt)
    if (input.dash && !launch && !p.dashCooldown) {
      const direction = p.thrust ? Math.atan2(dy, dx) : p.angle
      p.dashTime = 0.22
      p.invulnerable = Math.max(p.invulnerable, p.dashTime)
      p.dashCooldown = 1.6
      p.vx = Math.cos(direction) * 742
      p.vy = Math.sin(direction) * 742
      this.tutorial.dash = true
      this.emit('dash', p, direction)
      if (this.upgrades.includes('nova')) this.blast('nova', p, 185, 1.45)
    }
    const quiet = this.upgrades.includes('whisper')
    const drift = Math.min(1, Math.hypot(p.vx, p.vy) / 276)
    p.noise = p.dashTime ? 1 : (0.78 * p.thrust + 0.058 * drift) * (quiet ? 0.45 : 1)
    this.silent = p.thrust || p.dashTime ? 0 : this.silent + dt
    if (quiet && this.silent >= 1 - 1e-9) p.ghostReady = true
    if (!this.boss?.ending) this.sonar.input(this, input, dt)
    if (!p.ghostReady && this.silent >= 1 - 1e-9) this.silent = 0
    moveBody(p, dt, this.rocks)
    if (this.inKelp) p.noise *= 0.23
    this.harpoon.reel(this, dt)
  }

  private objectives() {
    const p = this.player
    if (this.wave && this.enemies.every((e) => !e.alive)) {
      this.score += 250 * this.wave
      this.status = 'upgrade'
      this.cancelInput()
      return
    }
    for (const core of this.cores) {
      if (core.collected || distance(p, core) > 41 || !clearSegment(this.rocks, p, core)) continue
      core.collected = true
      if (this.tether?.target === core) this.tether = null
      this.collected++
      this.score += 500
      p.pressure = 100
      this.pressureTick = 0
      p.hp = Math.min(p.maxHp, p.hp + 12)
      p.invulnerable = Math.max(p.invulnerable, 0.65)
      p.boost = 1.25
      this.recharge(4)
      this.emit('core', core, p.angle, 'core')
      if (this.collected === this.cores.length) {
        this.gate.open = true
        this.emit('gate', this.gate, bearing(p, this.gate))
      }
    }
    if (this.gate.open && distance(p, this.gate) <= this.gate.radius) {
      p.pressure = 100
      this.status = 'upgrade'
      this.cancelInput()
    }
  }

  step(input: GameInput, dt = 1 / 60) {
    if (this.status !== 'playing' || dt <= 0) return
    if (this.boss?.state === 'dissolving') {
      this.time += dt
      this.boss.update(this, dt)
      return
    }
    this.timers(dt)
    if (!this.player.hp) return
    this.thrust(input, dt)
    this.boss?.update(this, dt)
    if (this.boss?.ending || !this.player.hp) return
    this.sonar.update(this, dt)
    if (this.boss?.ending || !this.player.hp) return
    updateWildlife(this, dt)
    this.combat.update(this, dt)
    if (!this.boss?.ending) this.habitat.update(this, dt)
    if (this.player.hp) this.objectives()
  }
}
