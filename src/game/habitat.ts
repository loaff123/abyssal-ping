import { angleDelta, bearing, clearSegment, distance, segmentDist2, tick } from './geometry'
import type { Body, Enemy, Mine, Vent } from './types'
import { alertEnemy } from './wildlife'
import type { World } from './world'

const WARNING = 1.6
const ERUPTION = 1.35

function inPlume(point: Body, vent: Vent) {
  const overlap = point.radius * 0.65
  return (
    Math.abs(vent.x - point.x) <= vent.width / 2 + overlap &&
    point.y >= vent.y - vent.height - overlap &&
    point.y <= vent.y + overlap
  )
}

function geothermal(world: World, vent: Vent, dt: number) {
  if (world.boss?.phase === 1) return
  vent.timer = tick(vent.timer, dt)
  if (!vent.timer) {
    if (vent.state === 'idle') {
      vent.timer = WARNING
      vent.state = 'warning'
      world.emit('ventWarning', vent, -Math.PI / 2, undefined, WARNING)
    } else if (vent.state === 'warning') {
      vent.timer = ERUPTION
      vent.state = 'erupting'
      world.emit('eruption', vent, -Math.PI / 2, undefined, ERUPTION)
    } else {
      vent.timer = vent.period - WARNING - ERUPTION
      vent.state = 'idle'
    }
  }
  if (vent.state !== 'erupting') return
  if (inPlume(world.player, vent)) world.damage(36, -Math.PI / 2)
  for (const body of [...world.enemies, ...world.mines]) {
    if (body.alive && inPlume(body, vent)) world.combat.scald(world, body)
  }
}

function watch(world: World) {
  const p = world.player
  world.lights.forEach((light, i) => {
    light.angle = light.axis + Math.sin(world.time * 0.87 + i * 1.79) * 0.77
    const detected =
      distance(light, p) <= light.range &&
      Math.abs(angleDelta(light.angle, bearing(light, p))) <= light.halfAngle &&
      clearSegment(world.rocks, light, p)
    if (detected && !light.triggered) {
      world.emit('sirenLight', light, light.angle)
      for (const enemy of world.enemies) {
        if (distance(p, enemy) < 715) alertEnemy(world, enemy, 'player')
      }
    }
    light.triggered = detected
  })
}

function pulses(world: World, dt: number) {
  const p = world.player
  world.shockwaves = world.shockwaves.filter((wave) => {
    const prev = wave.radius
    const boss = wave.kind === 'boss'
    wave.radius += (boss ? 607 : 528) * dt
    const d = distance(p, wave)
    if (
      !wave.hit &&
      d >= prev - p.radius &&
      d <= wave.radius + p.radius &&
      Math.abs(angleDelta(wave.angle, bearing(wave, p))) <= wave.halfAngle &&
      clearSegment(world.rocks, wave, p)
    ) {
      wave.hit = true
      world.damage(boss ? 25 : 16, bearing(wave, p))
    }
    return wave.radius < wave.maxRadius
  })
}

function charged(e: Enemy) {
  return e.alive && e.species === 'eel' && !e.stun && !e.flight && e.state !== 'tethered'
}

export class Habitat {
  private arcCooldown = 0
  private readonly racks

  constructor(mines: Mine[]) {
    this.racks = mines.map(({ x, y }) => ({ x, y, timer: 8 }))
  }

  private network(world: World, dt: number) {
    const eels = world.enemies.filter(charged)
    world.arcs.length = 0
    const p = world.player
    let audible: Enemy | undefined
    this.arcCooldown = tick(this.arcCooldown, dt)
    for (let i = 0; i < eels.length; i++) {
      const a = eels[i]
      for (const b of [...eels.slice(i + 1), ...world.mines]) {
        if (
          !b.alive ||
          b.flight ||
          b === world.tether?.target ||
          distance(a, b) > 278 ||
          !clearSegment(world.rocks, a, b)
        )
          continue
        world.arcs.push({ a, b })
        if (distance(p, a) < 610 && (!audible || distance(p, a) < distance(p, audible))) audible = a
        if (segmentDist2(p, a, b) <= (p.radius + 5) ** 2) world.damage(16, bearing(a, p))
      }
    }
    if (audible && !this.arcCooldown) {
      world.emit('arc', audible, audible.angle, 'enemy')
      this.arcCooldown = 1.5
    }
  }

  private replenish(world: World, dt: number) {
    world.mines.forEach((mine, i) => {
      const rack = this.racks[i]
      if (mine.alive || !rack) return
      rack.timer = tick(rack.timer, dt)
      if (rack.timer || distance(world.player, rack) < 135) return
      rack.timer = 8
      Object.assign(mine, { x: rack.x, y: rack.y, vx: 0, vy: 0, alive: true, flight: 0, glow: 0.65 })
    })
  }

  update(world: World, dt: number) {
    for (const vent of world.vents) geothermal(world, vent, dt)
    if (world.lights.length) watch(world)
    if (world.shockwaves.length) pulses(world, dt)
    if (world.depthId === 4 || world.wave) this.network(world, dt)
    if (world.depthId === 5) this.replenish(world, dt)
  }
}
