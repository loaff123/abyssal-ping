import { describe, expect, it } from 'vitest'
import { AudioEngine } from '../src/audio/AudioEngine'
import type { AudioFrame } from '../src/audio/AudioEngine'
import { deepCues } from '../src/audio/deep'
import { echoReturn } from '../src/audio/foley'
import { ScoreClock, scoreProfile } from '../src/audio/score'
import { impulseChannel, limiterHeadroom, safetyCurve } from '../src/audio/synthesis'

describe('hydrophone and output bus', () => {
  it('keeps the context locked before input and never exposes live settings', () => {
    const engine = new AudioEngine()
    engine.setSettings({ master: 2, music: 0.4, sfx: -1, muted: true })
    engine.play({ type: 'hover' })
    const before = engine.getStatus()
    expect(before.state).toBe('locked')
    expect(before.activeSources).toBe(0)
    expect(before.events).toEqual({})
    expect(before.stems).toMatchObject({ leviathan: 0, hunt: 0, victory: false })
    before.settings.music = 1
    expect(engine.getStatus().settings).toEqual({ master: 1, music: 0.4, sfx: 0, muted: true })
    engine.dispose()
  })

  it('delays, darkens and attenuates echoes with distance, retaining a distinct material key', () => {
    const near = echoReturn('core', 0)
    const far = echoReturn('core', 1)
    expect(near.delay).toBeCloseTo(0.06)
    expect(echoReturn('rock', 0.5).delay).toBeCloseTo(0.14)
    expect(far.delay).toBeCloseTo(0.22)
    expect(far.hz).toBeLessThan(near.hz)
    expect(far.level).toBeLessThan(near.level)
    expect(echoReturn('core', 5)).toEqual(far)
    const materials = [
      'rock',
      'core',
      'enemy',
      'mine',
      'crystal',
      'anchor',
      'medusa',
      'node',
      'heart',
      'boss',
    ] as const
    expect(new Set(materials.map((t) => echoReturn(t, 0.5).hz)).size).toBe(materials.length)
    for (const target of materials) {
      expect(echoReturn(target, 0).level).toBeGreaterThan(echoReturn(target, 1).level)
      expect(echoReturn(target, 1).hz).toBeGreaterThan(100)
    }
  })

  it.each([44100, 48000, 96000])('builds a diffuse, darkening 2.4 second stereo tank at %i Hz', (rate) => {
    const left = impulseChannel(rate, 0),
      right = impulseChannel(rate, 1)
    expect(left.length).toBe(2.4 * rate)
    expect(left.findIndex((x) => x !== 0)).toBe(Math.round(0.012 * rate))
    let a = 0,
      b = 0,
      cross = 0
    const energy = [0, 0],
      high = [0, 0]
    for (let i = 1; i < left.length; i++) {
      a += left[i] ** 2
      b += right[i] ** 2
      cross += left[i] * right[i]
      if ((i > 0.1 * rate && i < 0.4 * rate) || i > 2.1 * rate) {
        const k = Number(i > 2.1 * rate)
        energy[k] += left[i] ** 2
        high[k] += (left[i] - left[i - 1]) ** 2
      }
    }
    expect(a).toBeCloseTo(1, 1)
    expect(b).toBeCloseTo(1, 1)
    expect(Math.abs(cross)).toBeLessThan(0.1)
    expect(energy[1] / energy[0]).toBeLessThan(0.0001)
    expect(high[1] / energy[1]).toBeLessThan(high[0] / energy[0])
  })

  it('leaves ordinary levels untouched and smoothly bounds the largest transients', () => {
    const curve = safetyCurve()
    expect(curve[0]).toBeCloseTo(-0.9)
    expect(curve[curve.length - 1]).toBeCloseTo(0.9)
    expect(curve[2048]).toBe(0)
    expect(curve[3072]).toBe(0.5)
    expect(curve.every((x, i) => !i || x >= curve[i - 1])).toBe(true)
    expect(curve.every((x, i) => x === -curve[curve.length - i - 1])).toBe(true)
  })

  it('preserves dry gain through the shaper input pad and rounds peaks above digital full scale', () => {
    const curve = safetyCurve(limiterHeadroom)
    expect(curve.every((x, i) => !i || x >= curve[i - 1])).toBe(true)
    expect(curve.every((x) => Math.abs(x) < 0.901)).toBe(true)
    const sample = (level: number) => curve[Math.round(2048 * (1 + level / limiterHeadroom))]
    expect(sample(0.61)).toBeCloseTo(0.61, 2)
    expect(sample(1.08)).toBeGreaterThan(sample(1))
    expect(sample(1.8)).toBeLessThanOrEqual(0.9)
    expect(sample(1.8)).toBeGreaterThan(sample(1.08))
  })

  it('assigns separate instruments to every new creature, hazard, mod and boss action', () => {
    const cues = [
      'harmonic',
      'ricochet',
      'siphon',
      'capacitor',
      'refract',
      'heal',
      'block',
      'armorBreak',
      'crabPulse',
      'ventWarning',
      'eruption',
      'growl',
      'sirenLight',
      'arc',
      'overload',
      'whale',
      'roar',
      'chant',
      'shock',
      'interrupt',
      'nodeBreak',
      'bossHit',
      'finisher',
      'heartRip',
      'dissolve',
      'victory',
    ]
    expect(Object.keys(deepCues).sort()).toEqual(cues.sort())
    expect(new Set(Object.values(deepCues)).size).toBe(cues.length)
  })
})

describe('music transport', () => {
  const dive = { scene: 'dive', depthId: 5, bossPhase: 3, alert: 1, paused: false } as const

  it('steps down a semitone at each depth and reserves the fourth stem for a live boss', () => {
    const profiles = ([1, 2, 3, 4, 5] as const).map((depthId) => scoreProfile({ ...dive, depthId }))
    expect(profiles.map((p) => p.transposition)).toEqual([0, -1, -2, -3, -4])
    expect(profiles.map((p) => p.leviathan)).toEqual([0, 0, 0, 0, 1])
    expect(scoreProfile({ ...dive, bossPhase: 0 }).leviathan).toBe(0)
    expect(scoreProfile({ ...dive, scene: 'title' }).depthId).toBe(1)
  })

  it('adds a new layer of tension per phase, then clears the chase for the extraction and coda', () => {
    const phase = (bossPhase: AudioFrame['bossPhase']) => scoreProfile({ ...dive, bossPhase })
    expect(phase(1).leviathan).toBeGreaterThan(0)
    expect(phase(1).leviathan).toBeLessThan(phase(2).leviathan)
    expect(phase(2).leviathan).toBeLessThan(phase(3).leviathan)
    expect(phase(3).hunt).toBe(1)
    expect(phase('finisher').hunt).toBe(0)
    expect(phase('finisher').leviathan).toBeLessThan(phase(1).leviathan)
    const coda = phase('dissolving')
    expect(coda).toMatchObject({ victory: true, hunt: 0, leviathan: 0 })
    expect(scoreProfile({ ...dive, scene: 'victory' })).toEqual({ ...coda, bossPhase: 0 })
    expect(coda.glass).toBeGreaterThan(phase(3).glass)
  })

  it('ducks a paused arena, and never carries the threatening mix into a noncombat scene', () => {
    const pause = scoreProfile({ ...dive, paused: true })
    expect(pause.bossPhase).toBe(3)
    expect(pause.hunt).toBe(0)
    expect(pause.leviathan).toBeLessThan(0.5)
    expect(pause.drone).toBeGreaterThan(0)
    for (const scene of ['title', 'upgrade', 'complete', 'gameover'] as const) {
      expect(scoreProfile({ ...dive, scene })).toMatchObject({ victory: false, hunt: 0, leviathan: 0 })
    }
  })

  it('schedules notes once on the audio clock even under uneven render frames', () => {
    const clock = new ScoreClock(0.03)
    const onsets: number[] = []
    const capture = (index: number, t: number) => {
      expect(index).toBe(onsets.length)
      onsets.push(t)
    }
    for (let frame = 0; frame < 720; frame++) {
      if (frame % 5 !== 0) clock.schedule(frame / 60, capture)
    }
    expect(onsets).toHaveLength(28)
    expect(onsets[16] - onsets[0]).toBeCloseTo((8 * 60) / 68, 9)
  })

  it('skips a background tab gap without dumping stale events onto the output', () => {
    const clock = new ScoreClock(0.03)
    const events: number[] = []
    clock.schedule(0, (_, t) => events.push(t))
    clock.schedule(60, (_, t) => events.push(t))
    clock.schedule(60.18, (_, t) => events.push(t))
    expect(events).toHaveLength(2)
    expect(events[1]).toBeGreaterThanOrEqual(60)
    expect(events[1]).toBeLessThan(60.46)
  })
})
