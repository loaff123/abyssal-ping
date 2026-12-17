import { gain, note, Synth } from './synthesis'

type Cue = (s: Synth, out: AudioNode, t: number, amount: number, shift: number) => void

/** A resonant throat with a moving pitch contour and changing turbulence.
 * The angler rattles quickly; the leviathan lands on a much slower vibrato.
 */
function call(s: Synth, out: AudioNode, t: number, length: number, hz: number[], flutter: number) {
  const end = t + length
  const env = gain(out, 0)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(0.34, t + length * 0.16)
  env.gain.linearRampToValueAtTime(0.27, t + length * 0.52)
  env.gain.exponentialRampToValueAtTime(0.001, end)
  const cavity = s.ctx.createBiquadFilter()
  cavity.type = 'lowpass'
  cavity.Q.value = 4.2
  cavity.frequency.setValueAtTime(180, t)
  cavity.frequency.exponentialRampToValueAtTime(740, t + length * 0.29)
  cavity.frequency.exponentialRampToValueAtTime(184, end)
  cavity.connect(env)
  const vibrato = s.ctx.createGain()
  vibrato.gain.value = flutter > 10 ? 94 : 23
  s.oscillator(vibrato, t, flutter, 'sine', end)
  for (const ratio of [1, 2.015, 3.007]) {
    const partial = s.oscillator(gain(cavity, 1 / ratio), t, hz[0] * ratio, 'triangle', end)
    vibrato.connect(partial.detune)
    partial.frequency.setValueAtTime(hz[0] * ratio, t)
    for (let i = 1; i < hz.length; i++) {
      partial.frequency.exponentialRampToValueAtTime(hz[i] * ratio, t + (i * length) / (hz.length - 1))
    }
  }
  s.hiss(env, t, 740, 140, flutter > 10 ? 1.25 : 0.31, length, length * 0.31)
}

function discharge(s: Synth, out: AudioNode, t: number, count: number, strength: number) {
  for (let i = 0; i < count; i++) {
    const at = t + 0.017 * i + 0.013 * s.random()
    const pitch = 1650 + s.random() * 2280
    s.hiss(out, at, pitch, 790, strength * (0.55 + 0.45 * s.random()), 0.014 + 0.035 * s.random(), 0.001)
    if (i % 2 === 0) s.tone(out, at, pitch * 0.31, strength * 0.21, 0.052, pitch * 0.74, 0.001, 'triangle')
  }
}

// All sources feed the event's positioned dry bus and its matching reverb send.
export const deepCues = {
  harmonic(s, out, t, _amount, shift) {
    const fundamental = note(74 + shift)
    s.tone(out, t, fundamental + 5, 0.083, 0.91, fundamental, 0.03)
    s.tone(out, t + 0.058, fundamental * 1.5 - 4, 0.071, 0.82, fundamental * 1.5, 0.048)
    s.hiss(out, t, 340, 1970, 0.12, 0.35, 0.089)
  },
  ricochet(s, out, t) {
    s.hiss(out, t, 2490, 1140, 0.18, 0.091)
    s.tone(out, t, 1318, 0.1, 0.37, 988)
    s.tone(out, t + 0.074, 987, 0.067, 0.62, 740)
  },
  siphon(s, out, t, _amount, shift) {
    s.hiss(out, t, 191, 1680, 0.27, 0.55, 0.28)
    for (let i = 0; i < 4; i++) {
      const pitch = note(60 + shift + i * 3)
      s.tone(out, t + 0.057 * i, pitch, 0.073, 0.46, pitch * 2, 0.065)
    }
    s.glass(out, t + 0.29, note(74 + shift), 0.109, 1.24)
  },
  capacitor(s, out, t) {
    discharge(s, out, t, 4, 0.16)
    s.tone(out, t, 236, 0.17, 0.32, 934, 0.094)
    s.tone(out, t + 0.1, 147, 0.195, 0.61, 51)
  },
  refract(s, out, t) {
    // Three copies in diminishing intervals, floating just flat of concert pitch.
    for (const [delay, hz, level] of [
      [0, 659, 0.115],
      [0.131, 988, 0.094],
      [0.226, 1318, 0.066],
    ]) {
      s.glass(out, t + delay, hz, level, 1.82)
      s.tone(out, t + delay, hz * 0.87, level * 0.59, 1.56, hz * 0.996, 0.18)
    }
    s.hiss(out, t, 287, 1660, 0.19, 0.94, 0.25)
  },
  heal(s, out, t, _amount, shift) {
    s.bubbles(out, t, 8, 0.26, 0.087)
    s.tone(out, t, 295, 0.159, 0.49, 148)
    s.glass(out, t + 0.071, note(74 + shift), 0.144, 1.41)
    s.glass(out, t + 0.207, note(81 + shift), 0.118, 1.68)
  },
  block(s, out, t) {
    s.tone(out, t, 310, 0.207, 0.14, 198, 0.002, 'triangle')
    s.hiss(out, t, 2640, 580, 0.29, 0.087, 0.001)
    for (const hz of [561, 849, 1721]) s.tone(out, t + 0.014, hz, 0.093, 0.29, hz * 0.987, 0.002)
  },
  armorBreak(s, out, t) {
    s.hiss(out, t, 3860, 754, 0.48, 0.197, 0.001)
    s.tone(out, t, 215, 0.37, 0.41, 76, 0.004, 'triangle')
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.045 + s.random() * 0.042
      const hz = 650 + 2350 * s.random()
      s.hiss(out, at, hz, 250, 0.29 - i * 0.028, 0.091, 0.001)
      s.tone(out, at, hz, 0.097 - i * 0.011, 0.116, hz * 0.73)
    }
  },
  crabPulse(s, out, t) {
    s.tone(out, t, 124, 0.26, 0.41, 62)
    s.tone(out, t + 0.031, 314, 0.107, 0.39, 111, 0.018, 'triangle')
    s.hiss(out, t, 750, 141, 0.45, 0.55, 0.036)
  },
  ventWarning(s, out, t) {
    // Accelerating, rising bubbles occupy precisely the 1.6 s warning window.
    s.hiss(out, t, 93, 434, 0.32, 1.6, 1.29, 'lowpass', 4)
    s.tone(out, t, 55, 0.105, 1.6, 91, 1.34, 'triangle')
    for (const [delay, count, span] of [
      [0, 3, 0.56],
      [0.58, 4, 0.49],
      [1.08, 7, 0.41],
    ]) {
      s.bubbles(out, t + delay, count, span, 0.045 + delay * 0.034)
      s.tone(out, t + delay, 102, 0.138, 0.18, 216)
    }
  },
  eruption(s, out, t) {
    s.tone(out, t, 111, 0.395, 0.76, 38)
    s.hiss(out, t, 200, 1010, 0.48, 1.37, 0.22, 'lowpass', 5)
    s.hiss(out, t, 420, 2940, 0.37, 1.32, 0.11)
    s.hiss(out, t + 0.23, 1560, 172, 0.37, 1.25, 0.29)
    s.bubbles(out, t + 0.19, 7, 0.74, 0.052)
  },
  growl(s, out, t) {
    call(s, out, t, 0.88, [58, 89, 70, 45], 21.3)
    s.hiss(out, t, 140, 1090, 0.26, 0.42, 0.073)
  },
  sirenLight(s, out, t) {
    for (const at of [t, t + 0.247, t + 0.49]) {
      s.tone(out, at, 530, 0.103, 0.23, 796, 0.07, 'triangle')
      s.tone(out, at, 265, 0.094, 0.227, 398, 0.09)
      s.hiss(out, at, 1960, 313, 0.117, 0.071)
    }
  },
  arc(s, out, t) {
    discharge(s, out, t, 4, 0.18)
    s.tone(out, t, 260, 0.055, 0.18, 88, 0.01, 'triangle')
  },
  overload(s, out, t) {
    discharge(s, out, t, 10, 0.34)
    s.tone(out, t, 332, 0.18, 0.23, 1220, 0.032)
    s.tone(out, t + 0.061, 115, 0.45, 0.74, 36)
    s.hiss(out, t + 0.052, 3850, 218, 0.51, 0.53)
    s.hiss(out, t + 0.078, 835, 116, 0.52, 0.87, 0.024, 'lowpass', 3.1)
  },
  whale(s, out, t, phase) {
    call(
      s,
      out,
      t,
      2.74,
      [70, 116.5, phase === 3 ? 174.61 : phase === 2 ? 155.56 : 134, 116.5, 87, 58.25],
      3.9,
    )
    s.tone(out, t, 44, 0.23, 2.2, 29.14, 0.33)
    s.hiss(out, t + 0.18, 201, 1083, 0.26, 1.86, 0.47)
  },
  roar(s, out, t, duration) {
    // Both halves of the final double charge have shorter telegraphs.
    const length = duration || 0.96
    call(s, out, t, length, [67, 91, 147, 65, 38], 13.1)
    s.hiss(out, t, 220, 1730, 0.47, length * 0.85, length * 0.43)
    s.tone(out, t, 44, 0.26, length * 0.76, 108, length * 0.34)
  },
  chant(s, out, t) {
    for (const [hz, target] of [
      [78, 116.5],
      [172, 233],
      [374, 466],
      [710, 932],
    ]) {
      s.tone(out, t, hz, 0.126, 2.84, target, 2.69)
    }
    s.hiss(out, t, 168, 2410, 0.34, 2.83, 2.68)
    for (const at of [t, t + 0.84, t + 1.48, t + 1.96, t + 2.28, t + 2.52]) {
      s.tone(out, at, 122, 0.189, 0.42, 46)
    }
  },
  shock(s, out, t) {
    s.tone(out, t, 183, 0.53, 1.32, 36)
    s.tone(out, t + 0.01, 461, 0.181, 1.53, 236)
    s.hiss(out, t, 3120, 162, 0.54, 1.42)
    s.hiss(out, t + 0.113, 211, 1030, 0.44, 1.16, 0.217)
  },
  interrupt(s, out, t) {
    // Opposing glissandi cross around the broken chant, then release a fifth.
    s.tone(out, t, 932, 0.18, 0.63, 117)
    s.tone(out, t, 117, 0.191, 0.63, 932)
    s.hiss(out, t, 1745, 171, 0.48, 0.93, 0.013)
    s.tone(out, t + 0.085, 88, 0.55, 1.17, 30)
    s.glass(out, t + 0.148, 466.16, 0.135, 1.65)
    s.glass(out, t + 0.233, 698.46, 0.118, 1.93)
  },
  nodeBreak(s, out, t) {
    s.hiss(out, t, 4150, 1730, 0.45, 0.13, 0.001)
    s.tone(out, t, 192, 0.32, 0.54, 44, 0.002, 'triangle')
    for (let i = 0; i < 4; i++) s.glass(out, t + i * 0.038, note(82 - 3 * i), 0.131 - 0.013 * i, 1.15)
    s.bubbles(out, t + 0.067, 4, 0.239, 0.063)
  },
  bossHit(s, out, t) {
    s.tone(out, t, 89, 0.27, 0.53, 42, 0.009, 'triangle')
    s.hiss(out, t, 760, 90, 0.45, 0.67)
    s.tone(out, t + 0.02, 317, 0.083, 0.43, 117)
  },
  finisher(s, out, t) {
    call(s, out, t, 1.72, [153, 117, 87, 58.3, 43.6], 5.1)
    s.glass(out, t + 0.082, 698.5, 0.184, 2.97)
    s.glass(out, t + 0.203, 932.3, 0.139, 2.66)
  },
  heartRip(s, out, t) {
    // Cable fracture in hitstop, then the water column implodes on release.
    s.hiss(out, t, 4770, 510, 0.54, 0.099, 0.001)
    s.tone(out, t, 1041, 0.146, 0.116, 156, 0.002, 'triangle')
    const release = t + 0.12
    s.tone(out, release, 106, 0.66, 2.15, 29.14, 0.009)
    s.tone(out, release, 180, 0.28, 1.43, 58.27, 0.017, 'triangle')
    s.hiss(out, release, 1370, 110, 0.67, 1.83, 0.057, 'lowpass', 4.65)
    s.hiss(out, release + 0.039, 273, 2910, 0.29, 1.42, 0.36)
    s.glass(out, release + 0.094, 466.16, 0.209, 3.72)
    s.glass(out, release + 0.224, 698.46, 0.153, 3.25)
  },
  dissolve(s, out, t, step) {
    const pitches = [58, 65, 70, 74, 77, 79, 82, 84, 86, 89, 94]
    s.glass(out, t, note(pitches[step % pitches.length]), 0.078, 1.75)
    s.bubbles(out, t, 2, 0.16, 0.039)
  },
  victory(s, out, t) {
    const chord = [46, 53, 58, 62, 65, 72]
    chord.forEach((pitch, i) => s.glass(out, t + 0.117 * i, note(pitch), 0.132 - 0.007 * i, 3.24))
    s.hiss(out, t, 178, 2150, 0.16, 1.77, 0.71)
  },
} satisfies Record<string, Cue>
