import type { AudioFrame } from './AudioEngine'
import { CrownTheme } from './crown'
import { gain, note, spatial, Synth, unit } from './synthesis'

// "Twilight Shelf" in D Dorian. Each row covers two bars. The glass echoes
// alternate between a rising question and a falling answer above the D pedal.
const phrases = [
  { pad: [38, 45, 53, 64], bells: [62, 69, 76, 77, 72, 69] }, // Dm9
  { pad: [43, 50, 59, 64], bells: [67, 71, 76, 81, 74, 71] }, // G6
  { pad: [41, 48, 57, 64], bells: [65, 72, 76, 79, 76, 69] }, // Fmaj9
  { pad: [40, 48, 55, 62], bells: [64, 67, 74, 76, 71, 67] }, // Cadd9/E
  { pad: [38, 45, 53, 60], bells: [62, 65, 72, 76, 74, 69] }, // Dm7
  { pad: [43, 50, 57, 59], bells: [67, 69, 74, 83, 81, 71] }, // Gadd9
  { pad: [36, 43, 52, 59], bells: [60, 67, 71, 76, 74, 67] }, // Cmaj7
  { pad: [45, 52, 55, 62], bells: [64, 69, 74, 72, 67, 64] }, // A7sus4
]
const motifs = [
  [0, 3, 4, 9, 11, 14],
  [0, 2, 5, 7, 10, 13],
  [1, 4, 6, 10, 13, 15],
  [0, 3, 5, 8, 9, 12],
]
const eighth = 30 / 68

// The final descent ends in Bb Dorian. The same bass resolves to its parallel
// major in the coda, so the falling spine chimes land inside the new chord.
const coda = [
  { pad: [38, 45, 54, 64], bells: [62, 66, 69, 76, 81, 78] }, // Dadd9
  { pad: [43, 50, 59, 66], bells: [67, 71, 74, 78, 76, 74] }, // Gmaj7
  { pad: [47, 54, 57, 62], bells: [71, 69, 66, 74, 78, 81] }, // Bm7
  { pad: [45, 52, 59, 61], bells: [73, 76, 83, 81, 76, 73] }, // Aadd9
]

/** Pure orchestration targets. Leaving the arena always clears its pursuit
 * and brass cues, even when the game keeps its last World for the results UI.
 */
export function scoreProfile(
  frame: Pick<AudioFrame, 'depthId' | 'scene' | 'bossPhase' | 'paused' | 'alert'>,
) {
  const depthId = frame.scene === 'title' ? 1 : frame.scene === 'victory' ? 5 : (frame.depthId ?? 1)
  const bossPhase = depthId === 5 && frame.scene === 'dive' ? (frame.bossPhase ?? 0) : 0
  const victory = frame.scene === 'victory' || bossPhase === 'dissolving'
  const finishing = bossPhase === 'finisher'
  const hunt = !frame.paused && frame.scene === 'dive' && !finishing && !victory ? unit(frame.alert) : 0
  const duck = frame.paused ? 0.45 : frame.scene === 'gameover' ? 0.32 : 1
  const tension = typeof bossPhase === 'number' ? [0, 0.54, 0.77, 1][bossPhase] : finishing ? 0.25 : 0
  return {
    depthId,
    transposition: 1 - depthId,
    bossPhase,
    victory,
    hunt,
    leviathan: tension * duck,
    drone: duck * (1 - 0.14 * hunt - 0.22 * tension),
    glass: duck * (1 - 0.53 * hunt) * (1 - 0.58 * tension),
  }
}

/**
 * RAF only wakes the scheduler. Onsets use the hardware clock and an integer
 * index, so a tab waking up after a long gap never replays missed notes.
 */
export class ScoreClock {
  step = 0
  constructor(private readonly origin: number) {}

  schedule(now: number, emit: (step: number, at: number) => void) {
    this.step = Math.max(this.step, Math.ceil((now - this.origin) / eighth))
    while (this.origin + this.step * eighth < now + 0.28) {
      emit(this.step, this.origin + this.step * eighth)
      this.step++
    }
  }
}

export class Score {
  private readonly faders: Record<'drone' | 'glass' | 'hunt' | 'leviathan', GainNode>
  private sends: ReturnType<Score['routes']>
  private readonly theme: CrownTheme
  private readonly clock: ScoreClock
  private readonly sub: OscillatorNode
  private readonly currents: { side: number; water: BiquadFilterNode; wave: OscillatorNode }[] = []
  private profile = scoreProfile({ scene: 'title', paused: false, alert: 0 })
  private firstStep: number | null = 0

  constructor(
    private readonly synth: Synth,
    music: AudioNode,
  ) {
    this.faders = { drone: gain(music), glass: gain(music), hunt: gain(music, 0), leviathan: gain(music, 0) }
    this.sends = this.routes()
    this.theme = new CrownTheme(synth, eighth)
    const start = synth.ctx.currentTime + 0.03
    this.clock = new ScoreClock(start)

    // Constant pressure bed with a six-second beating pair, independent of
    // chord changes, and broad stereo current below the melodic registers.
    const ocean = gain(this.faders.drone, 0)
    ocean.gain.linearRampToValueAtTime(1, start + 1.35)
    this.sub = synth.oscillator(gain(ocean, 0.045), start, note(26), 'sine')
    for (const side of [-1, 1]) {
      const out = spatial(ocean, side * 0.64)
      const water = synth.water(gain(out, 0.116), start, 'lowpass', 350 + side * 100, 1.4)
      const wave = synth.oscillator(gain(out, 0.017), start, note(45) + side * 0.083, 'sine')
      this.currents.push({ side, wave, water })
    }
    this.clock.schedule(start, this.arrange)
  }

  private routes() {
    return {
      pad: gain(this.faders.drone),
      glass: gain(this.faders.glass),
      hunt: gain(this.faders.hunt),
      crown: gain(this.faders.leviathan),
    }
  }

  get status() {
    const profile = this.profile
    return {
      depthId: profile.depthId,
      transposition: profile.transposition,
      bossPhase: profile.bossPhase,
      victory: profile.victory,
      drone: this.faders.drone.gain.value,
      glass: this.faders.glass.gain.value,
      hunt: this.faders.hunt.gain.value,
      huntTarget: profile.hunt,
      leviathan: this.faders.leviathan.gain.value,
      leviathanTarget: profile.leviathan,
      scheduledSteps: this.clock.step,
    }
  }

  update(frame: AudioFrame) {
    const now = this.synth.ctx.currentTime
    const next = scoreProfile(frame)
    const old = this.profile
    if (next.depthId !== old.depthId || next.victory !== old.victory) {
      // Fade the old generation, including notes already queued by lookahead.
      // The current glides to the next key while the transport keeps its beat.
      for (const send of Object.values(this.sends)) send.gain.setTargetAtTime(0, now, 0.16)
      this.sends = this.routes()
      this.firstStep = null
      this.sub.frequency.setTargetAtTime(note(26 + next.transposition), now, 0.12)
      for (const { side, wave, water } of this.currents) {
        wave.frequency.setTargetAtTime(note(45 + next.transposition) + side * 0.083, now, 0.12)
        water.frequency.setTargetAtTime(350 + 100 * side + 22 * next.transposition, now, 0.45)
      }
    }
    // Four time constants bring the hunt within 2% of its target in 1.2 s.
    for (const stem of ['drone', 'glass', 'hunt', 'leviathan'] as const) {
      if (next[stem] !== old[stem]) this.faders[stem].gain.setTargetAtTime(next[stem], now, 0.3)
    }
    this.profile = next
    this.clock.schedule(now, this.arrange)
    return next.transposition
  }

  private arrange = (clockStep: number, t: number) => {
    // A key change after a throttled tab still starts on the first chord,
    // regardless of how many old beats the clock had to skip.
    this.firstStep ??= clockStep
    const step = clockStep - this.firstStep
    const { victory, transposition, depthId, bossPhase } = this.profile
    const { pad, glass, hunt, crown } = this.sends
    const phrase = Math.floor(step / 16)
    const chords = victory ? coda : phrases
    const line = chords[phrase % chords.length]
    const pulse = step % 16
    const s = this.synth
    if (bossPhase && !victory) this.theme.play(crown, t, pulse, line.pad, transposition, bossPhase)
    if (pulse === 0) {
      // A stereo bow and detuned harmonic share the same slow, overlapping swell.
      line.pad.forEach((pitch, i) => {
        const env = gain(spatial(pad, [0, 0.12, -0.46, 0.62][i]), 0)
        const end = t + 16 * eighth + 2.5
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime([0.115, 0.058, 0.044, 0.031][i], t + 1.8 + 0.21 * i)
        env.gain.linearRampToValueAtTime([0.095, 0.046, 0.037, 0.022][i], t + 16 * eighth)
        env.gain.linearRampToValueAtTime(0, end)
        const hz = note(pitch + transposition)
        s.oscillator(env, t, hz, 'sine', end)
        s.oscillator(gain(env, 0.17), t, hz * (i % 2 ? 1.996 : 2.005), 'triangle', end)
      })
    }

    const motif = victory ? 0 : (phrase + Math.floor(phrase / 8) + depthId - 1) % motifs.length
    const index = motifs[motif].indexOf(pulse)
    if (index >= 0) {
      const pan = [-0.45, 0.07, 0.51, -0.19, 0.37, -0.54][index]
      const hz = note(line.bells[index] + transposition)
      const level = [0.079, 0.057, 0.064, 0.043, 0.052, 0.037][index]
      const at = t + (pulse % 2 ? 0.024 : 0)
      s.glass(spatial(glass, pan), at, hz, level, victory ? 4.2 : 2.7)
      s.tone(spatial(glass, -pan), at + eighth * 1.5, hz * 0.998, level * 0.26, 2.1, hz, 0.034)
    }
    if (victory) return

    // Keep the pulse on the same transport under the fader. A newly alerted
    // school can fade in halfway through a beat without a tempo reset.
    if (pulse % 2 === 0) {
      const bass = note((pulse === 14 ? 33 : line.pad[0]) + transposition)
      const accent = pulse % 4 === 0 ? 1 : 0.81
      const reply = t + (pulse % 4 === 0 ? 0.194 : 0.169)
      s.tone(hunt, t, 107, 0.244 * accent, 0.34, 38, 0.008)
      s.tone(hunt, reply, 96, 0.196 * accent, 0.29, 47, 0.009, 'triangle')
      s.tone(hunt, t + 0.042, bass, 0.106, 0.67, bass, 0.026, 'triangle')
      s.hiss(hunt, t, 480, 112, 0.22, 0.26, 0.006)
      s.hiss(hunt, reply, 225, 87, 0.28 * accent, 0.18, 0.008)
    } else if (pulse % 4 === 3) {
      const side = pulse % 8 === 3 ? 1 : -1
      s.hiss(spatial(hunt, side * 0.45), t, 720, 2200 + 490 * side, 0.051, 0.32, 0.066)
      if (pulse === 15) s.hiss(spatial(hunt, 0.35), t + 0.21, 1380, 425, 0.106, 0.19, 0.023)
    }
  }
}
