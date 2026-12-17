import { alertEnemy, breakArmor, stunEnemy } from './wildlife'
import { angleDelta, bearing, clamp, distance, moveBody, raycastFace, tick } from './geometry'
import type { Decoy, GameInput, Point, Reflector, Wave } from './types'
import type { World } from './world'

const FOCUS = (35 * Math.PI) / 180

function inSweep(wave: Wave, dx: number, dy: number): boolean {
  return wave.halfAngle >= Math.PI || Math.abs(angleDelta(wave.angle, Math.atan2(dy, dx))) <= wave.halfAngle
}

/** The afterglow clock starts when the front reaches a sample, not at launch. */
export function waveGlow(wave: Wave, x: number, y: number): number {
  if (!wave.afterglow) return 0
  const dx = x - wave.x,
    dy = y - wave.y
  const r2 = dx * dx + dy * dy
  // The 30th simulation tick is only approximately 0.5 in binary. Include
  // points exactly on the analytical wave front in the current frame.
  if (r2 > (wave.radius + 1e-8) ** 2 || r2 > wave.maxRadius ** 2 || !inSweep(wave, dx, dy)) return 0
  const elapsed = wave.age - Math.sqrt(r2) / wave.speed
  const t = clamp(elapsed / wave.afterglow)
  return 1 - t * t * (3 - 2 * t)
}

// A single nearest return from the reef keeps wide sweeps intelligible.
function firstReefReturn(world: World, wave: Wave) {
  let closest: { point: Point; angle: number } | null = null
  let best = wave.maxRadius
  const rays = wave.kind === 'over' ? 48 : 16
  for (let i = 0; i <= rays; i++) {
    const a = wave.angle + wave.halfAngle * ((2 * i) / rays - 1)
    const hit = raycastFace(world.rocks, wave, {
      x: wave.x + best * Math.cos(a),
      y: wave.y + best * Math.sin(a),
    })
    if (hit) {
      // Specular return: reflect the actual incident ray across the struck face.
      closest = { point: hit.point, angle: 2 * hit.tangent - a }
      best = distance(wave, hit.point)
    }
  }
  return closest
}

type Returns = { struck: Set<string>; rock: ReturnType<typeof firstReefReturn>; silent: boolean }

export class Sonar {
  private readonly returns = new WeakMap<Wave, Returns>()
  private readonly glowDuration = new WeakMap<Reflector, number>()
  private serial = 0

  private emit(
    world: World,
    kind: Wave['kind'],
    source: Point,
    angle: number,
    sourceId: string,
    silent = false,
  ) {
    const over = kind === 'over'
    const decoy = kind === 'decoy'
    const reflected = kind === 'ricochet'
    const refracted = kind === 'refract'
    const wave: Wave = {
      id: ++this.serial,
      kind,
      x: source.x,
      y: source.y,
      sourceId,
      angle,
      halfAngle: over || decoy || refracted ? Math.PI : reflected ? Math.PI * 0.36 : FOCUS,
      radius: 0,
      age: 0,
      maxRadius: decoy ? 605 : over ? 1090 : reflected ? 755 : refracted ? 905 : 825,
      speed: decoy ? 700 : over ? 1030 : 965,
      afterglow: decoy ? 0 : over || refracted ? 4.5 : 3.5,
    }
    world.waves.push(wave)
    world.emit(decoy ? 'pulse' : over ? 'over' : reflected || refracted ? kind : 'ping', source, angle)
    if (over && world.upgrades.includes('capacitor')) world.emit('capacitor', source, angle)
    // A secondary wave may illuminate and aggro, but cannot recursively bounce.
    this.returns.set(wave, {
      struck: new Set([sourceId]),
      rock: decoy || reflected || refracted ? null : firstReefReturn(world, wave),
      silent: kind === 'ghost' || silent,
    })
  }

  input(world: World, input: GameInput, dt: number) {
    const p = world.player
    if (!p.charging && !p.pingCooldown && (input.pingHeld || input.pingPressed)) {
      p.charging = true
    }
    if (p.charging) {
      if (!input.pingHeld || input.pingReleased) {
        const over = (input.pingDuration ?? p.charge * world.chargeTime) + 1e-9 >= world.chargeTime
        const ghost = p.ghostReady && !over
        this.emit(world, over ? 'over' : ghost ? 'ghost' : 'ping', p, p.angle, 'player')
        p.pingCooldown = p.pingInterval = over ? 1.8 : 0.65
        p.charging = false
        p.charge = 0
        if (ghost) p.ghostReady = false
        world.tutorial.ping = true
      } else {
        // Multiple simulation ticks can share one real pointer sample. The
        // HUD must use the same clock as release, even after a frame hitch.
        const charge =
          input.pingDuration !== undefined
            ? input.pingDuration / world.chargeTime
            : p.charge + dt / world.chargeTime
        p.charge = charge >= 1 - 1e-9 ? 1 : charge
      }
    }
    if (input.decoy && p.decoys > 0) {
      const speed = clamp(Math.hypot(input.aimX - p.x, input.aimY - p.y), 100, 340) * 5
      world.decoys.push({
        id: 'buoy' + ++this.serial,
        x: p.x,
        y: p.y,
        radius: 9,
        life: 5.5,
        pulseIn: 0.25,
        vx: Math.cos(p.angle) * speed,
        vy: Math.sin(p.angle) * speed,
      })
      if (p.decoys === p.maxDecoys) p.decoyCooldown = world.decoyInterval
      p.decoys--
      world.tutorial.decoy = true
      world.emit('throw', p, p.angle)
    }
  }

  private advanceDecoy(world: World, buoy: Decoy, dt: number) {
    buoy.life = tick(buoy.life, dt)
    if (!buoy.life) {
      if (world.upgrades.includes('siren')) world.blast('siren', buoy, 242, 2.5)
      return false
    }
    if (moveBody(buoy, dt, world.rocks)) {
      buoy.vx = buoy.vy = 0
    } else {
      buoy.vx *= Math.exp(-5 * dt)
      buoy.vy *= Math.exp(-5 * dt)
    }
    buoy.pulseIn = tick(buoy.pulseIn, dt)
    if (!buoy.pulseIn) {
      this.emit(world, 'decoy', buoy, 0, buoy.id)
      buoy.pulseIn = 1.1
    }
    return true
  }

  update(world: World, dt: number) {
    world.decoys = world.decoys.filter((d) => this.advanceDecoy(world, d, dt))
    const reflectors = [
      ...world.anchors,
      ...world.cores,
      ...world.enemies,
      ...world.mines,
      ...world.crystals,
      ...world.medusae,
    ]
    for (const object of reflectors) {
      if (object.glow) object.glow = tick(object.glow, dt / (this.glowDuration.get(object) ?? 3.5))
    }
    // Append secondary waves during this tick without advancing them until
    // the next one. Filtering the live array here would discard new waves.
    for (const wave of world.waves.slice()) {
      const previous = wave.radius
      wave.age += dt
      wave.radius = wave.age * wave.speed
      if (previous >= wave.maxRadius) continue
      const returns = this.returns.get(wave)!
      if (returns.rock && distance(wave, returns.rock.point) <= wave.radius) {
        const { point, angle } = returns.rock
        world.emit('echo', point, bearing(wave, point), 'rock')
        if (world.upgrades.includes('ricochet'))
          this.emit(world, 'ricochet', point, angle, 'rock', returns.silent)
        returns.rock = null
      }
      const boss = world.boss
      if (boss && !boss.ending && wave.kind !== 'decoy' && !returns.struck.has(boss.id)) {
        const hit = [boss, ...boss.segments].find((part) => {
          const d = distance(wave, part)
          return (
            d >= previous - 48 &&
            d <= Math.min(wave.radius, wave.maxRadius) &&
            inSweep(wave, part.x - wave.x, part.y - wave.y)
          )
        })
        if (hit) {
          returns.struck.add(boss.id)
          boss.reveal(world, wave)
          world.emit('echo', hit, bearing(wave, hit), 'boss')
        }
      }
      for (const obj of reflectors) {
        if (
          (wave.kind === 'decoy' && obj.kind !== 'enemy') ||
          ('alive' in obj && !obj.alive) ||
          ('collected' in obj && obj.collected) ||
          ('broken' in obj && obj.broken) ||
          returns.struck.has(obj.id)
        )
          continue
        const d = distance(wave, obj)
        if (
          d < previous - 32 ||
          d > wave.radius + 1e-8 ||
          d > wave.maxRadius ||
          !inSweep(wave, obj.x - wave.x, obj.y - wave.y)
        )
          continue
        returns.struck.add(obj.id)
        if (wave.kind === 'decoy') {
          if (obj.kind === 'enemy' && world.decoys.some((b) => b.id === wave.sourceId)) {
            alertEnemy(world, obj, wave.sourceId)
          }
          continue
        }
        obj.glow = 1
        this.glowDuration.set(obj, wave.afterglow)
        world.emit('echo', obj, bearing(wave, obj), obj.kind)
        if (obj.kind === 'medusa' && wave.kind !== 'refract' && wave.kind !== 'ricochet') {
          this.emit(world, 'refract', obj, bearing(wave, obj), obj.id, returns.silent)
        }
        const charged = wave.kind === 'over' && world.upgrades.includes('capacitor')
        if (obj.kind === 'mine' && charged) {
          if (obj.battery && obj.alive) world.tactic()
          world.combat.explode(world, obj)
          if (!world.player.hp || world.boss?.ending) return
        }
        if (obj.kind === 'crystal') {
          obj.broken = true
          world.player.hp = Math.min(world.player.maxHp, world.player.hp + 4)
          world.score += 35
          world.emit('crystal', obj, bearing(wave, obj), obj.kind)
        }
        if (obj.kind === 'enemy') {
          if (charged) breakArmor(world, obj)
          if (!returns.silent) alertEnemy(world, obj, 'player')
          if (obj.species !== 'angler' || wave.kind === 'over') obj.weak = wave.afterglow
          if ((wave.kind === 'ping' || wave.kind === 'ghost') && world.upgrades.includes('harmonic')) {
            obj.harmonic = 1.4
            stunEnemy(obj, 1.4)
            world.emit('harmonic', obj, wave.angle, 'enemy', 1.4)
          } else if (wave.kind === 'over') {
            stunEnemy(obj, 1.85)
          } else if (!returns.silent && obj.species !== 'angler' && !obj.armor) {
            stunEnemy(obj, 0.24)
          }
        }
      }
    }
    world.waves = world.waves.filter((wave) => wave.age < wave.maxRadius / wave.speed + wave.afterglow)
  }
}
