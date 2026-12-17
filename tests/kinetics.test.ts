import { describe, expect, it } from 'vitest'
import { angleDelta, bearing, distance, raycastFace } from '../src/game/geometry'
import { spawn } from '../src/game/shelf'
import { waveGlow } from '../src/game/sonar'
import { UPGRADES, type GameInput, type Point, type UpgradeId } from '../src/game/types'
import { World } from '../src/game/world'

const base: GameInput = {
  moveX: 0,
  moveY: 0,
  aimX: 950,
  aimY: 325,
  pingHeld: false,
  hookHeld: false,
  decoy: false,
  dash: false,
}
const at = (p: Point) => ({ aimX: p.x, aimY: p.y })
const run = (w: World, ticks = 1, input: Partial<GameInput> = {}) => {
  const frame = { ...base, ...input }
  for (let i = 0; i < ticks; i++) w.step(frame)
}
const speed = (body: { vx: number; vy: number }) => Math.hypot(body.vx, body.vy)
const ping = (w: World, ticks = 1) => {
  run(w, ticks, { pingHeld: true })
  run(w)
}
const click = { hookPressed: true, hookReleased: true }

function firingLane(...upgrades: UpgradeId[]) {
  const w = new World(upgrades)
  const [dart, victim] = w.enemies
  Object.assign(dart, { x: 555, y: 325, home: { x: 555, y: 325 } })
  Object.assign(victim, { x: 720, y: 325, home: { x: 720, y: 325 } })
  return w
}

describe('Propulsion, reserve and hull', () => {
  it('normalizes diagonal acceleration, then coasts with an immediate acoustic drop', () => {
    const w = new World(),
      diagonal = new World()
    run(w, 30, { moveX: 1 })
    run(diagonal, 30, { moveX: 1, moveY: -1 })
    const speedBefore = speed(w.player),
      x = w.player.x
    expect(speedBefore).toBeGreaterThan(250)
    expect(speed(diagonal.player)).toBeCloseTo(speedBefore)
    expect(w.player.noise).toBeGreaterThan(0.75)
    run(w)
    expect(w.player.noise).toBeLessThan(0.06)
    expect(w.player.vx).toBeGreaterThan(0.9 * speedBefore)
    run(w, 60)
    expect(w.player.x).toBeGreaterThan(x + 50)
    expect(w.player.vx).toBeLessThan(10)
  })

  it('dashes along thrust or falls back to the cursor, with independent 0.22 s protection and 1.6 s recovery', () => {
    const w = new World()
    run(w, 1, { dash: true, moveY: 1 })
    expect(w.player.vy).toBeGreaterThan(700)
    expect(w.player.dashTime).toBeCloseTo(0.22)
    expect(w.player.invulnerable).toBeCloseTo(0.22)
    run(w, 13)
    w.damage(100, 0)
    expect(w.player.hp).toBe(100)
    run(w)
    w.damage(15, 0)
    w.damage(90, 0)
    expect(w.player.hp).toBe(85)
    run(w, 81)
    expect(w.player.dashCooldown).toBeGreaterThan(0)
    run(w, 1, { dash: true, aimY: w.player.y })
    expect(w.player.vx).toBeGreaterThan(700)
    expect(w.consumeEvents().filter((e) => e.type === 'dash')).toHaveLength(2)
  })

  it('sounds a pressure warning, causes slow damage and freezes a lost dive', () => {
    const w = new World()
    w.player.pressure = 20.001
    run(w)
    expect(w.consumeEvents().map((e) => e.type)).toContain('alarm')
    w.player.pressure = 0
    run(w, 90)
    expect(w.player.hp).toBe(97)
    run(w)
    expect(w.player.hp).toBe(94)
    run(w, 45)
    w.damage(100, 0)
    expect(w.status).toBe('gameover')
    expect(w.consumeEvents().filter((e) => e.type === 'defeat')).toHaveLength(1)
    const t = w.time
    run(w, 90, { moveX: 1 })
    expect(w.time).toBe(t)
  })
})

describe('Acoustic risk and returns', () => {
  it.each([0.449, 0.45])(
    'shows the same charge threshold as release at %f seconds after a frame hitch',
    (duration) => {
      const w = new World()
      run(w, 32, { pingHeld: true, pingDuration: duration })
      expect(w.player.charge).toBeCloseTo(duration / w.chargeTime)
      expect(w.player.charge === 1).toBe(duration === 0.45)
      run(w, 1, { pingReleased: true, pingDuration: duration })
      expect(w.waves[0].kind).toBe(duration === 0.45 ? 'over' : 'ping')
    },
  )

  it('emits on release only and honors the exact 450 ms threshold, including a click between ticks', () => {
    const w = new World()
    run(w, 27, { pingHeld: true })
    expect(w.player.charge).toBeCloseTo(1)
    expect(w.waves).toHaveLength(0)
    run(w)
    expect(w.waves[0]).toMatchObject({ kind: 'over', halfAngle: Math.PI, afterglow: 4.5 })
    expect(w.player.pingCooldown).toBe(1.8)
    ping(w)
    expect(w.waves).toHaveLength(1)
    const quick = new World()
    run(quick, 1, { pingPressed: true, pingReleased: true, pingDuration: 0.4499 })
    expect(quick.waves[0].kind).toBe('ping')
    expect((quick.waves[0].halfAngle * 360) / Math.PI).toBeCloseTo(70)
    expect(quick.player.pingCooldown).toBe(0.65)
    run(quick, 39)
    run(quick, 1, { pingPressed: true, pingReleased: true, pingDuration: 0.45 })
    expect(quick.waves[1].kind).toBe('over')
  })

  it('reveals one sector at wave speed, emits distinct returns, alerts a dart and shatters a crystal once', () => {
    const w = new World()
    const dart = w.enemies[0],
      rear = w.crystals[0],
      forward = w.crystals[1]
    w.player.hp = 80
    ping(w)
    run(w, 12)
    expect(dart.alert).toBe(0)
    expect(w.cores[0].glow).toBe(0)
    run(w, 13)
    expect(w.cores[0].glow).toBeGreaterThan(0.9)
    expect(dart.alert).toBeGreaterThan(0)
    expect(dart.targetId).toBe('player')
    expect(dart.state).toBe('stunned')
    expect(dart.weak).toBeGreaterThan(3)
    expect(rear.broken).toBe(false)
    run(w, 34)
    expect(forward.broken).toBe(true)
    expect(w.player.hp).toBeGreaterThan(80)
    const events = w.consumeEvents()
    const echoes = events.filter((e) => e.type === 'echo')
    expect(echoes.map((e) => e.target)).toEqual(expect.arrayContaining(['rock', 'enemy', 'core', 'crystal']))
    expect(events.filter((e) => e.type === 'crystal' && e.x === forward.x)).toHaveLength(1)
    expect(w.consumeEvents()).toHaveLength(0)
  })

  it('decays each terrain sample from its own arrival time while outside angles stay dark', () => {
    const w = new World()
    ping(w)
    const wave = w.waves[0]
    const x = wave.x + wave.speed * 0.5
    expect(waveGlow(wave, x, wave.y)).toBe(0)
    run(w, 29)
    expect(waveGlow(wave, x, wave.y)).toBeCloseTo(1)
    expect(waveGlow(wave, wave.x - 50, wave.y)).toBe(0)
    run(w, 105)
    expect(waveGlow(wave, x, wave.y)).toBeCloseTo(0.5)
    run(w, 105)
    expect(waveGlow(wave, x, wave.y)).toBeCloseTo(0)
    run(w, 30)
    expect(w.waves).toHaveLength(0)
    expect(w.cores[0].glow).toBe(0)
  })

  it('reaches behind the pilot, strongly stuns and leaves a trace for 4.5 seconds', () => {
    const w = new World()
    ping(w, 27)
    run(w, 28)
    const wave = w.waves[0],
      dart = w.enemies[0]
    expect(waveGlow(wave, wave.x - 225, wave.y)).toBeGreaterThan(0.95)
    expect(w.crystals[0].broken).toBe(true)
    expect(dart.stun).toBeGreaterThan(1.55)
    expect(dart.weak).toBeGreaterThan(4)
    expect(w.alert).toBe(1)
    run(w, 245)
    expect(waveGlow(wave, wave.x - 225, wave.y)).toBeGreaterThan(0)
    run(w, 12)
    expect(waveGlow(wave, wave.x - 225, wave.y)).toBe(0)
  })

  it('lets the dart telegraph, attack and recover instead of inflicting contact damage in patrol', () => {
    const w = firingLane(),
      dart = w.enemies[0]
    ping(w)
    const states = new Set<string>()
    for (let i = 0; i < 110; i++) {
      run(w)
      states.add(dart.state)
    }
    expect(states).toEqual(new Set(['patrol', 'stunned', 'telegraph', 'attack']))
    expect(w.player.hp).toBeLessThan(100)
    expect(w.consumeEvents().some((e) => e.type === 'attack')).toBe(true)
  })
})

describe('Tether, launch and kinetic impacts', () => {
  it('swings on a pylon, builds transverse motion and preserves momentum on release or Space', () => {
    for (const space of [false, true]) {
      const w = new World(),
        anchor = w.anchors[0]
      const initial = distance(w.player, anchor)
      run(w, 16, { ...at(anchor), hookHeld: true, moveX: 1 })
      expect(w.tether?.target).toBe(anchor)
      expect(w.tether?.tension).toBeGreaterThan(0.3)
      expect(distance(w.player, anchor)).toBeLessThan(initial - 20)
      expect(w.player.vx).toBeGreaterThan(100)
      run(w, 1, { ...at(anchor), hookHeld: space, dash: space })
      expect(w.tether).toBeNull()
      expect(speed(w.player)).toBeGreaterThan(550)
      expect(w.consumeEvents().map((e) => e.type)).toEqual(['fire', 'latch', 'whip'])
    }
  })

  it('auto-reels a tapped core while the player stays still, repairs and refunds buoy time', () => {
    const w = new World(),
      core = w.cores[0],
      original = { x: core.x, y: core.y }
    w.player.hp = 61
    w.player.pressure = 20
    run(w, 1, { decoy: true, ...click, ...at(core) })
    expect(w.tether?.target).toBe(core)
    expect(distance(core, original)).toBeGreaterThan(10)
    run(w, 17)
    expect(w.player.x).toBe(410)
    expect(core.collected).toBe(true)
    expect(w.collected).toBe(1)
    expect(w.player.hp).toBe(73)
    expect(w.player.pressure).toBeGreaterThan(99)
    expect(w.player.decoyCooldown).toBeLessThan(7)
    expect(w.player.invulnerable).toBeGreaterThan(0)
    expect(w.player.boost).toBeGreaterThan(0)
    expect(w.tether).toBeNull()
  })

  it('rejects a core behind a reef and cancels held actions safely on loss of focus', () => {
    const w = new World(['winch'])
    Object.assign(w.player, { x: 740, y: 440 })
    const core = Object.assign(w.cores[0], { x: 740, y: 910 })
    expect(distance(core, w.player)).toBeLessThan(w.hookRange)
    expect(w.getTarget(core.x, core.y)).not.toBe(core)
    const a = new World()
    run(a, 12, { hookHeld: true, pingHeld: true, ...at(a.enemies[0]) })
    a.cancelInput()
    run(a)
    expect(a.tether).toBeNull()
    expect(a.waves).toHaveLength(0)
    expect(a.enemies[0].flight).toBe(0)
    expect(a.enemies[0].state).toBe('stunned')
  })

  it('converts a mouse flick into a wall slam with a directional event, score and chain timer', () => {
    const w = new World(),
      dart = w.enemies[0]
    run(w, 12, { ...at(dart), hookHeld: true })
    expect(dart.state).toBe('tethered')
    expect(w.tether?.tension).toBeGreaterThan(0.4)
    run(w, 1, { aimX: 580, aimY: 0 })
    expect(dart.state).toBe('thrown')
    expect(dart.vy).toBeLessThan(-850)
    run(w, 20)
    expect(dart.alive).toBe(false)
    expect(dart.hp).toBe(0)
    const slam = w.consumeEvents().find((e) => e.type === 'slam')
    expect(slam).toMatchObject({ target: 'rock', combo: 1 })
    expect(slam!.angle).toBeLessThan(-0.85)
    expect(w.score).toBeGreaterThan(240)
    expect(w.combo).toBe(1)
    run(w, 270)
    expect(w.combo).toBe(0)
  })

  it('destroys a dart and its companion, then chains a second mine impact', () => {
    const w = firingLane()
    const [first, second] = w.enemies
    run(w, 1, { ...click, ...at(first) })
    run(w, 14)
    expect(first.alive || second.alive).toBe(false)
    const mine = Object.assign(w.mines[0], { x: 610, y: 325 })
    const other = Object.assign(w.mines[1], { x: 780, y: 325 })
    run(w, 1, { ...click, ...at(mine) })
    expect(mine.flight).toBeGreaterThan(0)
    run(w, 20)
    expect(mine.alive || other.alive).toBe(false)
    expect(w.combo).toBe(2)
    const events = w.consumeEvents()
    expect(events.filter((e) => e.type === 'slam').map((e) => e.target)).toEqual(['enemy', 'mine'])
    expect(events.filter((e) => e.type === 'explosion')).toHaveLength(2)
  })

  it('corrects cable parallax when flicking the first dart directly at the first mine', () => {
    const w = new World(),
      dart = w.enemies[0],
      mine = w.mines[0]
    run(w, 16, { ...at(dart), hookHeld: true })
    run(w, 1, at(mine))
    expect(dart.flight).toBeGreaterThan(0)
    run(w, 31)
    expect(w.consumeEvents().find((e) => e.type === 'slam')?.target).toBe('mine')
    expect(mine.alive).toBe(false)
    expect(dart.alive).toBe(false)
  })
})

describe('Acoustic buoys', () => {
  it('draws a charging dart into a mine and leaves the distant pilot unharmed', () => {
    const w = new World()
    const mine = Object.assign(w.mines[0], { x: 745, y: 325 })
    run(w, 1, { decoy: true })
    run(w, 86)
    const events = w.consumeEvents().map((e) => e.type)
    expect(events.indexOf('attack')).toBeGreaterThan(events.indexOf('pulse'))
    expect(events.indexOf('explosion')).toBeGreaterThan(events.indexOf('attack'))
    expect(mine.alive).toBe(false)
    expect(w.enemies[0].alive).toBe(false)
    expect(w.player.hp).toBe(100)
  })

  it('requires the moving spoof front to arrive, overrides a player ping, and draws a real charge', () => {
    const w = new World(),
      dart = w.enemies[0]
    run(w, 1, { decoy: true })
    const buoy = w.decoys[0]
    expect(w.player.decoys).toBe(1)
    expect(w.player.decoyCooldown).toBe(11)
    run(w, 15)
    expect(w.waves[0].kind).toBe('decoy')
    expect(dart.targetId).toBeNull()
    const before = distance(dart, buoy)
    run(w, 26)
    expect(dart.targetId).toBe(buoy.id)
    ping(w)
    run(w, 31)
    expect(dart.targetId).toBe(buoy.id)
    expect(distance(dart, buoy)).toBeLessThan(before)
    run(w, 140)
    expect(w.consumeEvents().some((e) => e.type === 'attack')).toBe(true)
    expect(w.player.hp).toBe(100)
  })

  it('transmits five pulses per 5.5 s deployment at 1.1 s intervals and regenerates charges sequentially', () => {
    const w = new World()
    const times: number[] = []
    for (let i = 0; i < 330; i++) {
      run(w, 1, { decoy: i === 0 })
      if (w.consumeEvents().some((e) => e.type === 'pulse')) times.push(i)
    }
    expect(times).toHaveLength(5)
    expect(times.slice(1).map((t, i) => t - times[i])).toEqual([66, 66, 66, 66])
    expect(w.decoys).toHaveLength(0)
    run(w, 2, { decoy: true })
    expect(w.player.decoys).toBe(0)
    expect(w.decoys).toHaveLength(1)
    run(w, 329)
    expect(w.player.decoys).toBe(1)
    run(w, 660)
    expect(w.player.decoys).toBe(2)
    expect(w.player.decoyCooldown).toBe(0)
  })
})

describe('Ten tactical upgrades', () => {
  it('does not let a crystal on the same capacitor front resurrect a fatally damaged pilot', () => {
    const w = new World(['capacitor'])
    w.player.hp = 11
    Object.assign(w.mines[0], { x: w.player.x + 98, y: w.player.y })
    Object.assign(w.crystals[0], { x: w.player.x - 98, y: w.player.y })
    run(w, 1, { pingPressed: true, pingReleased: true, pingDuration: 0.45 })
    run(w, 10)
    expect(w.status).toBe('gameover')
    expect(w.player.hp).toBe(0)
    expect(w.crystals[0].broken).toBe(false)
  })

  it('rebuilds a hull from a persistent loadout without mutating or stacking its slots twice', () => {
    const w = new World([...UPGRADES, 'titanium', 'siren'], 4)
    expect(w.upgrades).toHaveLength(10)
    expect(w.player.maxHp).toBe(135)
    expect(w.player.maxDecoys).toBe(3)
    expect(w.applyUpgrade('winch')).toBe(false)
    expect(new World(w.upgrades, 5).upgrades).toEqual(UPGRADES)
  })

  it('harmonic marks last 1.4 seconds and turn a 92 damage throw into a lethal +35% slam', () => {
    for (const harmonic of [false, true]) {
      const w = new World(harmonic ? ['harmonic'] : [])
      const angler = spawn('angler', 555, 325, 0)
      w.enemies.splice(0, w.enemies.length, angler)
      ping(w, harmonic ? 1 : 27)
      for (let i = 0; i < 20 && !angler.stun; i++) run(w)
      expect(angler.stun).toBeCloseTo((harmonic ? 1.4 : 1.85) - 1 / 60)
      expect(angler.harmonic).toBeCloseTo(harmonic ? 1.4 - 1 / 60 : 0)
      run(w, 12, { ...at(angler), hookHeld: true })
      run(w, 1, { aimX: 580, aimY: 0 })
      run(w, 23)
      expect(w.combo).toBe(1)
      expect(angler.hp).toBe(harmonic ? 0 : 28)
      expect(angler.alive).toBe(!harmonic)
    }
  })

  it('reflects the struck ray across the reef tangent and marks a target behind the pilot', () => {
    const w = new World(['ricochet'])
    const rear = spawn('dart', 410, 495, 0)
    w.enemies.splice(0, w.enemies.length, rear)
    run(w, 1, { pingPressed: true, pingReleased: true, aimX: 410, aimY: 0 })
    for (let i = 0; i < 25 && w.waves.length < 2; i++) run(w)
    const [direct, reflection] = w.waves
    expect(reflection.kind).toBe('ricochet')
    expect(reflection.radius).toBe(0)
    const incident = bearing(direct, reflection)
    const face = raycastFace(w.rocks, direct, {
      x: reflection.x + Math.cos(incident),
      y: reflection.y + Math.sin(incident),
    })
    expect(face).not.toBeNull()
    expect(distance(face!.point, reflection)).toBeLessThan(0.001)
    expect(angleDelta(reflection.angle, 2 * face!.tangent - incident)).toBeCloseTo(0)
    expect(rear.weak).toBe(0)
    run(w, 40)
    expect(waveGlow(direct, rear.x, rear.y)).toBe(0)
    expect(rear.weak).toBeGreaterThan(3)
    run(w, 160)
    expect(w.consumeEvents().filter((e) => e.type === 'ricochet')).toHaveLength(1)
  })

  it('siphon refunds 12 HP and half the remaining dash time exactly once per kinetic kill', () => {
    const w = new World(['siphon']),
      dart = w.enemies[0]
    w.player.hp = 45
    w.player.dashCooldown = 1.6
    run(w, 12, { ...at(dart), hookHeld: true })
    run(w, 1, { aimX: 580, aimY: 0 })
    let before = w.player.dashCooldown
    for (let i = 0; i < 30 && dart.alive; i++) {
      before = w.player.dashCooldown
      run(w)
    }
    expect(dart.alive).toBe(false)
    expect(w.player.hp).toBe(57)
    expect(w.player.dashCooldown).toBeCloseTo((before - 1 / 60) * 0.5)
    expect(w.consumeEvents().filter((e) => e.type === 'siphon')).toHaveLength(1)
  })

  it('capacitor opens at exactly 292.5 ms, ignites a mine on arrival and breaks distant armor', () => {
    const w = new World(['capacitor'], 2)
    const mine = w.mines[0],
      crab = w.enemies[0]
    w.mines.splice(1)
    Object.assign(mine, { x: 340, y: 540 })
    expect(w.chargeTime).toBeCloseTo(0.2925)
    run(w, 1, { pingPressed: true, pingReleased: true, pingDuration: 0.2925 })
    expect(w.waves[0].kind).toBe('over')
    expect(mine.alive && crab.armor).toBe(true)
    run(w, 12)
    expect(mine.alive).toBe(false)
    expect(crab.armor).toBe(true)
    run(w, 15)
    expect(crab.alive).toBe(true)
    expect(crab.armor).toBe(false)
    expect(w.consumeEvents().map((e) => e.type)).toEqual(
      expect.arrayContaining(['capacitor', 'explosion', 'armorBreak']),
    )
    const quick = new World(['capacitor'])
    run(quick, 1, { pingPressed: true, pingReleased: true, pingDuration: 0.2924 })
    expect(quick.waves[0].kind).toBe('ping')
  })
  it('thermal tether adds a delayed collateral blast to the initial slam', () => {
    const w = firingLane('thermal')
    const side = Object.assign(w.enemies[2], { x: 668, y: 208, home: { x: 668, y: 208 } })
    run(w, 1, { ...click, ...at(w.enemies[0]) })
    run(w, 10)
    expect(w.combo).toBe(1)
    expect(side.alive).toBe(true)
    run(w, 12)
    expect(side.alive).toBe(false)
    expect(w.consumeEvents().some((e) => e.type === 'thermal')).toBe(true)
  })

  it('twin winch extends reach by 30%, launch speed by 35% and shields an anchor launch', () => {
    const w = firingLane('winch'),
      normal = firingLane()
    expect(w.hookRange / normal.hookRange).toBeCloseTo(1.3)
    for (const world of [w, normal]) run(world, 1, { ...click, ...at(world.enemies[0]) })
    expect(speed(w.enemies[0]) / speed(normal.enemies[0])).toBeCloseTo(1.35)
    run(w, 14)
    run(w, 1, { ...click, ...at(w.anchors[0]) })
    expect(w.player.invulnerable).toBeGreaterThan(0)
  })

  it('whisper hull reduces the signature by 55% and reveals a weak point without alerting', () => {
    const w = new World(['whisper']),
      normal = new World()
    for (const world of [w, normal]) run(world, 15, { moveX: 1 })
    expect(w.player.noise / normal.player.noise).toBeCloseTo(0.45)
    run(w, 60)
    expect(w.player.ghostReady).toBe(true)
    ping(w)
    expect(w.player.ghostReady).toBe(false)
    expect(w.waves[0].kind).toBe('ghost')
    run(w, 35)
    expect(w.enemies[0].weak).toBeGreaterThan(0)
    expect(w.enemies[0].state).toBe('patrol')
    expect(w.alert).toBe(0)
  })

  it('nova pushes and stuns close predators at the dash origin', () => {
    const w = firingLane('nova')
    run(w, 1, { dash: true, moveX: -1 })
    expect(w.enemies[0].stun).toBeGreaterThan(1)
    expect(w.enemies[0].vx).toBeGreaterThan(300)
    expect(w.consumeEvents().find((e) => e.type === 'nova')?.x).toBe(410)
  })

  it('siren grants a third quicker charge and detonates on expiry', () => {
    const w = new World(['siren'])
    expect(w.player.decoys).toBe(3)
    run(w, 1, { decoy: true })
    expect(w.player.decoyCooldown).toBe(8.25)
    run(w, 329)
    expect(w.enemies[0].stun).toBeGreaterThan(2)
    expect(w.consumeEvents().filter((e) => e.type === 'siren')).toHaveLength(1)
  })

  it('titanium applies once, restores 35 HP and pushes back attackers after damage', () => {
    const w = firingLane()
    w.player.hp = 50
    expect(w.applyUpgrade('titanium')).toBe(true)
    expect(w.applyUpgrade('titanium')).toBe(false)
    expect(w.player.hp).toBe(85)
    expect(w.player.maxHp).toBe(135)
    w.damage(14, Math.PI)
    expect(w.player.hp).toBe(71)
    expect(w.enemies[0].stun).toBeGreaterThan(0)
    expect(w.consumeEvents().map((e) => e.type)).toEqual(['hit', 'titanium'])
  })
})
