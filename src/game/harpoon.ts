import { angleDelta, bearing, clamp, clearSegment, distance, moveBody } from './geometry'
import type { GameInput, Target } from './types'
import { breakArmor } from './wildlife'
import type { World } from './world'

/** Exact cursor locks win against nearer objects along the same ray. */
export function findTarget(world: World, aimX: number, aimY: number): Target | null {
  const p = world.player
  const theta = Math.atan2(aimY - p.y, aimX - p.x)
  const ux = Math.cos(theta),
    uy = Math.sin(theta)
  let best = Infinity,
    choice: Target | null = null
  const boss = world.boss
  const targets: Target[] = boss ? [boss.heart, ...boss.nodes] : []
  if (!boss?.ending)
    targets.push(...world.cores, ...world.enemies, ...world.mines, ...world.medusae, ...world.anchors)
  for (const target of targets) {
    if (
      ('alive' in target && !target.alive) ||
      ('flight' in target && target.flight) ||
      ('active' in target && !target.active) ||
      (target.kind === 'enemy' && target.species === 'angler' && !target.stun) ||
      (target.kind === 'core' && target.collected)
    )
      continue
    const dx = target.x - p.x,
      dy = target.y - p.y
    const d = Math.hypot(dx, dy)
    if (d > world.hookRange) continue
    if (d > 20 && dx * ux + dy * uy <= 0) continue
    const lateral = Math.abs(dx * uy - dy * ux)
    const cursor = Math.hypot(target.x - aimX, target.y - aimY)
    const lock = target.kind === 'heart' ? 74 : target.kind === 'node' ? 56 : 46
    if (cursor > lock && lateral > 22 + d * 0.053) continue
    const cost = cursor < lock ? cursor - lock : lateral + d * 0.026
    if (cost >= best || !clearSegment(world.rocks, p, target, target.kind === 'core' ? 10 : 2)) continue
    choice = target
    best = cost
  }
  return choice
}

// The cursor originates at the pilot, but a released dart starts at the far
// end of the cable. Correct that parallax only on an explicit collision target.
function releaseAngle(world: World, cargo: Target, input: GameInput, raw: number, speed: number): number {
  const boss = world.boss
  const cursor = { x: input.aimX, y: input.aimY }
  if (boss && !boss.ending && boss.intersects(cursor, 36)) {
    const t = Math.min(0.3, distance(cargo, cursor) / speed)
    return bearing(cargo, { x: cursor.x + boss.vx * t, y: cursor.y + boss.vy * t })
  }
  let best = 32,
    angle = raw
  for (const other of [...world.mines, ...world.enemies]) {
    if (other === cargo || !other.alive || other.flight) continue
    const error = Math.hypot(input.aimX - other.x, input.aimY - other.y)
    if (error > best || !clearSegment(world.rocks, cargo, other, 10)) continue
    const time = Math.min(0.32, distance(cargo, other) / speed)
    const aim = bearing(cargo, { x: other.x + other.vx * time, y: other.y + other.vy * time })
    if (Math.abs(angleDelta(raw, aim)) > 0.63) continue
    best = error
    angle = aim
  }
  return angle
}

export class Harpoon {
  private held = false
  private lastAngle = 0
  private spin = 0

  cancel(world: World) {
    this.held = false
    const target = world.tether?.target
    if (target && 'flight' in target && target.alive) {
      target.vx = target.vy = 0
      if (target.kind === 'enemy') {
        if (world.tether?.peeling) {
          target.state = 'alerted'
          target.targetId = 'player'
          target.alert = 3.5
        } else {
          target.state = 'stunned'
          target.stun = 0.5
        }
      }
    }
    world.tether = null
  }

  private fire(world: World, input: GameInput) {
    const p = world.player
    const target = findTarget(world, input.aimX, input.aimY)
    world.emit('fire', p, p.angle, target?.kind)
    p.hookCooldown = 0.2
    if (!target) return
    this.lastAngle = p.angle
    this.spin = 0
    const d = distance(p, target)
    world.tether = {
      target,
      tension: 0.22,
      age: 0,
      length: target.kind === 'anchor' ? Math.min(158, d * 0.59) : clamp(d * 0.63, 84, 136),
    }
    if (target.kind === 'enemy') {
      world.tether.peeling = target.armor && !target.stun
      target.state = 'tethered'
      target.stun = target.timer = 0
    } else if (target.kind === 'mine') {
      world.tether.socket = world.arcs.find((arc) => arc.b === target)?.a
    }
    world.tutorial.hook = true
    world.emit('latch', target, bearing(p, target), target.kind)
    if (target.kind === 'medusa') {
      target.alive = false
      p.hp = Math.min(p.maxHp, p.hp + 15)
      world.emit('heal', target, bearing(target, p), 'medusa', 15)
      world.tether = null
    }
  }

  private release(world: World, input: GameInput) {
    const { player: p, tether } = world
    if (!tether || tether.target.kind === 'core') return
    const { target, tension } = tether
    if (target.kind === 'heart' && world.boss?.state === 'finisher') return
    if (tether.peeling || !('flight' in target || target.kind === 'anchor')) {
      if (tether.peeling) world.emit('block', target, bearing(target, p), 'enemy')
      this.cancel(world)
      p.hookCooldown = 0.2
      return
    }
    const winch = world.upgrades.includes('winch')
    const radial = bearing(p, target)
    if (target.kind === 'anchor') {
      // Preserve the swing's momentum. For a quick tap, launch toward the pylon.
      const speed = Math.hypot(p.vx, p.vy)
      const angle = speed > 105 ? Math.atan2(p.vy, p.vx) : radial
      const kick = clamp(speed + 265 + 115 * tension, 575, 815)
      p.vx = Math.cos(angle) * kick
      p.vy = Math.sin(angle) * kick
      p.boost = Math.max(p.boost, 0.32)
      if (winch) p.invulnerable = Math.max(p.invulnerable, 0.65)
      world.emit('whip', p, angle, 'anchor')
    } else {
      // A flick transfers angular velocity into a tangential throw. A steady
      // aim (including a tap) produces a predictable forward shot instead.
      const tangent = radial + (Math.sign(this.spin) * Math.PI) / 2
      const swing = clamp(Math.abs(this.spin) / 6)
      const assist = clamp(angleDelta(p.angle, tangent), -0.5, 0.5) * swing
      const direction = p.angle + assist
      const x = Math.cos(direction) * 910 + p.vx * 0.85
      const y = Math.sin(direction) * 910 + p.vy * 0.85
      const speed = (930 + 245 * tension + 165 * swing) * (winch ? 1.35 : 1)
      const angle = releaseAngle(world, target, input, Math.atan2(y, x), speed)
      target.vx = Math.cos(angle) * speed
      target.vy = Math.sin(angle) * speed
      target.flight = 1.08
      if (target.kind === 'enemy') {
        target.angle = angle
        target.state = 'thrown'
      }
      world.emit('whip', target, angle, target.kind)
      if (tether.socket?.alive) world.combat.overload(world, tether.socket, target)
    }
    world.tether = null
    p.hookCooldown = 0.2
  }

  /** Returns true when Space was used for an anchor launch. */
  input(world: World, input: GameInput, dt: number): boolean {
    const p = world.player
    const pressed = input.hookPressed || (!this.held && input.hookHeld)
    this.held = input.hookHeld
    if (pressed && !world.tether && !p.hookCooldown) this.fire(world, input)
    const cable = world.tether
    if (!cable) return false
    cable.age += dt
    this.spin = this.spin * 0.6 + clamp(angleDelta(this.lastAngle, p.angle) / dt, -18, 18) * 0.4
    this.lastAngle = p.angle
    const launch = input.dash && cable.target.kind === 'anchor'
    if (launch || !input.hookHeld || input.hookReleased) {
      this.release(world, input)
      return launch
    }
    if (cable.target.kind === 'anchor') {
      const { target } = cable
      const r = Math.max(1, distance(target, p))
      const nx = (target.x - p.x) / r,
        ny = (target.y - p.y) / r
      const radialSpeed = p.vx * nx + p.vy * ny
      const stretch = Math.max(0, r - cable.length)
      const pull = clamp(stretch * 19 - 2.4 * radialSpeed, 0, 2380)
      const strafe = (input.moveY * nx - input.moveX * ny) * 920
      p.vx += (pull * nx - strafe * ny) * dt
      p.vy += (pull * ny + strafe * nx) * dt
      cable.tension = clamp(0.2 + stretch / 158 + Math.hypot(p.vx, p.vy) / 1100)
    }
    return false
  }

  reel(world: World, dt: number) {
    const { player: p, tether } = world
    if (!tether) return
    const { target } = tether
    const d = distance(p, target)
    if (d > world.hookRange * 1.5 || !clearSegment(world.rocks, p, target, target.kind === 'core' ? 8 : 1)) {
      this.cancel(world)
      return
    }
    if (target.kind === 'core') {
      // Once latched a core stays on the winch even after a one-frame click.
      const f = Math.min(1, (930 * dt) / (d || 1))
      target.x += (p.x - target.x) * f
      target.y += (p.y - target.y) * f
      tether.tension = 0.76
    } else if (target.kind === 'node' || target.kind === 'heart') {
      if (!target.active) {
        this.cancel(world)
        return
      }
      const duration = world.boss?.state === 'finisher' ? 0.24 : 0.32
      tether.tension = clamp(tether.age / duration)
      if (tether.age + 1e-9 >= duration) {
        world.tether = null
        p.hookCooldown = 0.2
        world.boss?.pull(world, target)
      }
    } else if (target.kind === 'enemy' && tether.peeling) {
      target.vx = target.vy = 0
      tether.tension = clamp(tether.age / 0.35)
      if (tether.age + 1e-9 >= 0.35 || !target.armor) {
        breakArmor(world, target)
        tether.peeling = false
      }
    } else if ('flight' in target) {
      const dx = p.x + Math.cos(p.angle) * tether.length - target.x
      const dy = p.y + Math.sin(p.angle) * tether.length - target.y
      target.vx += (dx * 104 + (p.vx - target.vx) * 15) * dt
      target.vy += (dy * 104 + (p.vy - target.vy) * 15) * dt
      const limit = Math.max(1, Math.hypot(target.vx, target.vy) / 988)
      target.vx /= limit
      target.vy /= limit
      moveBody(target, dt, world.rocks)
      if (target.kind === 'enemy') target.angle = bearing(target, p)
      tether.tension = clamp(
        0.24 + Math.hypot(dx, dy) / 260 + Math.abs(this.spin) / 13 + Math.min(0.55, tether.age * 0.95),
      )
      if (!clearSegment(world.rocks, p, target)) this.cancel(world)
    }
  }
}
