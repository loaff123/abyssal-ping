import { bearing, clearSegment, distance, moveBody, tick } from './geometry'
import { breakArmor, stunEnemy } from './wildlife'
import type { Enemy, Mine, Point } from './types'
import type { World } from './world'

type Missile = Enemy | Mine

function remove(world: World, body: Missile, kinetic: boolean) {
  if (!body.alive) return
  body.flight = 0
  body.alive = false
  body.vx = body.vy = 0
  if (world.tether?.target === body) world.tether = null
  if (body.kind === 'enemy') {
    body.hp = body.stun = body.alert = 0
    body.state = 'dead'
    body.targetId = null
    world.score += 110
    world.recharge(2)
    if (world.player.hp && kinetic && world.upgrades.includes('siphon')) {
      const p = world.player
      p.hp = Math.min(p.maxHp, p.hp + 12)
      p.dashCooldown *= 0.5
      world.emit('siphon', body, bearing(body, p), 'enemy', 12)
    }
  }
}

function inBlast(world: World, center: Point, point: Point, radius: number) {
  return distance(center, point) <= radius && clearSegment(world.rocks, center, point)
}

export class Combat {
  private aftershocks: (Point & { delay: number; angle: number })[] = []

  reset() {
    this.aftershocks = []
  }

  /** Blast provenance follows every secondary mine. Only a thrown object
   * awards kinetic lifesteal; self-triggered mines and vents never do. */
  explode(world: World, mine: Mine, kinetic = false) {
    // A thrown mine already earned its SLAM. A separate blast chain can earn
    // one tactic for hitting the Leviathan, even if several mines hit it.
    const bossHit = this.blast(world, mine, kinetic)
    if (bossHit && !kinetic) world.tactic()
  }

  private blast(world: World, mine: Mine, kinetic: boolean): boolean {
    if (!mine.alive) return false
    remove(world, mine, kinetic)
    const radius = mine.battery ? 173 : 136
    world.emit(mine.battery ? 'overload' : 'explosion', mine, bearing(mine, world.player), 'mine', radius)
    if (inBlast(world, mine, world.player, radius)) world.damage(23, bearing(mine, world.player))
    let bossHit = false
    if (world.boss?.intersects(mine, radius) && world.status === 'playing') {
      world.boss.damage(world, kinetic ? 172 : 102, mine)
      bossHit = true
    }
    for (const enemy of world.enemies) {
      if (enemy.alive && inBlast(world, mine, enemy, radius)) remove(world, enemy, kinetic)
    }
    for (const other of world.mines) {
      if (other.alive && inBlast(world, mine, other, radius))
        bossHit = this.blast(world, other, kinetic) || bossHit
    }
    return bossHit
  }

  overload(world: World, center: Enemy, exclude?: Missile) {
    const radius = 164
    // Pulling a live terminal leaves it in flight. Eel-on-eel collisions already scored a SLAM.
    if (exclude) world.tactic()
    world.emit('overload', center, bearing(center, world.player), 'enemy', radius)
    for (const enemy of world.enemies) {
      if (enemy !== exclude && enemy.alive && inBlast(world, center, enemy, radius))
        remove(world, enemy, true)
    }
    for (const mine of world.mines) {
      if (mine !== exclude && mine.alive && inBlast(world, center, mine, radius))
        this.explode(world, mine, true)
    }
  }

  scald(world: World, body: Missile) {
    if (body.flight) this.slam(world, body, Math.atan2(body.vy, body.vx))
    else if (body.kind === 'enemy' && body.alive && (body.targetId || body.state === 'tethered'))
      world.tactic()
    if (body.kind === 'mine') this.explode(world, body)
    else if (body.alive) remove(world, body, false)
  }

  private impact(world: World, body: Missile, thrown: boolean) {
    if (!body.alive) return
    if (body.kind === 'mine') {
      this.explode(world, body, true)
      return
    }
    if (body.armor && !thrown && !body.stun) {
      world.emit('block', body, body.angle, 'enemy')
      return
    }
    if (body.armor) breakArmor(world, body, true)
    body.hp -= 92 * (body.harmonic ? 1.35 : 1)
    if (body.hp <= 0) remove(world, body, true)
    else {
      body.flight = 0
      body.vx = body.vy = 0
      body.weak = 2
      stunEnemy(body, 2)
    }
  }

  private slam(world: World, body: Missile, angle: number, other?: Missile, bossHit = false) {
    world.tactic()
    const reward = 240 * world.combo
    world.score += reward
    world.emit('slam', body, angle, bossHit ? 'boss' : (other?.kind ?? 'rock'), reward, world.combo)
    if (world.upgrades.includes('thermal')) {
      this.aftershocks.push({ x: body.x, y: body.y, angle, delay: 0.16 })
    }
    if (
      body.kind === 'enemy' &&
      body.species === 'eel' &&
      other?.kind === 'enemy' &&
      other.species === 'eel'
    ) {
      this.overload(world, other)
      return
    }
    if (bossHit && body.kind === 'enemy') world.boss?.damage(world, 110, body)
    this.impact(world, body, true)
    if (other) this.impact(world, other, false)
  }

  private fly(world: World, shot: Missile, bodies: Missile[], dt: number) {
    const speed = Math.hypot(shot.vx, shot.vy)
    const angle = Math.atan2(shot.vy, shot.vx)
    // Test mobile targets at substeps too. A fully wound upgraded shot travels
    // farther than a whole dart diameter in one 60 Hz frame.
    const steps = Math.ceil((speed * dt) / 10) || 1
    for (let n = 0; n < steps; n++) {
      if (moveBody(shot, dt / steps, world.rocks)) {
        this.slam(world, shot, angle)
        return
      }
      if (world.boss?.intersects(shot, shot.radius)) {
        this.slam(world, shot, angle, undefined, true)
        return
      }
      const hit = bodies.find((b) => b !== shot && b.alive && distance(b, shot) <= b.radius + shot.radius)
      if (hit) {
        this.slam(world, shot, angle, hit)
        return
      }
    }
    const drag = Math.exp(-dt * 0.46)
    shot.vx *= drag
    shot.vy *= drag
    shot.flight = tick(shot.flight, dt)
    if (!shot.flight) {
      shot.vx = shot.vy = 0
      if (shot.kind === 'enemy') {
        shot.state = 'stunned'
        shot.stun = 1.2
      }
    }
  }

  update(world: World, dt: number) {
    this.aftershocks = this.aftershocks.filter((shock) => {
      shock.delay = tick(shock.delay, dt)
      if (shock.delay > 0) return true
      const radius = 186
      world.emit('thermal', shock, shock.angle, undefined, radius)
      if (world.boss?.intersects(shock, radius)) world.boss.damage(world, 45, shock)
      for (const enemy of world.enemies) {
        if (enemy.alive && inBlast(world, shock, enemy, radius)) remove(world, enemy, true)
      }
      for (const mine of world.mines) {
        if (mine.alive && inBlast(world, shock, mine, radius)) this.explode(world, mine, true)
      }
      return false
    })
    const bodies = [...world.enemies, ...world.mines]
    for (const shot of bodies) {
      if (shot.alive && shot.flight) this.fly(world, shot, bodies, dt)
    }
    for (const mine of world.mines) {
      if (!mine.alive || mine.flight || world.tether?.target === mine) continue
      if (
        distance(world.player, mine) <= 42 ||
        world.enemies.some((e) => e.alive && !e.flight && e.state !== 'tethered' && distance(e, mine) <= 34)
      )
        this.explode(world, mine)
    }
  }
}
