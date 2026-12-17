import type { AudioFrame, SoundEvent } from './AudioEngine'
import { deepCues } from './deep'
import { gain, note, spatial, Synth, unit } from './synthesis'

export function echoReturn(target: SoundEvent['target'] = 'rock', distance = 0) {
  const d = unit(distance)
  const pitch = {
    rock: 739,
    core: 1175,
    enemy: 392,
    mine: 296,
    crystal: 1319,
    anchor: 880,
    medusa: 988,
    node: 698,
    heart: 932,
    boss: 233,
  }
  const strength = {
    rock: 0.89,
    core: 1,
    enemy: 0.8,
    mine: 0.67,
    crystal: 0.51,
    anchor: 0.63,
    medusa: 0.69,
    node: 0.88,
    heart: 1,
    boss: 1.05,
  }
  return {
    delay: 0.06 + d * 0.16,
    hz: pitch[target] * (1 - d * 0.14),
    level: 0.146 * strength[target] * (1 - 0.66 * d),
  }
}

const cooldowns: Partial<Record<SoundEvent['type'], number>> = {
  hover: 0.048,
  alarm: 0.8,
  alert: 0.39,
  attack: 0.065,
  explosion: 0.045,
  crystal: 0.041,
  pulse: 0.06,
  harmonic: 0.08,
  ricochet: 0.08,
  refract: 0.09,
  arc: 0.12,
  overload: 0.055,
  growl: 0.24,
  sirenLight: 0.9,
  bossHit: 0.051,
}

export class Foley {
  private readonly wake: GainNode
  private readonly water: BiquadFilterNode
  private readonly motor: OscillatorNode
  private readonly charge: GainNode
  private readonly capacitor: OscillatorNode
  private readonly overtone: OscillatorNode
  private readonly cable: GainNode
  private readonly string: OscillatorNode
  private readonly ring: OscillatorNode
  private readonly friction: BiquadFilterNode
  private nextBubble = 0
  private readonly last = new Map<string, number>()
  private speed = 0
  private thrust = 0
  private resonance = 0
  private tension = 0
  private chant?: GainNode
  private shift = 0

  constructor(
    private readonly synth: Synth,
    private readonly bus: AudioNode,
  ) {
    const t = synth.ctx.currentTime
    this.wake = gain(bus, 0)
    this.water = synth.water(this.wake, t, 'lowpass', 175, 1.1)
    this.motor = synth.oscillator(gain(this.wake, 0.185), t, 61, 'triangle')
    const swell = synth.ctx.createGain()
    swell.gain.value = 84
    swell.connect(this.water.frequency)
    synth.oscillator(swell, t, 0.73, 'sine')

    this.charge = gain(bus, 0)
    this.capacitor = synth.oscillator(this.charge, t, 73, 'sine')
    this.overtone = synth.oscillator(gain(this.charge, 0.43), t, 151, 'sine')
    synth.water(gain(this.charge, 0.72), t, 'bandpass', 912, 3.8)

    this.cable = gain(bus, 0)
    this.string = synth.oscillator(this.cable, t, 96, 'triangle')
    this.ring = synth.oscillator(gain(this.cable, 0.29), t, 389, 'sine')
    this.friction = synth.water(gain(this.cable, 1.85), t, 'bandpass', 490, 2.2)
    const vibrato = synth.ctx.createGain()
    vibrato.gain.value = 16
    vibrato.connect(this.string.detune)
    vibrato.connect(this.ring.detune)
    synth.oscillator(vibrato, t, 7.4, 'sine')
  }

  update(frame: AudioFrame, transposition: number) {
    // Musical rewards follow the local key. Sonar, pingers and danger cues
    // keep their fixed acoustic signatures across the entire descent.
    this.shift = transposition
    const now = this.synth.ctx.currentTime
    if (frame.scene !== 'dive' || frame.depthId !== 5 || frame.bossPhase !== 2) this.stopChant(now)
    const live = !frame.paused && frame.scene === 'dive'
    const speed = live ? unit(frame.speed) : 0
    const thrust = live ? unit(frame.thrust) : 0
    const charge = live ? unit(frame.charge) : 0
    const tension = live ? unit(frame.tension) : 0
    if (speed !== this.speed || thrust !== this.thrust) {
      // A short wash on engagement, then leave room for the ranged returns.
      if (thrust > 0.5 && this.thrust <= 0.5) {
        this.synth.hiss(this.bus, now, 174, 984, 0.19, 0.56, 0.093)
        this.synth.bubbles(this.bus, now, 3, 0.19, 0.046)
      }
      this.wake.gain.setTargetAtTime(0.093 * thrust + 0.019 * speed, now, 0.09)
      this.water.frequency.setTargetAtTime(175 + 565 * speed, now, 0.08)
      this.motor.frequency.setTargetAtTime(61 + 46 * speed, now, 0.097)
      this.speed = speed
      this.thrust = thrust
    }
    if (thrust > 0.1 && now >= this.nextBubble) {
      this.synth.bubbles(spatial(this.bus, this.synth.random() - 0.5), now, 2, 0.085, 0.029 * thrust)
      this.nextBubble = now + 0.31 - 0.2 * speed + this.synth.random() * 0.12
    }
    if (charge !== this.resonance) {
      const hz = 73.42 * 2 ** (charge * 2)
      this.charge.gain.cancelScheduledValues(now)
      this.charge.gain.setTargetAtTime(0.095 * charge, now, 0.021)
      if (charge >= 1) {
        this.charge.gain.setTargetAtTime(0.027, now + 0.1, 0.16)
        this.synth.tone(this.bus, now, 882, 0.056, 0.32, 880, 0.027)
      }
      this.capacitor.frequency.setTargetAtTime(hz, now, 0.023)
      this.overtone.frequency.setTargetAtTime(hz * 2 + 3.8, now, 0.022)
      this.resonance = charge
    }
    if (tension !== this.tension) {
      const hz = 96 + 196 * tension
      this.cable.gain.setTargetAtTime(0.041 * Math.sqrt(tension), now, 0.028)
      this.friction.frequency.setTargetAtTime(490 + 1030 * tension, now, 0.045)
      this.string.frequency.setTargetAtTime(hz, now, 0.036)
      this.ring.frequency.setTargetAtTime(4.05 * hz, now, 0.045)
      this.tension = tension
    }
  }

  private stopChant(now: number) {
    this.chant?.gain.setTargetAtTime(0, now, 0.011)
    this.chant = undefined
  }

  /** A broad scan can hit two dozen objects in a second. Favour the nearest
   * contact of each material per side, retaining more detail on narrow scans.
   */
  play(event: SoundEvent) {
    const s = this.synth
    const now = s.ctx.currentTime
    const pan = event.pan ?? 0
    const vent = event.type === 'ventWarning' || event.type === 'eruption'
    const key =
      event.type === 'echo' || vent ? [event.type, event.target, Math.sign(pan)].join('-') : event.type
    const previous = this.last.get(key) ?? -Infinity
    if (event.type === 'echo') {
      const over = this.last.get('over') ?? -Infinity
      const ping = this.last.get('ping') ?? -Infinity
      const hold = over > ping ? 1.1 : 0.22
      if (previous >= Math.max(over, ping) && now - previous < hold) return false
    } else if (now - previous < (cooldowns[event.type] ?? 0.011)) return false
    this.last.set(key, now)
    const t = now + 0.004
    const d = unit(event.distance ?? 0)
    const channel = spatial(this.bus, event.type === 'heartRip' ? pan * 0.3 : pan)
    // Several vents may cycle on the same map. The far rim should not cover a
    // nearby vent's accelerating warning or the leviathan's quietest call.
    const falloff = vent ? 0.026 + 0.974 * (1 - d) ** 1.45 : 1 - 0.62 * d
    const out = d && event.type !== 'echo' ? gain(channel, falloff) : channel
    switch (event.type) {
      case 'ping':
        s.tone(out, t, 905, 0.22, 1.19, 874)
        s.tone(out, t, 1812, 0.078, 0.64, 1755)
        s.tone(out, t, 2450, 0.038, 0.19, 2180)
        s.tone(out, t, 444, 0.095, 0.48, 437)
        s.hiss(out, t, 1870, 640, 0.106, 0.087)
        break
      case 'over':
        s.tone(out, t, 136, 0.45, 1.03, 39, 0.009)
        s.tone(out, t, 588, 0.23, 1.64, 578)
        s.hiss(out, t, 1830, 109, 0.39, 1.34, 0.027)
        for (const side of [-1, 1]) {
          const rim = spatial(this.bus, 0.84 * side)
          s.tone(rim, t + 0.031, 1175 + 2 * side, 0.1, 1.43, 1156 + 2 * side)
          s.hiss(rim, t + 0.045, 228, 3160, 0.23, 0.87, 0.15)
        }
        break
      case 'echo': {
        const { delay, hz, level } = echoReturn(event.target, d)
        const at = t + delay
        if (
          event.target === 'core' ||
          event.target === 'crystal' ||
          event.target === 'medusa' ||
          event.target === 'node' ||
          event.target === 'heart'
        ) {
          s.glass(out, at, hz, level, 1.23)
          s.tone(out, at + 0.055, hz * 1.5, level * 0.43, 0.94)
        } else {
          s.tone(out, at, hz, level, 0.81, hz * 0.99, 0.012)
          if (event.target === 'enemy' || event.target === 'mine' || event.target === 'boss') {
            s.tone(out, at + 0.017, hz * 1.061, level * 0.68, 0.52, hz * 1.092)
            s.hiss(out, at, 960, 360, 0.091, 0.32)
          } else {
            s.tone(out, at, hz * (event.target === 'anchor' ? 1.5 : 2.003), level * 0.36, 0.44)
          }
        }
        break
      }
      case 'fire':
        s.tone(out, t, 211, 0.28, 0.23, 58, 0.002, 'triangle')
        s.hiss(out, t, 2750, 390, 0.41, 0.34)
        s.tone(out, t + 0.013, 1080, 0.086, 0.19, 313)
        for (let i = 0; i < 4; i++) {
          s.hiss(out, t + 0.033 + 0.026 * i, 3780 - 321 * i, 1230, 0.174 - i * 0.02, 0.047, 0.001)
        }
        break
      case 'latch':
        s.hiss(out, t, 3420, 920, 0.38, 0.094, 0.001)
        s.tone(out, t, 1710, 0.11, 0.149, 1590, 0.001)
        s.tone(out, t + 0.026, 595, 0.17, 0.183, 520, 0.002, 'triangle')
        s.tone(out, t + 0.027, 218, 0.19, 0.28, 123)
        break
      case 'whip':
        s.hiss(out, t, 270, 3060, 0.42, 0.22, 0.044)
        s.hiss(out, t + 0.044, 3150, 154, 0.3, 0.42)
        s.tone(out, t, 525, 0.095, 0.23, 79, 0.035)
        s.bubbles(out, t + 0.048, 4, 0.17, 0.052)
        break
      case 'slam': {
        s.tone(out, t, 60, 0.61, 0.86, 29, 0.005)
        s.tone(out, t, 156, 0.34, 0.35, 74, 0.003, 'triangle')
        s.hiss(out, t, 4210, 650, 0.48, 0.18, 0.001)
        s.hiss(out, t + 0.021, 732, 130, 0.55, 0.83)
        s.bubbles(out, t + 0.067, 6, 0.31, 0.076)
        const combo = Math.max(1, Math.floor(event.combo ?? 1))
        const scale = [62, 65, 67, 69, 72, 74, 77, 79, 81]
        for (let i = 0; i < Math.min(combo, 4); i++) {
          const pitch = scale[Math.min(combo - 1 + i, scale.length - 1)]
          s.glass(out, t + 0.073 + i * 0.059, note(pitch + this.shift), 0.144 / (1 + 0.4 * i), 1.07)
        }
        break
      }
      case 'dash':
        s.hiss(out, t, 2500, 6100, 0.17, 0.126, 0.002, 'highpass')
        s.hiss(out, t, 445, 2030, 0.4, 0.37, 0.052)
        s.tone(out, t + 0.012, 204, 0.275, 0.3, 45)
        s.bubbles(out, t + 0.044, 8, 0.23, 0.094)
        break
      case 'throw':
        s.tone(out, t, 124, 0.32, 0.31, 69)
        s.hiss(out, t, 832, 241, 0.32, 0.37)
        s.bubbles(out, t + 0.02, 4, 0.113, 0.106)
        break
      case 'pulse':
        s.tone(out, t, 1318.5, 0.13, 0.28, 1280)
        s.tone(out, t + 0.078, 989, 0.095, 0.47)
        s.hiss(out, t, 1210, 410, 0.09, 0.16)
        break
      case 'core':
      case 'upgrade': {
        const chord = event.type === 'core' ? [62, 65, 69, 72] : [50, 57, 64, 71, 74]
        chord.forEach((pitch, i) =>
          s.glass(out, t + 0.105 * i, note(pitch + this.shift), 0.19 - 0.017 * i, 2.37),
        )
        s.hiss(out, t, 414, 3285, 0.17, 1.11, 0.32)
        s.tone(out, t, note(38 + this.shift), 0.16, 1.74, note(38 + this.shift), 0.06)
        break
      }
      case 'gate':
      case 'launch': {
        const gate = event.type === 'gate'
        const length = gate ? 1.82 : 0.86
        s.hiss(out, t, 452, 93, 0.54, length, 0.067)
        s.hiss(out, t + 0.096, 180, 1180, 0.32, length, length * 0.36)
        s.tone(out, t + 0.032, gate ? 62 : 157, 0.24, length, gate ? 121 : 62, 0.06, 'triangle')
        for (const at of [t, t + 0.093, t + 0.68 * length]) {
          s.tone(out, at, 151, 0.237, 0.35, 43)
          s.hiss(out, at, 1970, 332, 0.26, 0.17)
        }
        break
      }
      case 'hit':
        s.tone(out, t, 271, 0.32, 0.32, 75, 0.001, 'triangle')
        s.tone(out, t, 824, 0.15, 0.29, 779)
        s.hiss(out, t, 2370, 81, 0.45, 0.43)
        s.hiss(out, t + 0.032, 660, 97, 0.37, 0.79)
        break
      case 'explosion':
        s.tone(out, t, 117, 0.56, 1.028, 31)
        s.hiss(out, t, 3200, 210, 0.55, 0.47)
        s.hiss(out, t, 537, 95, 0.59, 1.38, 0.026, 'lowpass', 3)
        s.bubbles(out, t + 0.15, 6, 0.41, 0.088)
        break
      case 'thermal':
        s.hiss(out, t, 217, 2410, 0.41, 0.65, 0.12)
        s.hiss(out, t + 0.09, 3410, 520, 0.25, 0.67)
        s.bubbles(out, t, 7, 0.44, 0.069)
        break
      case 'nova':
        s.tone(out, t, 87, 0.29, 0.64, 38)
        s.hiss(out, t, 151, 839, 0.43, 0.52, 0.08)
        s.tone(out, t + 0.024, 441, 0.093, 0.72, 220)
        break
      case 'siren':
        s.tone(out, t, 989, 0.156, 1.08, 496)
        s.tone(out, t + 0.031, 1318, 0.12, 0.97, 659)
        s.hiss(out, t, 1140, 120, 0.32, 0.85, 0.06)
        break
      case 'titanium':
        s.tone(out, t, 537, 0.162, 0.65, 588)
        s.tone(out, t, 1103, 0.122, 0.67, 1178)
        s.hiss(out, t, 186, 1290, 0.22, 0.41, 0.046)
        break
      case 'alert':
        s.tone(out, t, 270, 0.15, 0.51, 590, 0.037, 'triangle')
        s.tone(out, t + 0.018, 415, 0.09, 0.49, 879, 0.05)
        s.hiss(out, t, 340, 1790, 0.18, 0.37, 0.057)
        break
      case 'attack':
        s.hiss(out, t, 1890, 165, 0.39, 0.42, 0.019)
        s.tone(out, t, 421, 0.17, 0.41, 85, 0.023, 'triangle')
        break
      case 'alarm':
        for (const at of [t, t + 0.26]) {
          s.tone(out, at, 370, 0.14, 0.34, 363, 0.027)
          s.tone(out, at, 733, 0.066, 0.26, 724, 0.031)
        }
        break
      case 'crystal':
        for (let i = 0; i < 4; i++)
          s.glass(out, t + i * 0.026, note([86, 81, 89, 84][i] + this.shift), 0.065, 0.69)
        s.hiss(out, t, 4800, 1482, 0.21, 0.211)
        break
      case 'defeat': {
        s.hiss(out, t, 730, 75, 0.54, 2.32, 0.05)
        s.tone(out, t, 115, 0.41, 1.86, 31)
        const fall = [65, 62, 57, 50]
        fall.forEach((pitch, i) => s.glass(out, t + 0.216 * i, note(pitch + this.shift), 0.126, 2.2))
        break
      }
      case 'hover':
        s.tone(out, t, 1260, 0.041, 0.085, 1175)
        s.hiss(out, t, 2520, 730, 0.081, 0.056, 0.001)
        break
      case 'click':
        s.hiss(out, t, 2130, 642, 0.22, 0.084, 0.001)
        s.tone(out, t, 330, 0.112, 0.093, 187)
        s.tone(out, t + 0.018, 904, 0.079, 0.165, 880)
        break
      case 'chant':
        this.stopChant(now)
        this.chant = gain(out)
        deepCues.chant(s, this.chant, t)
        break
      default:
        if (event.type === 'interrupt' || event.type === 'shock' || event.type === 'finisher')
          this.stopChant(now)
        deepCues[event.type](s, out, t, event.amount ?? 0, this.shift)
    }
    return true
  }
}
