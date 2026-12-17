import { angleDelta, bearing, clamp, distance, moveBody, tick, towSpine } from './geometry'
import { spawn } from './shelf'
import type { Boss, BossNode, BossPhase, Orb, Point, Wave } from './types'
import type { World } from './world'

const PLATES = [1, 4, 7]
const centre = { x: 960, y: 840 }

function socket(kind: BossNode['kind'], index: number): BossNode {
  return { id: kind + index, kind, x: 0, y: 0, glow: 0, active: false, broken: false }
}

/** All interactive parts ride on the actual articulated spine. The renderer,
 * sonar sweep, cable and mine tests read the same moving coordinates. */
export class Leviathan implements Boss {
  readonly kind = 'boss'
  readonly id = 'leviathan'
  readonly radius = 52
  readonly maxHp = 1000
  readonly segments: Point[] = []
  readonly nodes = PLATES.map((_, i) => socket('node', i + 1))
  readonly heart = socket('heart', 1)
  orbs: Orb[] = []
  hp = this.maxHp
  phase: BossPhase = 1
  state: Boss['state'] = 'patrol'
  timer = 3.6
  duration = this.timer
  x = 1040
  y = 811
  vx = 0
  vy = 0
  angle = Math.PI * 0.88
  glow = 0
  stormRadius = 740
  private glowTime = 4.5
  private followup = false
  private pendingChant = false
  private orbTimer = 0
  private pieces = 0

  constructor(world: World, start: BossPhase | 'finisher' = 1) {
    let prev: Point = this
    for (let i = 0; i < 10; i++) {
      const length = i ? 36 : 49
      const a = this.angle + Math.PI + Math.sin(i * 0.45) * 0.24
      prev = { x: prev.x + Math.cos(a) * length, y: prev.y + Math.sin(a) * length }
      this.segments.push(prev)
    }
    this.syncSockets()
    if (start === 'finisher') {
      this.phase = 3
      this.finishWindow(world)
    } else {
      this.enterPhase(world, start)
    }
  }

  get ending() {
    return this.state === 'finisher' || this.state === 'dissolving'
  }

  private transition(state: Boss['state'], seconds: number) {
    this.state = state
    this.timer = this.duration = seconds
    this.vx = this.vy = 0
  }

  private syncSockets() {
    this.nodes.forEach((node, i) => {
      const pose = this.segments[PLATES[i]]
      node.x = pose.x
      node.y = pose.y
      node.glow = this.glow
      node.active = !this.ending && !node.broken && this.glow > 0
    })
    this.heart.x = this.segments[0].x
    this.heart.y = this.segments[0].y
    this.heart.active = this.state === 'finisher' || (this.phase > 1 && this.state === 'stunned')
    this.heart.glow = this.heart.active ? 1 : 0
  }

  private enterPhase(world: World, phase: BossPhase) {
    this.phase = phase
    this.hp = [0, 1000, 650, 300][phase]
    this.followup = false
    this.pendingChant = false
    world.emit('whale', this, this.angle, 'boss', phase)
    if (phase === 2) {
      // New hunters enter from both sides of the outer ring, away from
      // the mine racks and the player. They remain lureable by a Q buoy.
      for (const [x, y] of [
        [465, 815],
        [1455, 865],
      ]) {
        const dart = spawn('dart', x, y, world.enemies.length)
        dart.targetId = 'player'
        dart.alert = 12
        world.enemies.push(dart)
      }
      this.sing(world)
    } else if (phase === 3) {
      this.transition('patrol', 1.15)
      this.stormRadius = 705
      this.castOrbs(world)
    }
    this.syncSockets()
  }

  private sing(world: World) {
    this.transition('chant', 2.8)
    this.pendingChant = false
    world.emit('chant', this, this.angle, 'boss', this.duration)
  }

  reveal(world: World, wave: Wave) {
    if (this.ending) return
    this.glow = 1
    this.glowTime = wave.afterglow
    if (this.state === 'chant' && wave.kind === 'over') {
      this.transition('stunned', 3)
      world.tactic()
      world.emit('interrupt', this, this.angle, 'boss', 3)
      world.score += 250
    }
    this.syncSockets()
  }

  intersects(point: Point, radius: number) {
    if (this.ending) return false
    return (
      distance(point, this) <= radius + this.radius ||
      this.segments.some((joint, i) => distance(joint, point) <= radius + 33 - i * 2.1)
    )
  }

  damage(world: World, amount: number, point: Point) {
    if (this.ending || world.status !== 'playing') return
    // Even a dense chain of explosives cannot skip a stage or the final pull.
    const floor = this.phase === 1 ? 650 : this.phase === 2 ? 300 : 1
    const taken = Math.min(this.hp - floor, amount)
    this.hp -= taken
    world.score += taken * 2
    world.emit('bossHit', point, bearing(world.player, point), 'boss', taken)
    if (this.hp <= floor) {
      if (this.phase === 3) this.finishWindow(world)
      else this.enterPhase(world, this.phase === 1 ? 2 : 3)
    }
  }

  pull(world: World, node: BossNode) {
    if (!node.active || node.broken) return
    if (node === this.heart) {
      if (this.state === 'finisher') {
        this.hp = 0
        this.transition('dissolving', 2.3)
        this.heart.broken = true
        this.syncSockets()
        world.emit('heartRip', node, bearing(node, world.player), 'heart')
        world.score += 2500
      } else {
        this.damage(world, 140, node)
      }
    } else {
      node.broken = true
      node.active = false
      world.tactic()
      world.emit('nodeBreak', node, bearing(node, world.player), 'node')
      this.damage(world, 135, node)
    }
  }

  private finishWindow(world: World) {
    this.hp = 1
    this.transition('finisher', 0)
    this.orbs = []
    this.glow = 1
    this.stormRadius = 740
    world.shockwaves = []
    world.waves = []
    world.decoys = []
    world.enemies.length = 0
    for (const vent of world.vents) vent.state = 'idle'
    world.cancelInput()
    this.syncSockets()
    world.emit('finisher', this.heart, this.angle, 'heart')
  }

  private castOrbs(world: World) {
    this.orbTimer = 4.4
    const theta = bearing(this, world.player)
    for (let i = -1; i <= 1; i++) {
      const angle = theta + i * 0.84
      this.orbs.push({
        x: this.x,
        y: this.y,
        radius: 13,
        life: 3.7,
        vx: Math.cos(angle) * 130,
        vy: Math.sin(angle) * 130,
      })
    }
  }

  private storm(world: World, dt: number) {
    this.stormRadius = Math.max(378, this.stormRadius - 19 * dt)
    const p = world.player
    if (distance(p, centre) > this.stormRadius) world.damage(7, bearing(p, centre))
    this.orbTimer = tick(this.orbTimer, dt)
    if (!this.orbTimer) this.castOrbs(world)
    this.orbs = this.orbs.filter((orb) => {
      orb.life = tick(orb.life, dt)
      const theta = bearing(orb, p)
      orb.vx += Math.cos(theta) * 38 * dt
      orb.vy += Math.sin(theta) * 38 * dt
      if (!orb.life || moveBody(orb, dt, world.rocks)) return false
      if (distance(orb, p) > orb.radius + p.radius + 6) return true
      world.damage(11, theta)
      world.emit('explosion', orb, theta, 'boss', 52)
      return false
    })
  }

  private windUp(world: World, followup = false) {
    this.followup = followup
    this.transition('telegraph', this.phase === 3 ? (followup ? 0.64 : 0.74) : 0.96)
    world.emit('roar', this, bearing(this, world.player), 'boss', this.duration)
  }

  private pulse(world: World, full: boolean) {
    world.shockwaves.push({
      x: this.x,
      y: this.y,
      kind: 'boss',
      angle: bearing(this, world.player),
      halfAngle: full ? Math.PI : Math.PI * 0.28,
      radius: 0,
      maxRadius: full ? 1560 : 610,
      hit: false,
    })
    world.emit('shock', this, this.angle, 'boss')
  }

  private hunt(world: World, dt: number) {
    const p = world.player
    switch (this.state) {
      case 'patrol': {
        const orbit = world.time * (this.phase === 3 ? 0.85 : 0.47) + 1.9
        const waypoint = { x: centre.x + Math.cos(orbit) * 322, y: centre.y + Math.sin(orbit) * 286 }
        const theta = bearing(this, waypoint)
        this.angle += clamp(angleDelta(this.angle, theta), -dt * 1.75, dt * 1.75)
        const speed = this.phase === 3 ? 226 : this.phase === 2 ? 150 : 107
        this.vx = Math.cos(this.angle) * speed
        this.vy = Math.sin(this.angle) * speed
        moveBody(this, dt, world.rocks)
        if (!this.timer) {
          if (this.pendingChant) this.sing(world)
          else this.windUp(world)
        }
        break
      }
      case 'telegraph': {
        // Lock the last 280 ms, including the turn-around attack.
        if (this.timer > 0.28) {
          this.angle += clamp(angleDelta(this.angle, bearing(this, p)), -dt * 10, dt * 10)
        }
        if (!this.timer) {
          this.transition('charge', this.phase === 3 ? 0.66 : 0.95)
          const speed = this.phase === 3 ? 1000 : 800
          this.vx = Math.cos(this.angle) * speed
          this.vy = Math.sin(this.angle) * speed
        }
        break
      }
      case 'charge': {
        const wall = moveBody(this, dt, world.rocks)
        if (distance(this, p) < this.radius + p.radius) world.damage(24, this.angle)
        if (wall || !this.timer) {
          if (this.phase === 3) {
            if (this.followup) this.transition('stunned', 2.45)
            else this.windUp(world, true)
          } else {
            if (this.phase === 2) {
              this.pendingChant = true
              this.pulse(world, false)
            }
            this.transition('patrol', this.phase === 1 ? 3.6 : 1.7)
          }
        }
        break
      }
      case 'chant':
        this.angle += clamp(angleDelta(this.angle, bearing(this, p)), -dt * 1.25, dt * 1.25)
        if (!this.timer) {
          this.pulse(world, true)
          this.transition('patrol', 1.8)
        }
        break
      case 'stunned':
        if (!this.timer) this.transition('patrol', 1.9)
        break
    }
  }

  update(world: World, dt: number) {
    this.timer = tick(this.timer, dt)
    if (this.state === 'dissolving') {
      while (this.pieces < 11 && this.duration - this.timer >= 0.25 + this.pieces * 0.16) {
        const part = this.segments[9 - this.pieces] ?? this
        world.emit('dissolve', part, this.angle, 'boss', this.pieces++)
      }
      if (!this.timer) {
        world.status = 'victory'
        world.emit('victory', world.player, this.angle)
      }
      return
    }
    if (!this.ending) {
      this.glow = tick(this.glow, dt / this.glowTime)
      if (this.phase === 3) this.storm(world, dt)
      this.hunt(world, dt)
    } else if (distance(this, world.player) > 305) {
      // A distant mine can trigger the finisher. Drift the exposed chest
      // back into reach instead of stranding it beyond the storm.
      const a = bearing(this, world.player)
      this.vx = Math.cos(a) * 225
      this.vy = Math.sin(a) * 225
      moveBody(this, dt, world.rocks)
    } else {
      this.vx = this.vy = 0
    }
    towSpine(this, 36, 49, world.time * 3.5, dt, world.rocks)
    this.syncSockets()
  }
}
