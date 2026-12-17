import { describe, expect, it } from 'vitest'
import { distance } from '../src/game/geometry'
import type { Enemy, GameInput, Point } from '../src/game/types'
import { World } from '../src/game/world'

const idle: GameInput = {
  moveX: 0,
  moveY: 0,
  aimX: 800,
  aimY: 366,
  pingHeld: false,
  hookHeld: false,
  decoy: false,
  dash: false,
}
const at = (p: Point) => ({ aimX: p.x, aimY: p.y })
const click = { hookPressed: true, hookReleased: true }
const ping = { pingPressed: true, pingReleased: true }
function step(world: World, count = 1, input: Partial<GameInput> = {}) {
  const frame = { ...idle, ...input }
  for (let i = 0; i < count; i++) world.step(frame)
}
function place(e: Enemy, x: number, y: number) {
  Object.assign(e, { x, y, home: { x, y } })
}

describe('Kelp Catacombs', () => {
  it('updates the acoustic signature in the exact frame the hull crosses the kelp boundary', () => {
    const w = new World([], 2),
      k = w.kelp[0]
    Object.assign(w.player, { x: k.x - k.rx - 2, y: k.y, vx: 276 })
    expect(w.inKelp).toBe(false)
    step(w, 1, { moveX: 1 })
    expect(w.inKelp).toBe(true)
    expect(w.player.noise).toBeLessThan(0.2)
    w.player.vx = -276
    step(w, 1, { moveX: -1 })
    expect(w.inKelp).toBe(false)
    expect(w.player.noise).toBeGreaterThan(0.8)
  })

  it('attenuates the same thrust inside a canopy, stacking with a silent hull', () => {
    const open = new World([], 2),
      canopy = new World([], 2),
      quiet = new World(['whisper'], 2)
    for (const w of [canopy, quiet]) {
      const { x, y } = w.kelp[0]
      Object.assign(w.player, { x, y })
      expect(w.inKelp).toBe(true)
    }
    for (const w of [open, canopy, quiet]) step(w, 4, { moveX: 1 })
    expect(open.inKelp).toBe(false)
    expect(canopy.player.noise / open.player.noise).toBeCloseTo(0.23)
    expect(quiet.player.noise / canopy.player.noise).toBeCloseTo(0.45)
  })

  it('refracts from the reached medusa, lighting a crab outside the original cone without a feedback loop', () => {
    const w = new World([], 2),
      m = w.medusae[0],
      crab = w.enemies[0]
    step(w, 1, { ...ping, ...at(m) })
    step(w, 12)
    expect(w.waves).toHaveLength(1)
    step(w, 6)
    expect(w.waves[1]).toMatchObject({ kind: 'refract', halfAngle: Math.PI, x: m.x, y: m.y })
    expect(crab.glow).toBe(0)
    step(w, 20)
    expect(crab.glow).toBeGreaterThan(0.9)
    expect(crab.alert).toBeGreaterThan(0)
    step(w, 100)
    expect(w.consumeEvents().filter((e) => e.type === 'refract')).toHaveLength(1)
  })

  it('pops a neutral medusa for 15 HP exactly once', () => {
    const w = new World([], 2),
      m = w.medusae[0]
    w.player.hp = 71
    step(w, 1, { ...click, ...at(m) })
    expect([w.player.hp, m.alive, w.tether]).toEqual([86, false, null])
    step(w, 14)
    expect(w.getTarget(m.x, m.y)).not.toBe(m)
    expect(w.consumeEvents().filter((e) => e.type === 'heal')).toHaveLength(1)
  })

  it('bounces a short hook and resists ordinary kinetic impacts until the shell is torn at 350 ms', () => {
    const w = new World([], 2),
      [crab, dart] = w.enemies
    place(crab, 720, 350)
    place(dart, 485, 350)
    step(w, 1, { ...click, ...at(dart) })
    step(w, 14)
    expect(dart.alive).toBe(false)
    expect(crab.hp).toBe(85)
    expect(w.consumeEvents().map((e) => e.type)).toContain('block')
    step(w, 6, { hookHeld: true, ...at(crab) })
    step(w)
    expect(crab.armor).toBe(true)
    step(w, 12)
    step(w, 20, { hookHeld: true, ...at(crab) })
    expect(w.tether?.peeling).toBe(true)
    expect(crab.armor).toBe(true)
    step(w, 1, { hookHeld: true, ...at(crab) })
    expect(crab.armor).toBe(false)
    expect(crab.weak).toBeGreaterThan(4)
    step(w)
    expect(crab.flight).toBeGreaterThan(0)
    expect(w.consumeEvents().filter((e) => e.type === 'armorBreak')).toHaveLength(1)
  })

  it('allows an immediate throw if the unbroken shell was stunned by Over-Ping', () => {
    const w = new World([], 2),
      crab = w.enemies[0]
    step(w, 1, { ...ping, pingDuration: 0.45 })
    step(w, 25)
    expect(crab.stun).toBeGreaterThan(1.5)
    step(w, 1, { ...click, ...at(crab) })
    expect(crab.flight).toBeGreaterThan(0)
    expect(crab.armor).toBe(true)
  })

  it('telegraphs and fires a finite short-range pressure fan, not contact damage', () => {
    const w = new World([], 2),
      crab = w.enemies[0]
    place(crab, 545, 350)
    Object.assign(crab, { targetId: 'player', alert: 5 })
    step(w)
    expect(crab.state).toBe('telegraph')
    step(w, 47)
    expect(w.shockwaves).toHaveLength(0)
    step(w)
    expect(w.shockwaves[0]).toMatchObject({ kind: 'crab', maxRadius: 275 })
    expect(w.player.hp).toBe(100)
    step(w, 21)
    expect(w.player.hp).toBe(84)
  })
})

describe('Hydrothermal Rift', () => {
  it('keeps dormant hunters and mines clear of a full unattended vent cycle', () => {
    const w = new World([], 3)
    step(w, 60 * 16)
    expect(w.enemies.every((e) => e.alive)).toBe(true)
    expect(w.mines.every((m) => m.alive)).toBe(true)
    expect(w.score).toBe(0)
  })

  it('warns for 1.6 seconds and damages hull and predators only inside the erupting plume', () => {
    const w = new World([], 3),
      vent = w.vents[0],
      angler = w.enemies[0]
    step(w, 27)
    expect(vent.state).toBe('warning')
    expect(vent.timer).toBeCloseTo(1.6)
    step(w, 95)
    expect(vent.state).toBe('warning')
    const p = { x: vent.x, y: vent.y - 110 }
    Object.assign(w.player, p)
    place(angler, p.x, p.y - 125)
    expect(w.player.hp).toBe(100)
    step(w)
    expect(vent.state).toBe('erupting')
    expect(w.player.hp).toBe(64)
    expect(angler.alive).toBe(false)
    step(w, 81)
    expect(vent.state).toBe('idle')
    expect(w.consumeEvents().filter((e) => e.type === 'eruption' && e.x === vent.x)).toHaveLength(1)
  })

  it('lures a real prowling angler into the first undisturbed vent with Q alone', () => {
    const w = new World([], 3),
      angler = w.enemies[0]
    step(w, 1, { decoy: true, aimX: 646, aimY: 391 })
    step(w, 62)
    expect(angler.targetId).toBe(w.decoys[0].id)
    expect(angler.state).toBe('telegraph')
    step(w, 59)
    expect(angler.alive).toBe(true)
    step(w, 2)
    expect(angler.alive).toBe(false)
    expect(w.player.hp).toBe(100)
    const sounds = w.consumeEvents().map((e) => e.type)
    expect(sounds.indexOf('growl')).toBeLessThan(sounds.indexOf('attack'))
    expect(sounds.indexOf('attack')).toBeLessThan(sounds.indexOf('eruption'))
  })

  it('makes sonar-sensitive anglers lunge, then exposes them when a dash passes through the bite', () => {
    const w = new World([], 3),
      angler = w.enemies[0]
    step(w, 1, { ...ping, ...at(angler) })
    step(w, 30)
    expect(angler.state).toBe('telegraph')
    expect(angler.targetId).toBe('player')
    for (let i = 0; i < 85 && distance(w.player, angler) > 107; i++) step(w)
    expect(angler.state).toBe('attack')
    expect(w.getTarget(angler.x, angler.y)).not.toBe(angler)
    step(w, 1, { dash: true, ...at(angler) })
    expect(angler.state).toBe('stunned')
    expect(angler.weak).toBeGreaterThan(2)
    expect(w.player.hp).toBe(100)
    expect(w.getTarget(angler.x, angler.y)).toBe(angler)
  })

  it('stuns a charging angler on basalt contact', () => {
    const w = new World([], 3),
      angler = w.enemies[0]
    Object.assign(angler, { x: 800, y: 160, vy: -884, state: 'attack', angle: -Math.PI / 2, timer: 0.6 })
    step(w, 6)
    expect(angler.stun).toBeGreaterThan(1.9)
    expect(angler.weak).toBeGreaterThan(2)
  })
})

describe('Sunken Observatory', () => {
  it('sweeps its beam, emits one warning on entry and alerts hunters through the station', () => {
    const w = new World([], 4),
      light = w.lights[0]
    const start = light.angle
    Object.assign(w.player, { x: light.x + 250 * Math.cos(start), y: light.y + 250 * Math.sin(start) })
    step(w, 5)
    expect(light.triggered).toBe(true)
    expect(light.angle).not.toBe(start)
    expect(w.enemies.filter((e) => e.alert > 0).length).toBeGreaterThanOrEqual(2)
    expect(w.consumeEvents().filter((e) => e.type === 'sirenLight')).toHaveLength(1)
  })

  it('links two eels and a battery, shocks at the midpoint and cuts the live cable as soon as a node moves', () => {
    const w = new World([], 4),
      [a, b] = w.enemies,
      battery = w.mines.find((m) => m.battery)!
    step(w)
    expect(w.arcs.some((link) => link.a === a && link.b === b)).toBe(true)
    expect(w.arcs.some((link) => link.a === a && link.b === battery)).toBe(true)
    Object.assign(w.player, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    step(w)
    expect(w.player.hp).toBe(84)
    step(w, 1, { hookHeld: true, ...at(battery) })
    expect(w.tether?.target).toBe(battery)
    expect(w.arcs.some((link) => link.b === battery)).toBe(false)
    step(w)
    expect(a.alive).toBe(false)
    expect(battery.flight).toBeGreaterThan(0)
    expect(w.consumeEvents().some((e) => e.type === 'overload')).toBe(true)
  })

  it('overloads a pair of eels on a direct kinetic collision', () => {
    const w = new World([], 4),
      [a, b] = w.enemies
    place(a, 506, 366)
    place(b, 728, 366)
    step(w, 1, { ...click, ...at(a) })
    step(w, 17)
    expect(a.alive || b.alive).toBe(false)
    const events = w.consumeEvents().map((e) => e.type)
    expect(events).toEqual(expect.arrayContaining(['slam', 'overload']))
    expect(w.tactics).toBe(1)
  })
})
