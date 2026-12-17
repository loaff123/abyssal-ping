import type { AudioFrame } from './AudioEngine'
import { gain, note, spatial, Synth } from './synthesis'

/**
 * "The Crown" is a rising third, a step back, then a high answer. Each entry
 * uses the pitches of the current chord, so the motif can surface mid-bar.
 * The second phase adds the horn's reply; the third doubles the bow strokes.
 */
export class CrownTheme {
  private readonly brass: PeriodicWave
  private readonly cello: PeriodicWave

  constructor(
    private readonly synth: Synth,
    private readonly eighth: number,
  ) {
    // Odd/even partials weighted toward the first and third for the bow and
    // a strong, broad upper-mid formant for the horn when its filter opens.
    const wave = (partials: number[]) =>
      synth.ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials))
    this.cello = wave([0, 1, 0.42, 0.67, 0.25, 0.3, 0.17, 0.12, 0.07, 0.09, 0.04, 0.025])
    this.brass = wave([0, 0.78, 0.88, 0.84, 0.72, 0.54, 0.52, 0.4, 0.33, 0.2, 0.12, 0.06])
  }

  play(
    bus: AudioNode,
    t: number,
    pulse: number,
    chord: number[],
    shift: number,
    phase: AudioFrame['bossPhase'],
  ) {
    const root = chord[0] + shift
    if (phase === 'finisher') {
      if (pulse % 4 === 0) this.synth.glass(bus, t, note(root + 24), 0.17, 1.96)
      return
    }
    if (!phase || phase === 'dissolving') return

    if (pulse % 4 === 0) {
      const pitch = [chord[0] + 12, chord[2], chord[1], chord[3]][pulse / 4] + shift
      this.swell(bus, t, pitch, 4.45, 0.21, -0.27, 'cello')
    }
    if (pulse === 0 || pulse === 8) {
      this.swell(bus, t, root, 8.6, 0.24, 0.08, 'brass')
    }
    if (phase > 1 && (pulse === 6 || pulse === 12)) {
      const reply = (pulse === 6 ? chord[1] + 12 : chord[2]) + shift
      this.swell(bus, t, reply, pulse === 6 ? 5.8 : 3.9, 0.16, 0.36, 'brass')
    }
    if (phase === 3 && pulse % 2 === 0) {
      const accent = pulse % 4 === 0
      const pitch = accent ? root + 12 : chord[1] + shift
      this.swell(bus, t, pitch, 1.42, accent ? 0.18 : 0.125, 0.18, 'cello')
    }
  }

  private swell(
    bus: AudioNode,
    at: number,
    pitch: number,
    beats: number,
    peak: number,
    pan: number,
    instrument: 'cello' | 'brass',
  ) {
    const s = this.synth
    const length = beats * this.eighth
    const end = at + length
    const horn = instrument === 'brass'
    const attack = at + length * (horn ? 0.46 : 0.13)
    const env = gain(spatial(bus, pan), 0)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(peak, attack)
    env.gain.linearRampToValueAtTime(peak * 0.74, at + length * 0.76)
    env.gain.linearRampToValueAtTime(0, end)
    const bell = s.ctx.createBiquadFilter()
    bell.type = 'lowpass'
    bell.Q.value = horn ? 2.1 : 0.4
    bell.frequency.setValueAtTime(horn ? 204 : 520, at)
    bell.frequency.exponentialRampToValueAtTime(horn ? 910 : 1440, attack)
    bell.frequency.exponentialRampToValueAtTime(horn ? 190 : 420, end)
    bell.connect(env)
    const hz = note(pitch)
    const voice = s.oscillator(bell, at, hz, 'sine', end)
    voice.setPeriodicWave(this[instrument])
    voice.frequency.setValueAtTime(hz * (horn ? 0.968 : 0.985), at)
    voice.frequency.exponentialRampToValueAtTime(hz, at + (horn ? 0.24 : 0.08))
    const vibrato = s.ctx.createGain()
    vibrato.gain.setValueAtTime(0, at)
    vibrato.gain.linearRampToValueAtTime(horn ? 5 : 15, attack)
    vibrato.connect(voice.detune)
    s.oscillator(vibrato, at, horn ? 3.6 : 5.2, 'sine', end)
    s.hiss(env, at, horn ? 460 : 1840, 240, horn ? 0.18 : 0.42, Math.min(length, 0.75), 0.06)
  }
}
