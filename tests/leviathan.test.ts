import { describe, expect, it } from 'vitest'
import { clearAt, distance } from '../src/game/geometry'
import type { BossPhase, GameInput, Point } from '../src/game/types'
import { World } from '../src/game/world'

const idle: GameInput = {
  aimX: 1100,
  aimY: 820,
  moveX: 0,
  moveY: 0,
  hookHeld: false,
  pingHeld: false,
  dash: false,
  decoy: false,
}
const tap = { hookPressed: true, hookReleased: true }
const at = (v: Point) => ({ aimX: v.x, aimY: v.y })
const ping = { pingPressed: true, pingReleased: true }
const step = (w: World, count = 1, input: Partial<GameInput> = {}) => {
  const frame = { ...idle, ...input }
  for (let i = 0; i < count; i++) w.step(frame)
}
function arena(phase: BossPhase | 'finisher' = 1) {
  const w = new World([], 5)
  if (phase !== 1) expect(w.setBossPhase(phase)).toBe(true)
  return w
}

describe('The Crowned Leviathan', () => {
  it('starts QA phase jumps with a clean arena, preserving the loadout and preventing a delayed blast', () => {
    const w = new World(['titanium', 'thermal', 'siren'], 5)
    step(w, 14, { ...at(w.mines[0]), hookHeld: true })
    step(w, 1, at(w.boss!))
    for (let i = 0; i < 50 && !w.combo; i++) step(w)
    expect(w.combo).toBe(1)
    expect(w.mines[0].alive).toBe(false)
    expect(w.setBossPhase(2)).toBe(true)
    expect(w.time).toBe(0)
    expect(w.mines.every((m) => m.alive && !m.flight)).toBe(true)
    expect(w.player).toMatchObject({ hp: 135, maxHp: 135, decoys: 3, maxDecoys: 3 })
    step(w, 16)
    expect(w.boss?.hp).toBe(650)
    expect(w.consumeEvents().some((e) => e.type === 'thermal')).toBe(false)
    expect(new World([], 4).setBossPhase(1)).toBe(false)
    expect(new World([], 5, 2).setBossPhase(2)).toBe(false)
  })

  it('keeps every socket exposed to water during a wall-side turn without snapping across the body', () => {
    const w = arena(2),
      b = w.boss!
    w.player.invulnerable = 18
    let maxMotion = 0,
      occluded = 0
    // A charge to the southern lip is followed by a turn back toward the
    // centre. The spine has two possible solutions on that concave face.
    for (let i = 0; i < 60 * 14; i++) {
      const last = b.nodes.map((n) => ({ x: n.x, y: n.y }))
      step(w)
      b.nodes.forEach((node, k) => {
        maxMotion = Math.max(maxMotion, distance(last[k], node))
        if (!clearAt(w.rocks, node, 20)) occluded++
      })
    }
    expect(occluded).toBe(0)
    expect(maxMotion).toBeLessThan(36)
  })

  it('keeps six pillars usable and all ten joints connected to three moving acoustic nodes', () => {
    const w = arena(),
      b = w.boss!
    expect(w.anchors).toHaveLength(6)
    expect(w.vents).toHaveLength(4)
    expect(w.cores).toHaveLength(0)
    expect(b.nodes).toHaveLength(3)
    expect(b.segments).toHaveLength(10)
    const first = b.segments.map((p) => ({ ...p }))
    for (let frame = 0; frame < 430; frame++) {
      step(w)
      expect(w.vents.every((v) => v.state === 'idle')).toBe(true)
      for (let i = 0; i < b.segments.length; i++) {
        expect(distance(b.segments[i], i ? b.segments[i - 1] : b)).toBeCloseTo(i ? 36 : 49, 4)
      }
      expect(clearAt(w.rocks, b, 51.9)).toBe(true)
      expect(b.nodes.every((n, i) => distance(n, b.segments[1 + i * 3]) < 0.001)).toBe(true)
    }
    expect(b.segments.every((p, i) => distance(first[i], p) > 35)).toBe(true)
    expect(w.consumeEvents().map((e) => e.type)).toContain('roar')
  })

  it('requires a sonar sweep before a sustained pull can break a resonance socket exactly once', () => {
    const w = arena(),
      b = w.boss!,
      node = b.nodes[0]
    expect(w.getTarget(node.x, node.y)).not.toBe(node)
    step(w, 1, { ...ping, ...at(b) })
    step(w, 21)
    expect(b.nodes.every((n) => n.active)).toBe(true)
    step(w, 19, { hookHeld: true, ...at(node) })
    expect(node.broken).toBe(false)
    step(w, 1, { hookHeld: true, ...at(node) })
    expect(node.broken).toBe(true)
    expect(b.hp).toBe(865)
    step(w, 26)
    expect(w.getTarget(node.x, node.y)).not.toBe(node)
    expect(w.consumeEvents().filter((e) => e.type === 'nodeBreak')).toHaveLength(1)
  })

  it('registers a physically thrown mine on the head and replenishes its original rack after eight seconds', () => {
    const w = arena(),
      b = w.boss!,
      mine = w.mines[0]
    const rack = { x: mine.x, y: mine.y }
    step(w, 14, { ...at(mine), hookHeld: true })
    expect(w.tether?.target).toBe(mine)
    step(w, 1, at(b))
    step(w, 35)
    expect(mine.alive).toBe(false)
    expect(b.hp).toBe(828)
    expect(w.consumeEvents().find((e) => e.type === 'slam')?.target).toBe('boss')
    expect(w.tactics).toBe(1)
    step(w, 480)
    expect(mine.alive).toBe(true)
    expect(distance(mine, rack)).toBeLessThan(0.01)
  })

  it('enters the second phase at 65%, summons hunters and allows a full three-second counter window', () => {
    const w = arena(),
      b = w.boss!
    b.damage(w, 9999, b)
    expect(b).toMatchObject({ phase: 2, hp: 650, state: 'chant' })
    expect(w.enemies.map((e) => e.species)).toEqual(['dart', 'dart'])
    step(w, 27, { pingHeld: true })
    step(w)
    for (let i = 0; i < 35 && b.state === 'chant'; i++) step(w)
    expect(b.state).toBe('stunned')
    expect(b.timer).toBeCloseTo(3)
    expect(b.heart.active).toBe(true)
    step(w, 179)
    expect(b.heart.active).toBe(true)
    step(w)
    expect(b.heart.active).toBe(false)
    expect(w.consumeEvents().filter((e) => e.type === 'interrupt')).toHaveLength(1)
  })

  it('does not cancel a chant with a focused ping, firing the full ring and cycling the vents clockwise', () => {
    const w = arena(2),
      b = w.boss!
    step(w, 1, ping)
    step(w, 167)
    expect(b.state).toBe('patrol')
    expect(w.shockwaves.some((s) => s.kind === 'boss' && s.halfAngle === Math.PI)).toBe(true)
    const hp = w.player.hp
    step(w, 36)
    expect(w.player.hp).toBeLessThan(hp)
    w.player.invulnerable = 8
    step(w, 314)
    const events = w.consumeEvents()
    expect(events.some((e) => e.type === 'interrupt')).toBe(false)
    expect(events.filter((e) => e.type === 'eruption').map((e) => [e.x, e.y])).toEqual(
      w.vents.map((v) => [v.x, v.y]),
    )
  })

  it('reverses the charge, shrinks the storm, and launches moving lure orbs in phase three', () => {
    const w = arena(3),
      b = w.boss!
    const initial = { ...b.orbs[0] },
      r = b.stormRadius
    step(w, 18)
    expect(distance(initial, b.orbs[0])).toBeGreaterThan(22)
    expect(b.stormRadius).toBeLessThan(r)
    const angles: number[] = []
    for (let i = 0; i < 300; i++) {
      const prior = b.state
      step(w)
      if (prior === 'telegraph' && b.state === 'charge') angles.push(b.angle)
      if (b.state === 'stunned') break
    }
    expect(angles).toHaveLength(2)
    expect(Math.cos(angles[0] - angles[1])).toBeLessThan(-0.75)
    expect(b.heart.active).toBe(true)
    expect(w.consumeEvents().filter((e) => e.type === 'roar')).toHaveLength(2)
  })

  it('cannot be killed by damage alone, then rip, eleven dissolves and victory occur in order', () => {
    const w = arena(3),
      b = w.boss!
    b.damage(w, 9999, b)
    b.damage(w, 9999, b)
    expect(b).toMatchObject({ state: 'finisher', hp: 1 })
    expect(w.status).toBe('playing')
    step(w, 1, { ...tap, ...at(b.heart) })
    step(w, 13)
    expect(b.state).toBe('finisher')
    step(w)
    expect(b.hp).toBe(0)
    expect(b.state).toBe('dissolving')
    step(w, 132)
    expect(w.status).toBe('playing')
    step(w, 6)
    expect(w.status).toBe('victory')
    const events = w.consumeEvents().map((e) => e.type)
    expect(events.filter((t) => t === 'heartRip' || t === 'dissolve' || t === 'victory')).toEqual([
      'heartRip',
      ...Array(11).fill('dissolve'),
      'victory',
    ])
    const done = w.time
    step(w, 60)
    expect(w.time).toBe(done)
  })

  it('wins from a pristine arena with only keyboard, aiming, and held inputs across all three phases', () => {
    const w = new World(['winch', 'titanium', 'nova', 'thermal'], 5),
      b = w.boss!,
      p = w.player
    const events: string[] = []
    let controls = idle
    for (let i = 0; i < 60 * 90 && w.status === 'playing'; i++) {
      if (i % 4 === 0) {
        const node = b.heart.active ? b.heart : b.nodes.find((n) => n.active)
        const target = node ?? b
        const d = distance(p, target)
        const attack = b.state === 'charge' || (b.state === 'telegraph' && b.timer < 0.18)
        const retreat = attack && d < 330
        const approach = d > w.hookRange - 75 && !attack
        const axis = (v: number) => (approach && Math.abs(v) > d * 0.3 ? Math.sign(v) : 0)
        const counter = b.state === 'chant'
        const reveal = b.phase === 1 && !node && b.glow === 0
        controls = {
          ...idle,
          ...at(target),
          pingHeld: !p.pingCooldown && (counter ? p.charge < 1 : reveal && !p.charging),
          hookHeld: Boolean(w.tether || (node && !p.hookCooldown && d < w.hookRange)),
          moveX: axis(target.x - p.x),
          moveY: retreat ? (p.y > 840 ? -1 : 1) : axis(target.y - p.y),
          dash: retreat && !p.dashCooldown,
        }
      }
      w.step(controls)
      events.push(...w.consumeEvents().map((e) => e.type))
    }
    expect(
      w.status,
      JSON.stringify({ hp: p.hp, phase: b.phase, armor: b.hp, state: b.state, events: events.slice(-22) }),
    ).toBe('victory')
    expect(events.filter((e) => e === 'nodeBreak')).toHaveLength(3)
    expect(events).toEqual(expect.arrayContaining(['interrupt', 'finisher', 'heartRip', 'victory']))
    expect(p.hp).toBeGreaterThan(0)
  })
})

describe('Endless Hadal combat', () => {
  it('grows the threat count, expands the roster, and never spawns the campaign boss', () => {
    for (const wave of [1, 2, 3, 4, 7, 16, 30, 100]) {
      const w = new World([], 5, wave)
      expect(w.enemies).toHaveLength(Math.min(15, 2 + wave))
      expect(new Set(w.enemies.map((e) => e.species)).size).toBe(Math.min(4, wave))
      expect(w.boss).toBeNull()
      expect(w.cores).toHaveLength(0)
      expect(w.enemies.every((e) => clearAt(w.rocks, e, e.radius))).toBe(true)
      expect(w.mines.every((m) => clearAt(w.rocks, m, m.radius))).toBe(true)
      step(w, 70)
      expect(w.enemies.every((e) => e.alive)).toBe(true)
    }
  })

  it('clears wave one by throwing actual enemies, awards wave points, then freezes in the bay', () => {
    const w = new World([], 5, 1)
    for (let i = 0; i < 60 * 16 && w.status === 'playing'; i++) {
      const target = w.enemies.find((e) => e.alive && !e.flight && w.getTarget(e.x, e.y) === e)
      step(w, 1, target && !w.player.hookCooldown ? { ...tap, ...at(target) } : {})
    }
    expect(w.status).toBe('upgrade')
    expect(w.enemies.every((e) => !e.alive)).toBe(true)
    expect(w.score).toBeGreaterThan(3 * 110 + 250)
    step(w)
    expect(w.consumeEvents().some((e) => e.type === 'slam')).toBe(true)
  })
})
