import { describe, expect, it } from 'vitest'
import { arcLight, terrainKey, visibility, illumination, LAMP } from '../src/render/visibility'
import { World } from '../src/game/world'
import { waveGlow } from '../src/game/sonar'
import type { Wave } from '../src/game/types'

const ship = { x: 10, y: 20, angle: Math.PI / 2 }
const enemy = { x: 10, y: -200, glow: 0, state: 'patrol' }
describe('Dark sea contact visibility', () => {
  it('deepens in five steps, preserving only the lure of ambush hunters', () => {
    expect(([1, 2, 3, 4, 5] as const).map((d) => visibility(ship, enemy, d))).toEqual([
      0.38, 0.22, 0.18, 0.15, 0.12,
    ])
    expect(visibility(ship, { ...enemy, species: 'angler' }, 3)).toBeLessThan(0.05)
    expect(visibility(ship, { ...enemy, phase: 1 }, 5)).toBeLessThan(0.05)
  })
  it('sweeps a directional, feathered beam and a close omnidirectional halo', () => {
    expect(illumination(ship, { x: 10, y: 350 })).toBe(1)
    expect(illumination(ship, { x: 10, y: ship.y + LAMP.tip + LAMP.reach })).toBe(0)
    const edge = illumination(ship, { x: 90, y: 320 })
    expect(edge).toBeGreaterThan(0)
    expect(edge).toBeLessThan(1)
    expect(illumination(ship, { x: 120, y: 320 })).toBe(0)
    expect(illumination(ship, { x: 10, y: -42 })).toBe(1)
    expect(visibility({ ...ship, angle: -Math.PI / 2 }, enemy, 4)).toBe(1)
  })
  it('lights both live terminals through a full pulse and restores darkness when disconnected', () => {
    const w = new World([], 4)
    const cell = w.mines.find((m) => m.battery)!
    const input = {
      moveX: 0,
      moveY: 0,
      aimX: cell.x,
      aimY: cell.y,
      decoy: false,
      dash: false,
      hookHeld: false,
      pingHeld: false,
    }
    w.step(input)
    const eel = w.arcs.find((arc) => arc.b === cell)!.a
    const away = { x: -1000, y: -1000, angle: Math.PI }
    for (const contact of [eel, cell]) {
      const levels = Array.from({ length: 60 }, (_, i) =>
        visibility(away, contact, 4, w.rocks, arcLight(contact, w.arcs, i / 60)),
      )
      expect(Math.min(...levels)).toBeGreaterThanOrEqual(0.62)
      expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.15)
      expect(contact.glow).toBe(0)
      expect(visibility(away, contact, 4, w.rocks, arcLight(contact, [], 0))).toBe(0.15)
      expect(visibility(away, { ...contact, glow: 1 }, 4, w.rocks, arcLight(contact, w.arcs, 0))).toBe(1)
    }
    w.step({ ...input, hookHeld: true })
    expect(w.tether?.target).toBe(cell)
    expect(arcLight(cell, w.arcs, w.time)).toBe(0)
    expect(arcLight(eel, w.arcs, w.time)).toBeGreaterThanOrEqual(0.62)
  })
  it('the beam stops at stone while sonar and attack tells remain legible', () => {
    const wall = [
      [
        { x: -50, y: 105 },
        { x: 50, y: 105 },
        { x: 50, y: 150 },
        { x: -50, y: 150 },
      ],
    ]
    const contact = { ...enemy, y: 250 }
    expect(visibility(ship, contact, 5, wall)).toBe(0.12)
    expect(visibility(ship, { ...contact, glow: 1 }, 5, wall)).toBe(1)
    for (const state of ['telegraph', 'attack', 'charge', 'tethered', 'stunned', 'chant', 'finisher']) {
      expect(visibility(ship, { ...contact, state }, 5, wall)).toBe(1)
    }
    expect(visibility(ship, { ...contact, flight: 0.4 }, 5, wall)).toBe(1)
  })
  it.each([3.5, 4.5])('matches the simulation cubic decay over %ss after wave arrival', (afterglow) => {
    const wave: Wave = {
      kind: 'over',
      id: 1,
      x: 0,
      y: 0,
      radius: 5000,
      maxRadius: 1000,
      angle: 0,
      halfAngle: Math.PI,
      speed: 1000,
      age: 0,
      afterglow,
      sourceId: 'player',
    }
    for (let i = 0; i <= 90; i++) {
      const fraction = i / 90
      wave.age = 0.1 + afterglow * fraction
      const value = visibility(ship, { ...enemy, glow: 1 - fraction }, 1)
      expect(value).toBeCloseTo(0.38 + 0.62 * waveGlow(wave, 100, 0), 8)
    }
  })
  it('reuses matching depth charts and invalidates different hulls or themes', () => {
    const shelf = { depthId: 1 as const, width: 200, height: 200, rocks: [[{ x: 100, y: 100 }]] }
    const key = terrainKey(shelf)
    expect(terrainKey(structuredClone(shelf))).toBe(key)
    expect(terrainKey({ ...shelf, depthId: 2 })).not.toBe(key)
    expect(terrainKey({ ...shelf, width: 250 })).not.toBe(key)
    expect(terrainKey({ ...shelf, rocks: [[{ x: 101, y: 100 }]] })).not.toBe(key)
  })
})
