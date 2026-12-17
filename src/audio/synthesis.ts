// Pure helpers keep the same sound design at 44.1 / 48 / 96 kHz and in offline renders.
export const unit = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0)
export const note = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const impulseDuration = 2.4

function random(seed: number) {
  let x = seed
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

/**
 * A short reflection from the pressure hull, a staggered pair from the reef,
 * then a diffuse tail with faster absorption of treble. Unit energy per channel
 * lets us set the wet mix independently of the browser's IR normalization.
 */
export function impulseChannel(rate: number, channel: number) {
  const data = new Float32Array(Math.round(impulseDuration * rate))
  const rnd = random(0xd1a5f04e ^ (channel * 0x558db942))
  const decay = Math.exp(-6.91 / data.length)
  const cutoff = 1 - Math.exp((-2 * Math.PI * 3850) / rate)
  const onset = Math.round(rate * (0.019 + channel * 0.003))
  let energy = 0,
    filtered = 0,
    envelope = 1
  for (let i = onset; i < data.length; i++) {
    filtered += (2 * rnd() - 1 - filtered) * cutoff * (0.22 + 0.78 * envelope)
    data[i] = filtered * envelope * Math.min(1, (i - onset) / (rate * 0.031))
    energy += data[i] ** 2
    envelope *= decay
  }
  const scale = 0.92 / Math.sqrt(energy)
  for (let i = onset; i < data.length; i++) data[i] *= scale
  data[Math.round(rate * (0.012 + channel * 0.002))] = 0.28
  data[Math.round(rate * (0.039 - channel * 0.004))] -= 0.21
  data[Math.round(rate * (0.071 + channel * 0.009))] += 0.15
  return data
}

// The main compressor does most of the work. This last, C1-continuous safety
// knee is linear under normal levels and leaves headroom even on a chain slam.
export const limiterHeadroom = 2.8
export function safetyCurve(range = 1) {
  const curve = new Float32Array(4097)
  const width = range - 0.8
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * range
    const excess = Math.abs(x) - 0.8
    curve[i] = excess <= 0 ? x : Math.sign(x) * (0.9 - 0.1 * (1 - excess / width) ** (width / 0.1))
  }
  return curve
}

export function gain(to: AudioNode, level = 1) {
  const out = to.context.createGain()
  out.gain.value = level
  out.connect(to)
  return out
}

export function spatial(to: AudioNode, pan: number) {
  const panner = to.context.createStereoPanner()
  panner.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0
  panner.connect(to)
  return panner
}

/** One-shot and continuously modulated instruments share a single noise buffer. */
export class Synth {
  private readonly noise: AudioBuffer
  readonly random = random(0x363ac18f)
  active = 0

  constructor(readonly ctx: BaseAudioContext) {
    this.noise = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = 2 * this.random() - 1
  }

  private track(source: AudioScheduledSourceNode, end?: number) {
    this.active++
    if (end !== undefined) source.stop(end + 0.01)
    source.onended = () => {
      source.disconnect()
      this.active--
    }
  }

  oscillator(to: AudioNode, at: number, hz: number, type: OscillatorType, end?: number) {
    const src = this.ctx.createOscillator()
    src.type = type
    src.frequency.value = hz
    src.connect(to)
    src.start(at)
    this.track(src, end)
    return src
  }

  private envelope(to: AudioNode, t: number, peak: number, seconds: number, attack: number) {
    const env = gain(to, 0)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + attack)
    env.gain.exponentialRampToValueAtTime(peak * 0.001, t + seconds)
    env.gain.linearRampToValueAtTime(0, t + seconds + 0.006)
    return env
  }

  /** Damped resonator, optionally with an exponential bend into a lower/higher pitch. */
  tone(
    to: AudioNode,
    t: number,
    hz: number,
    level: number,
    duration: number,
    endHz = hz,
    attack = 0.004,
    type: OscillatorType = 'sine',
  ) {
    const env = this.envelope(to, t, level, duration, attack)
    const wave = this.oscillator(env, t, hz, type, t + duration)
    if (hz !== endHz) {
      wave.frequency.setValueAtTime(hz, t)
      wave.frequency.exponentialRampToValueAtTime(endHz, t + duration * 0.45)
    }
    return wave
  }

  /** Inharmonic FM at the strike, a clean pitched tail and a faint beating rim. */
  glass(to: AudioNode, t: number, hz: number, level: number, duration: number) {
    const carrier = this.tone(to, t, hz, level, duration, hz, 0.009)
    const index = this.ctx.createGain()
    index.gain.setValueAtTime(hz * 1.35, t)
    index.gain.exponentialRampToValueAtTime(hz * 0.016, t + duration * 0.19)
    index.connect(carrier.frequency)
    this.oscillator(index, t, hz * 2.706, 'sine', t + duration)
    this.tone(to, t + 0.002, hz * 2.006, level * 0.18, duration * 0.61, hz * 2, 0.007)
  }

  water(to: AudioNode, t: number, type: BiquadFilterType, hz: number, q: number, end?: number) {
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = q
    filter.connect(to)
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.connect(filter)
    src.start(t, this.random() * this.noise.duration)
    this.track(src, end)
    return filter
  }

  hiss(
    to: AudioNode,
    t: number,
    hz: number,
    endHz: number,
    level: number,
    duration: number,
    attack = 0.003,
    type: BiquadFilterType = 'bandpass',
    q = 0.85,
  ) {
    const env = this.envelope(to, t, level, duration, attack)
    const filter = this.water(env, t, type, hz, q, t + duration)
    filter.frequency.setValueAtTime(hz, t)
    filter.frequency.exponentialRampToValueAtTime(endHz, t + duration * 0.72)
  }

  bubbles(to: AudioNode, t: number, count: number, span: number, level: number) {
    for (let i = 0; i < count; i++) {
      const hz = 230 + 990 * this.random() ** 2
      const start = t + ((i + this.random()) * span) / count
      this.tone(
        to,
        start,
        hz,
        level * (0.4 + 0.6 * this.random()),
        0.035 + this.random() * 0.076,
        1.65 * hz,
        0.003,
      )
    }
  }
}
