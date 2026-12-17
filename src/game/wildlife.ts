import { angleDelta, bearing, clamp, clearSegment, distance, moveBody, tick, towSpine } from './geometry'
import type { Enemy, Point } from './types'
import type { World } from './world'

const behavior = {
  dart: { hear: 184, pursue: 166, reach: 209, windUp: 0.58, speed: 565, duration: 0.46, damage: 14 },
  crab: { hear: 158, pursue: 93, reach: 216, windUp: 0.8, speed: 0, duration: 0.53, damage: 0 },
  angler: { hear: 370, pursue: 257, reach: 474, windUp: 0.64, speed: 884, duration: 0.6, damage: 23 },
  eel: { hear: 207, pursue: 165, reach: 245, windUp: 0.62, speed: 600, duration: 0.5, damage: 15 },
}

export function breakArmor(world: World, enemy: Enemy, fromSlam = false) {
  if (!enemy.armor) return
  enemy.armor = false
  enemy.weak = 4.5
  if (!fromSlam) world.tactic()
  world.emit('armorBreak', enemy, bearing(world.player, enemy), 'enemy')
  world.score += 75
}

export function stunEnemy(enemy: Enemy, duration: number) {
  if (!enemy.alive || enemy.state === 'tethered' || enemy.flight) return
  enemy.stun = Math.max(enemy.stun, duration)
  enemy.state = 'stunned'
  enemy.timer = 0
  enemy.vx *= 0.38
  enemy.vy *= 0.38
}

/** A buoy has priority until it expires. A new wave can pull a charging
 * predator off the player, but repeated pulses never reset its wind-up. */
export function alertEnemy(world: World, enemy: Enemy, source: string) {
  if (!enemy.alive || enemy.flight || enemy.state === 'tethered') return
  if (source === 'player' && world.decoys.some((d) => d.id === enemy.targetId)) return
  const changed = source !== enemy.targetId
  if (changed) world.emit(enemy.species === 'angler' ? 'growl' : 'alert', enemy, enemy.angle, 'enemy')
  enemy.alert = source === 'player' ? (enemy.species === 'angler' ? 8.6 : 5.2) : 5.5
  enemy.targetId = source
  if (enemy.state === 'patrol' || (changed && !enemy.stun)) {
    enemy.state = 'alerted'
    enemy.timer = 0
  }
}

function swim(enemy: Enemy, target: Point, topSpeed: number, dt: number) {
  const theta = bearing(enemy, target)
  const speed = Math.min(topSpeed, distance(enemy, target) * 2.6)
  const f = 1 - Math.exp(-dt * 6)
  enemy.vx += (Math.cos(theta) * speed - enemy.vx) * f
  enemy.vy += (Math.sin(theta) * speed - enemy.vy) * f
  if (speed > 1) enemy.angle += clamp(angleDelta(enemy.angle, theta), -dt * 5, dt * 5)
}

function strike(world: World, enemy: Enemy, target: Point, dt: number) {
  if (enemy.species === 'crab') {
    if (!enemy.timer) stunEnemy(enemy, 0.38)
    return
  }
  const wall = moveBody(enemy, dt, world.rocks)
  const p = world.player
  const d = distance(enemy, p)
  if (enemy.species === 'angler' && (wall || (p.dashTime && d < 91))) {
    enemy.weak = 3
    stunEnemy(enemy, 2.1)
    world.emit('block', enemy, enemy.angle, 'enemy')
  } else if (d <= enemy.radius + p.radius && !p.dashTime) {
    world.damage(behavior[enemy.species].damage, enemy.angle)
    stunEnemy(enemy, 0.95)
  } else if (wall || !enemy.timer || (enemy.targetId !== 'player' && distance(enemy, target) <= 24)) {
    stunEnemy(enemy, wall ? 1.15 : 0.78)
  }
}

function attack(world: World, enemy: Enemy) {
  const { speed, duration } = behavior[enemy.species]
  enemy.state = 'attack'
  enemy.timer = duration
  enemy.vx = Math.cos(enemy.angle) * speed
  enemy.vy = Math.sin(enemy.angle) * speed
  if (enemy.species === 'crab') {
    world.shockwaves.push({
      kind: 'crab',
      x: enemy.x,
      y: enemy.y,
      angle: enemy.angle,
      halfAngle: Math.PI * 0.41,
      radius: 0,
      maxRadius: 275,
      hit: false,
    })
    world.emit('crabPulse', enemy, enemy.angle, 'enemy', 275)
  } else {
    world.emit('attack', enemy, enemy.angle, 'enemy')
  }
}

export function updateWildlife(world: World, dt: number) {
  const p = world.player
  const huntSpeed = 1 + Math.min(0.55, Math.max(0, world.wave - 1) * 0.03)
  world.enemies.forEach((enemy, i) => {
    if (!enemy.alive) return
    if (enemy.segments.length) towSpine(enemy, 10, 10, world.time * 7 + i, dt, world.rocks)
    enemy.weak = tick(enemy.weak, dt)
    enemy.harmonic = tick(enemy.harmonic, dt)
    if (enemy.state === 'tethered' || enemy.flight) return
    enemy.alert = tick(enemy.alert, dt)
    enemy.stun = tick(enemy.stun, dt)
    enemy.timer = tick(enemy.timer, dt)
    const decoy = world.decoys.find((b) => b.id === enemy.targetId)
    const stats = behavior[enemy.species]
    if (enemy.targetId && enemy.targetId !== 'player' && !decoy) {
      enemy.alert = 0
      enemy.targetId = null
      if (!enemy.stun) enemy.state = 'patrol'
    }
    // Endless waves enter the hunt progressively. Every survivor eventually
    // pursues the pilot, including a lone angler at the edge of the screen.
    if (
      !decoy &&
      ((world.wave && world.time >= 1.3 + i * 0.3) ||
        (distance(p, enemy) < 41 + stats.hear * p.noise && clearSegment(world.rocks, enemy, p)))
    ) {
      alertEnemy(world, enemy, 'player')
    }
    if (enemy.stun) {
      const drag = Math.exp(-dt * 5)
      enemy.vx *= drag
      enemy.vy *= drag
      moveBody(enemy, dt, world.rocks)
      return
    }
    const target = decoy ?? p
    if (enemy.state === 'attack') {
      strike(world, enemy, target, dt)
      return
    }
    if (enemy.state === 'telegraph') {
      // Leave the final 260 ms readable and dodgeable.
      if (enemy.timer >= 0.26) enemy.angle = bearing(enemy, target)
      if (!enemy.timer) attack(world, enemy)
      return
    }
    if (enemy.alert || decoy) {
      enemy.state = 'alerted'
      if (distance(enemy, target) <= stats.reach && clearSegment(world.rocks, enemy, target, 11)) {
        enemy.state = 'telegraph'
        enemy.timer = stats.windUp
        enemy.angle = bearing(enemy, target)
        enemy.vx = enemy.vy = 0
      } else {
        const speed = decoy ? Math.max(211, stats.pursue) : stats.pursue
        swim(enemy, world.navigation.next(enemy, target), speed * huntSpeed, dt)
      }
    } else {
      enemy.state = 'patrol'
      enemy.targetId = null
      const phase = i * 2.13 + world.time * (0.68 + (i % 3) * 0.13)
      const home = enemy.home
      const returning = distance(enemy, home) > 92
      const roam = enemy.species === 'angler' ? 0.16 : enemy.species === 'crab' ? 0.52 : 1
      const patrol = {
        x: home.x - Math.sin(phase) * (i === 0 ? 32 : 53) * roam,
        y: home.y + Math.sin(phase * 1.63) * (enemy.species === 'eel' ? 47 : 25) * roam,
      }
      swim(enemy, returning ? world.navigation.next(enemy, home) : patrol, returning ? 87 : 53, dt)
    }
    moveBody(enemy, dt, world.rocks)
  })
}
