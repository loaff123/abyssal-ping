import { describe, expect, it } from 'vitest'
import { FixedClock } from '../src/engine/clock'
import { Camera } from '../src/engine/camera'
import { Motion } from '../src/engine/interpolation'
import { Effects } from '../src/engine/effects'
import { snapshot } from '../src/engine/debug'
import { Run } from '../src/game/run'
import { loadProfile } from '../src/game/profile'
import { World } from '../src/game/world'
import { Training } from '../src/ui/tutorial'
import { reticleLabelY } from '../src/ui/hud'
import { DEFAULT_AUDIO } from '../src/audio/AudioEngine'
import { cards, copy, guide } from '../src/ui/locale'
import { UPGRADES } from '../src/game/types'

it('keeps the target caption off a moving reticle, charge arcs and the skill bar', () => {
  // Regression from the D1 dart moving 49 px above the charged reticle.
  expect(reticleLabelY(253, 302, 720)).toBeLessThan(253)
  for (const y of [164, 360, 574]) {
    expect(Math.abs(reticleLabelY(y, y, 720, 68) - y)).toBeGreaterThanOrEqual(68)
  }
  for (const target of [140, 210, 253, 500, 570, 635]) {
    for (const dy of [-68, -49, 0, 32, 45, 63]) {
      const y = reticleLabelY(target, target + dy, 720)
      expect(Math.abs(y - target)).toBeGreaterThanOrEqual(49)
      expect(Math.abs(y - target - dy)).toBeGreaterThanOrEqual(40)
      expect(y).toBeLessThanOrEqual(616)
      expect(y).toBeGreaterThan(130)
    }
  }
})

describe('simulation clock', () => {
  it.each([30, 60, 90, 120, 144, 240])('takes 60 ticks per second at %d Hz', (hz) => {
    const clock = new FixedClock()
    let n = 0
    for (let i = 0; i <= hz * 4; i++) {
      const { alpha } = clock.frame((1000 * i) / hz, () => n++)
      expect(alpha).toBeGreaterThanOrEqual(0)
      expect(alpha).toBeLessThanOrEqual(1)
    }
    expect(n).toBe(240)
  })
  it('holds a slam for 45 ms without catching up the held time', () => {
    const clock = new FixedClock()
    let ticks = 0
    const tick = () => {
      if (++ticks === 1) clock.freeze(0.045)
    }
    clock.frame(0, tick)
    clock.frame(17, tick)
    expect(clock.hitstop).toBe(0.045)
    for (const t of [23, 43, 61]) expect(clock.frame(t, tick).alpha).toBe(1)
    expect(ticks).toBe(1)
    expect(clock.frame(62, tick).alpha).toBe(1)
    expect(clock.hitstop).toBeCloseTo(0, 8)
    clock.frame(79, tick)
    expect(ticks).toBe(2)
  })
  it('caps tab stalls and ignores stale frame times after a pause', () => {
    const c = new FixedClock()
    let n = 0
    c.frame(0, () => n++)
    c.frame(15_000, () => n++)
    expect(n).toBe(6)
    c.reset()
    c.frame(30_000, () => n++)
    expect(n).toBe(6)
  })
})

const view = { w: 1280, h: 720, scale: 1, ratio: 1 }
describe('display isolation', () => {
  it('shows the unlocked gate above the skill bar even if aiming behind the approaching vessel', () => {
    const w = new World(),
      c = new Camera()
    const p = { x: 2010, y: 900 },
      aim = { x: 2010, y: 50 }
    c.reset(p, w.width, w.height, view)
    for (let i = 0; i < 66; i++) {
      p.y += 4
      c.tick(1 / 60, p, aim, view, w.gate)
    }
    expect(w.gate.y + w.gate.radius - c.y).toBeLessThan(view.h - 96)
  })
  it('interpolates motion across the short side of the angle discontinuity', () => {
    const w = new World(),
      m = new Motion()
    w.player.angle = Math.PI - 0.1
    m.capture(w)
    w.player.x += 10
    w.player.angle = -Math.PI + 0.1
    const pos = m.at(w.player, 0.5)
    expect(pos.x).toBe(w.player.x - 5)
    expect(pos.angle).toBeCloseTo(Math.PI)
    expect(w.player.angle).toBeLessThan(0)
  })
  it('applies a directional camera impulse without moving the ship, then settles', () => {
    const world = new World()
    const c = new Camera()
    c.reset(world.player, world.width, world.height, view)
    c.kick(Math.PI / 2, 17)
    expect(c.frame(view, 1).y).toBeCloseTo(17)
    expect(c.frame(view, 1).x).toBeCloseTo(0)
    for (let i = 0; i < 80; i++) c.tick(1 / 60, world.player, world.player, view)
    expect(c.frame(view, 1).y).toBeCloseTo(0, 3)
    expect(world.player.y).toBe(325)
  })
  it('does not leak mutable references through inspection', () => {
    const run = new Run(),
      world = run.world,
      fx = new Effects()
    const menu = {
      scene: 'playing',
      page: 'main',
      lang: 'zh',
      audio: DEFAULT_AUDIO,
      run,
      profile: loadProfile(),
      options: [],
    } as const
    const state = snapshot({
      world,
      fx,
      menu: { ...menu, options: [] },
      frame: { ...view, x: 0, y: 0 },
      cursor: { x: 695, y: 405 },
      hitstop: 0,
      eventCounts: {},
    })
    state.player.hp = 0
    state.rocks[0][0].x = -900
    state.cores[0].collected = true
    expect(world.player.hp).toBe(100)
    expect(world.rocks[0][0].x).toBe(0)
    expect(world.cores[0].collected).toBe(false)
  })
  it('bounds stacked impact particle load and clears expired burst records', () => {
    const fx = new Effects(),
      w = new World()
    for (let i = 0; i < 18; i++) fx.emit({ type: 'slam', x: 44, y: 100, angle: 1 })
    expect(fx.slamCount).toBe(18)
    expect(fx.particles.length).toBeLessThanOrEqual(680)
    for (let i = 0; i < 145; i++) fx.tick(w, 1 / 60)
    expect(fx.bursts).toHaveLength(0)
    expect(fx.flash).toBe(0)
    expect(fx.particles.length).toBeLessThan(6)
  })
})

describe('bilingual cockpit', () => {
  it('acknowledges a completed action and skips actions learned early', () => {
    const w = new World(),
      tr = new Training()
    w.tutorial.ping = w.tutorial.move = true
    tr.tick(w, 0.01)
    expect(tr.doneAt).toBeGreaterThan(0)
    tr.tick(w, 1)
    expect(tr.active).toBe('hook')
    for (let i = 0; i < 30; i++) tr.tick(w, 1)
    expect(tr.active).toBeNull()
  })
  it('pairs every card, HUD label and instruction with both localizations', () => {
    expect(Object.keys(copy.zh).sort()).toEqual(Object.keys(copy.en).sort())
    for (const name of UPGRADES) {
      const [zh, en, what, effect] = cards[name]
      expect(zh + what).toMatch(/[\u4E00-\u9FFF]/)
      expect(en + effect).not.toMatch(/[\u4E00-\u9FFF]/)
    }
    for (const row of guide) expect(row[2]).toMatch(/[A-Za-z]/)
  })
})
