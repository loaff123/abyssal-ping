import { describe, expect, it } from 'vitest'
import { FixedClock } from '../src/engine/clock'
import { Motion } from '../src/engine/interpolation'
import { Effects } from '../src/engine/effects'
import { depths, isModule, offers, presets, rating, Run, validDepth, type Report } from '../src/game/run'
import { loadProfile, recordRun } from '../src/game/profile'
import { UPGRADES, type GameInput, type UpgradeId } from '../src/game/types'
import { cards, descriptions, sites, specimens } from '../src/ui/locale'
import { upgradePath, upgradeTint } from '../src/ui/icons'

function memory() {
  let stored: string | null = null
  return {
    getItem: () => stored,
    setItem: (_key: string, value: string) => {
      stored = value
    },
  }
}

function endStage(run: Run, score = 1200) {
  const w = run.world
  w.collected = w.cores.length
  w.score += score
  w.time = 35
  w.status = w.boss ? 'victory' : 'upgrade'
}

// Drive the simulation and consume its events in the same order as the game loop.
function play(run: Run, frames: number, input: Partial<GameInput> = {}) {
  const w = run.world
  const frame = {
    moveX: 0,
    moveY: 0,
    aimX: 800,
    aimY: 366,
    pingHeld: false,
    hookHeld: false,
    dash: false,
    decoy: false,
    ...input,
  }
  for (let i = 0; i < frames; i++) {
    w.step(frame)
    for (const event of w.consumeEvents()) run.count(event)
  }
}

describe('depth checkpoints and loadouts', () => {
  it('carries every retrofit and accumulated point through all four gates into the throne', () => {
    const run = new Run()
    const route: UpgradeId[] = ['winch', 'titanium', 'siren', 'capacitor']
    for (const [i, choice] of route.entries()) {
      const w = run.world
      expect(w.depthId).toBe(i + 1)
      endStage(run, 900)
      expect(run.advance(choice)).toBe(true)
      expect(run.advance(choice)).toBe(false)
      expect(run.world.upgrades).toEqual(route.slice(0, i + 1))
      expect(run.world.score).toBe(900 * (i + 1))
      expect(run.world.player.pressure).toBe(100)
      expect(run.world.rocks).not.toBe(w.rocks)
      expect(offers(run.world.upgrades).every((id) => id !== choice)).toBe(true)
    }
    expect(run.world.boss?.phase).toBe(1)
    expect(run.world.hookRange).toBe(559)
    expect(run.world.player.maxHp).toBe(135)
    expect(run.world.player.maxDecoys).toBe(3)
    expect(run.world.chargeTime).toBeCloseTo(0.2925)
    expect(run.total.collected).toBe(14)
    expect(run.total.time).toBe(140)
    expect(run.total.score).toBe(3600)
  })
  it('restores depth entry on retry, with no duplicate score or bonus hull and no free time', () => {
    const run = new Run()
    endStage(run)
    run.world.player.hp = 57
    run.advance('titanium')
    const hp = run.world.player.hp
    expect(hp).toBe(116)
    run.world.score += 500
    run.world.collected = 1
    run.world.time = 15
    run.world.player.hp = 0
    run.retry()
    expect(run.world.depthId).toBe(2)
    expect(run.world.player.hp).toBe(hp)
    expect(run.world.upgrades).toEqual(['titanium'])
    expect(run.world.collected).toBe(0)
    expect(run.world.score).toBe(1200)
    expect(run.total).toMatchObject({ score: 1200, collected: 3, time: 50, retries: 1 })
    endStage(run)
    expect(run.advance('titanium')).toBe(false)
    expect(run.world.status).toBe('upgrade')
  })
  it.each(depths)('provides a valid D%i preset and a clean set of three choices', (id) => {
    const run = new Run('direct', id)
    expect(validDepth(id)).toBe(true)
    expect(new Set(run.world.upgrades).size).toBe(id - 1)
    expect(run.world.upgrades).toEqual(presets[id])
    const set = new Set(offers(run.world.upgrades))
    expect(set.size).toBe(3)
    for (const k of set) expect(isModule(k) && !run.world.upgrades.includes(k)).toBe(true)
  })
  it('rejects non-integral and out of range depths', () => {
    for (const n of [0, 6, Number.NaN, 1.5, Infinity]) expect(validDepth(n)).toBe(false)
  })
  it('keeps offering three distinct choices at and beyond full build, then ends an endless streak', () => {
    const run = new Run('endless')
    for (const [i, id] of UPGRADES.entries()) {
      expect(run.world.boss).toBeNull()
      expect(run.world.wave).toBe(i + 1)
      expect(run.world.enemies.length).toBe(3 + i)
      const cards = offers(run.world.upgrades)
      expect(new Set(cards).size).toBe(3)
      expect(cards.filter(isModule).length).toBe(Math.min(3, 10 - i))
      endStage(run)
      expect(run.advance(id)).toBe(true)
    }
    expect(offers(run.world.upgrades)).toEqual(['repair', 'shield', 'boost'])
    for (const choice of ['repair', 'shield', 'boost'] as const) {
      run.world.player.hp = 1
      endStage(run)
      expect(run.advance(choice)).toBe(true)
      expect(run.world.upgrades).toHaveLength(10)
      if (choice === 'repair') expect(run.world.player.hp).toBe(135)
      if (choice === 'shield') expect(run.world.player.invulnerable).toBe(8)
      if (choice === 'boost') expect(run.world.player.boost).toBe(18)
    }
    expect(run.total.score).toBe(15600)
    run.retry()
    expect(run.world.wave).toBe(1)
    expect(run.world.upgrades).toHaveLength(0)
    expect(run.total.score).toBe(0)
  })
})

describe('expedition ratings and persistent records', () => {
  const all: Report = {
    score: 5000,
    slams: 5,
    tactics: 5,
    peakCombo: 4,
    time: 100,
    par: 100,
    hull: 1,
    collected: 14,
    required: 14,
    heart: true,
    retries: 0,
  }
  it('rates time, combo, hull and retrieval and handles a boss-only route', () => {
    expect(rating(all)).toEqual({ rank: 'S', points: 100 })
    expect(rating({ ...all, slams: 0, peakCombo: 0, tactics: 0 })).toEqual({ rank: 'A', points: 80 })
    expect(rating({ ...all, hull: 0 })).toEqual({ rank: 'A', points: 75 })
    expect(rating({ ...all, collected: 0 })).toEqual({ rank: 'A', points: 75 })
    expect(rating({ ...all, required: 0, collected: 0 })).toEqual({ rank: 'S', points: 100 })
    expect(rating({ ...all, time: 300 })).toEqual({ rank: 'B', points: 70 })
    expect(rating({ ...all, time: 300, hull: 0.3, peakCombo: 0, tactics: 0, slams: 0 })).toEqual({
      rank: 'C',
      points: 33,
    })
  })
  it('records peak slam combo even after expiry and counts repaired damage in the hull rating', () => {
    const run = new Run()
    run.count({ type: 'hit', x: 10, y: 90, amount: 20, angle: 0 })
    const w = run.world
    for (const combo of [1, 2, 3, 1]) {
      const dart = w.enemies.find((e) => e.alive)!
      dart.flight = 1
      w.combat.scald(w, dart)
      expect(w.combo).toBe(combo)
      play(run, combo === 3 ? 271 : 1)
    }
    expect(run.total.tactics).toBe(4)
    expect(run.total.peakCombo).toBe(3)
    expect(run.total.slams).toBe(4)
    expect(run.total.hull).toBeCloseTo(0.93)
  })
  it('rewards a 65.25 second 14/14 counter route with three ruptures and zero SLAMs', () => {
    const run = new Run()
    for (const id of ['nova', 'thermal', 'harmonic', 'siren'] as const) {
      endStage(run)
      run.world.time = 13
      run.world.player.hp = 70
      run.advance(id)
    }
    const w = run.world,
      b = w.boss!
    play(run, 1, { aimX: b.x, aimY: b.y, pingPressed: true, pingReleased: true })
    play(run, 22)
    for (const n of b.nodes) {
      expect(n.active).toBe(true)
      b.pull(w, n)
      b.pull(w, n)
      play(run, 22)
    }
    expect(b.state).toBe('chant')
    expect(run.stage.tactics).toBe(3)
    play(run, 27, { pingHeld: true })
    play(run, 40)
    expect(b.state).toBe('stunned')
    expect(run.stage).toMatchObject({ tactics: 4, peakCombo: 4, slams: 0 })
    b.pull(w, b.heart)
    expect(w.tactics).toBe(4)
    endStage(run)
    w.time = 13.25
    w.player.hp = 70
    expect(run.total).toMatchObject({ time: 65.25, collected: 14, required: 14, retries: 0, slams: 0 })
    expect(rating(run.total).rank).toBe('S')
    expect(rating({ ...run.total, peakCombo: 0, tactics: 0 }).rank).toBe('B')
  })
  it('gives equally skilled spaced traps and fast chains full mastery without adding the two scores', () => {
    expect(rating({ ...all, slams: 0, tactics: 5, peakCombo: 1 }).points).toBe(100)
    expect(rating({ ...all, slams: 0, tactics: 4, peakCombo: 4 }).points).toBe(100)
    expect(rating({ ...all, slams: 0, tactics: 3, peakCombo: 2 }).points).toBe(92)
    expect(rating({ ...all, slams: 0, tactics: 4, peakCombo: 1, hull: 0.7 }).rank).toBe('A')
  })
  it('banks a crab tear, lure kill and live overload across gates and rolls back only a failed leg', () => {
    const run = new Run()
    endStage(run)
    run.advance('winch')
    const crab = run.world.enemies[0]
    play(run, 20, { hookHeld: true, aimX: crab.x, aimY: crab.y })
    expect(run.stage.tactics).toBe(0)
    play(run, 1, { hookHeld: true, aimX: crab.x, aimY: crab.y })
    expect(crab.armor).toBe(false)
    expect(run.stage.tactics).toBe(1)
    endStage(run)
    run.advance('siren')
    play(run, 1, { decoy: true, aimX: 646, aimY: 391 })
    play(run, 124)
    expect(run.world.enemies.filter((e) => !e.alive).map((e) => e.species)).toEqual(['angler', 'dart'])
    expect(run.stage).toMatchObject({ tactics: 2, peakCombo: 2 })
    endStage(run)
    run.advance('harmonic')
    play(run, 1)
    const cell = run.world.mines.find((m) => m.battery)!
    play(run, 1, { hookHeld: true, aimX: cell.x, aimY: cell.y })
    expect(run.stage.tactics).toBe(0)
    play(run, 1)
    expect(run.total).toMatchObject({ tactics: 4, peakCombo: 2, slams: 0 })
    run.retry()
    expect(run.stage.tactics).toBe(0)
    expect(run.total).toMatchObject({ tactics: 3, peakCombo: 2, retries: 1 })
    const passive = run.world.enemies[0]
    run.world.combat.scald(run.world, passive)
    expect(run.stage.tactics).toBe(0)
  })
  it('credits one tactic per damaging mine chain and ignores an empty blast and generic damage', () => {
    const run = new Run('direct', 5),
      w = run.world,
      b = w.boss!
    const [first, second, miss] = w.mines
    b.damage(w, 12, b)
    w.combat.explode(w, Object.assign(miss, { x: 100, y: 100 }))
    expect(run.stage.tactics).toBe(0)
    Object.assign(first, { x: b.x, y: b.y })
    Object.assign(second, { x: b.x + 20, y: b.y })
    w.combat.explode(w, first)
    expect(second.alive).toBe(false)
    expect(b.hp).toBe(784)
    expect(run.total).toMatchObject({ tactics: 1, peakCombo: 1, slams: 0 })
  })
  it('records local depth clears independently of a full campaign victory', () => {
    const store = memory(),
      p = loadProfile(store)
    const direct = new Run('direct', 5)
    expect(recordRun(p, direct, store)).toBe(false)
    endStage(direct, 5600)
    recordRun(p, direct, store)
    expect(loadProfile(store).campaign).toBeUndefined()
    const run = new Run()
    for (const id of ['nova', 'thermal', 'harmonic', 'siren'] as const) {
      endStage(run)
      expect(recordRun(p, run, store)).toBe(true)
      run.advance(id)
    }
    endStage(run)
    recordRun(p, run, store)
    const saved = loadProfile(store)
    expect(Object.keys(saved.depths)).toHaveLength(5)
    expect(saved.depths[5]?.score).toBe(5600)
    expect(saved.campaign).toEqual({ score: 6000, rank: 'A', time: 175 })
    run.world.score += 999
    run.assisted = true
    expect(recordRun(p, run, store)).toBe(false)
    expect(loadProfile(store)).toEqual(saved)
  })
  it('updates endless high scores live even when the pilot leaves before a wave ends', () => {
    const store = memory(),
      p = loadProfile(store),
      run = new Run('endless')
    run.world.score = 1234
    expect(recordRun(p, run, store)).toBe(true)
    expect(recordRun(p, run, store)).toBe(false)
    run.retry()
    expect(recordRun(p, run, store)).toBe(false)
    expect(loadProfile(store).endless).toEqual({ score: 1234, wave: 1 })
  })
  it('rejects corrupt and unsafe record fields without losing valid ones', () => {
    const store = memory()
    store.setItem('', 'not json')
    expect(loadProfile(store).depths).toEqual({})
    const good = { rank: 'A', time: 50, score: 6400 }
    store.setItem(
      '',
      JSON.stringify({
        campaign: { ...good, rank: '<script>' },
        depths: { 1: good, 2: { ...good, time: -1 } },
        endless: { score: '7', wave: 1 },
      }),
    )
    expect(loadProfile(store)).toEqual({ depths: { 1: good }, endless: { score: 0, wave: 0 } })
    const noStorage = {
      getItem() {
        throw new Error()
      },
      setItem() {
        throw new Error()
      },
    }
    const p = loadProfile(noStorage),
      run = new Run('endless')
    run.world.score = 150
    expect(recordRun(p, run, noStorage)).toBe(true)
    expect(p.endless.score).toBe(150)
  })
})

describe('M2 presentation', () => {
  it('counts 120 ms of real hitstop in slow motion, with fixed 60Hz ticks', () => {
    const clock = new FixedClock()
    let ticks = 0
    const step = (dt: number) => {
      expect(dt).toBe(1 / 60)
      ticks++
    }
    clock.frame(0, step)
    clock.freeze(0.12)
    for (let n = 1; n <= 12; n++) clock.frame(n * 10, step, 0.42)
    expect(ticks).toBe(0)
    for (let n = 13; n <= 112; n++) clock.frame(n * 10, step, 0.42)
    expect(ticks).toBe(25)
  })
  it('interpolates the spine of the Leviathan and each live eel segment', () => {
    for (const id of [4, 5] as const) {
      const w = new Run('direct', id).world,
        m = new Motion()
      const segment = id === 4 ? w.enemies[0].segments[0] : w.boss!.segments[0]
      m.capture(w)
      const start = segment.x
      segment.x += 12
      expect(m.at(segment, 0.5).x).toBeCloseTo(start + 6)
    }
  })
  it('draws luminous siphon motes into the hull and clears them', () => {
    const w = new Run().world,
      fx = new Effects(),
      p = w.player
    fx.emit({ type: 'siphon', x: p.x + 420, y: p.y, angle: 0 })
    for (let n = 0; n < 36; n++) fx.tick(w, 1 / 60)
    const motes = fx.particles.filter((pt) => pt.seeking)
    expect(motes.length).toBeGreaterThan(5)
    expect(motes.every((pt) => Math.hypot(pt.x - p.x, pt.y - p.y) < 240)).toBe(true)
    for (let n = 0; n < 36; n++) fx.tick(w, 1 / 60)
    expect(fx.particles.some((pt) => pt.seeking)).toBe(false)
  })
  it('pairs each module with its own icon, two card texts, and all six codex entries with both languages', () => {
    expect(new Set(Object.values(upgradePath)).size).toBe(10)
    for (const id of UPGRADES) {
      expect(cards[id]).toHaveLength(4)
      expect(upgradeTint[id]).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(specimens).toHaveLength(6)
    for (const [, zh, en, hint, how] of specimens) {
      expect(zh + hint).toMatch(/[一-鿿]/)
      expect(en + how).not.toMatch(/[一-鿿]/)
    }
    expect(descriptions).toHaveLength(sites.length)
    expect(sites).toHaveLength(5)
  })
})
