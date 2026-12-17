import type { BossPhase, DepthId, GameEvent } from '../game/types'
import { Foley, echoReturn } from './foley'
import { Score } from './score'
import { gain, impulseChannel, impulseDuration, limiterHeadroom, safetyCurve, Synth, unit } from './synthesis'

export interface AudioSettings {
  master: number
  music: number
  sfx: number
  muted: boolean
}

export interface AudioFrame {
  speed: number
  thrust: number
  charge: number
  tension: number
  alert: number
  paused: boolean
  scene: 'title' | 'dive' | 'upgrade' | 'complete' | 'gameover' | 'victory'
  depthId?: DepthId
  bossPhase?: 0 | BossPhase | 'finisher' | 'dissolving'
}

export interface SoundEvent {
  type: GameEvent['type'] | 'upgrade' | 'hover' | 'click' | 'launch'
  pan?: number
  distance?: number
  target?: GameEvent['target']
  combo?: number
  amount?: number
}

export const DEFAULT_AUDIO: Readonly<AudioSettings> = {
  master: 0.8,
  music: 0.68,
  sfx: 0.86,
  muted: false,
}

/** The identical graph can run on a real-time context or an OfflineAudioContext. */
export class SoundStage {
  private readonly synth: Synth
  private readonly music: GainNode
  private readonly sfx: GainNode
  private readonly master: GainNode
  private readonly compressor: DynamicsCompressorNode
  private readonly meter: AnalyserNode
  private readonly samples = new Float32Array(2048)
  private readonly score: Score
  private readonly foley: Foley
  private readonly counts: Partial<Record<SoundEvent['type'], number>> = {}
  private lastEvent: SoundEvent['type'] | null = null
  private lastEcho: (ReturnType<typeof echoReturn> & { target: SoundEvent['target']; pan: number }) | null =
    null

  constructor(
    readonly ctx: BaseAudioContext,
    settings: AudioSettings,
  ) {
    this.synth = new Synth(ctx)
    this.meter = ctx.createAnalyser()
    this.meter.fftSize = this.samples.length
    this.meter.connect(ctx.destination)
    this.master = gain(this.meter, settings.muted ? 0 : settings.master)
    const safety = ctx.createWaveShaper()
    safety.curve = safetyCurve(limiterHeadroom)
    safety.connect(this.master)
    this.compressor = ctx.createDynamicsCompressor()
    this.compressor.threshold.value = -15
    this.compressor.knee.value = 9
    this.compressor.ratio.value = 6
    this.compressor.attack.value = 0.003
    this.compressor.release.value = 0.21
    // The shaper only accepts ±1. Reserve more input range so exceptionally
    // dense stacks round off at the knee instead of hitting that hard boundary.
    this.compressor.connect(gain(safety, 1 / limiterHeadroom))

    // Both paths leave each fader together, so a muted bus never feeds new
    // sounds into the reverb. The master fader also silences the remaining tail.
    this.music = gain(this.compressor, settings.music)
    this.sfx = gain(this.compressor, settings.sfx)
    const tank = ctx.createConvolver()
    const ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * impulseDuration), ctx.sampleRate)
    for (let i = 0; i < 2; i++) ir.copyToChannel(impulseChannel(ctx.sampleRate, i), i)
    tank.normalize = false
    tank.buffer = ir
    // Keep pressure transients centred. Very low notes ringing through an
    // asymmetric tank can pull the perceived heading away from the dry cue.
    const wash = ctx.createBiquadFilter()
    wash.type = 'highpass'
    wash.frequency.value = 188
    wash.Q.value = -3
    tank.connect(wash).connect(this.compressor)
    this.music.connect(gain(tank, 0.26))
    this.sfx.connect(gain(tank, 0.32))

    this.score = new Score(this.synth, this.music)
    this.foley = new Foley(this.synth, this.sfx)
  }

  mix(settings: AudioSettings) {
    const now = this.ctx.currentTime
    const move = (fader: GainNode, to: number) => {
      const current = fader.gain.value
      fader.gain.cancelScheduledValues(now)
      fader.gain.setValueAtTime(current, now)
      fader.gain.linearRampToValueAtTime(to, now + 0.022)
    }
    move(this.music, settings.music)
    move(this.sfx, settings.sfx)
    move(this.master, settings.muted ? 0 : settings.master)
  }

  update(frame: AudioFrame) {
    const transposition = this.score.update(frame)
    this.foley.update(frame, transposition)
  }

  play(event: SoundEvent) {
    if (!this.foley.play(event)) return
    this.counts[event.type] = (this.counts[event.type] ?? 0) + 1
    this.lastEvent = event.type
    if (event.type === 'echo') {
      this.lastEcho = {
        ...echoReturn(event.target, event.distance),
        pan: event.pan ?? 0,
        target: event.target ?? 'rock',
      }
    }
  }

  status() {
    this.meter.getFloatTimeDomainData(this.samples)
    let peak = 0,
      energy = 0
    for (const sample of this.samples) {
      peak = Math.max(peak, Math.abs(sample))
      energy += sample * sample
    }
    return {
      peak,
      rms: Math.sqrt(energy / this.samples.length),
      reductionDb: this.compressor.reduction,
      stems: this.score.status,
      activeSources: this.synth.active,
      events: { ...this.counts },
      lastEvent: this.lastEvent,
      lastEcho: this.lastEcho && { ...this.lastEcho },
    }
  }
}

/** Context creation and resume must both happen in a trusted input handler. */
export class AudioEngine {
  private settings = { ...DEFAULT_AUDIO }
  private context?: AudioContext
  private stage?: SoundStage
  private error: string | null = null

  unlock(): void {
    if (this.context?.state === 'running' && this.stage) return
    if (this.context?.state === 'closed') this.dispose()
    try {
      const ctx = (this.context ??= new AudioContext({ latencyHint: 'interactive' }))
      void ctx.resume().catch(() => {
        if (this.context === ctx) this.error = 'resume'
      })
      this.stage ??= new SoundStage(ctx, this.settings)
      this.error = null
    } catch {
      this.error = 'initialization'
      this.dispose()
    }
  }

  setSettings(settings: AudioSettings): void {
    this.settings = {
      master: unit(settings.master),
      music: unit(settings.music),
      sfx: unit(settings.sfx),
      muted: !!settings.muted,
    }
    this.stage?.mix(this.settings)
  }

  play(event: SoundEvent): void {
    this.stage?.play(event)
  }

  update(frame: AudioFrame): void {
    this.stage?.update(frame)
  }

  getStatus() {
    const ctx = this.context
    const ready = !!this.stage
    return {
      state: ctx?.state ?? 'locked',
      unlocked: ready,
      running: ctx?.state === 'running',
      currentTime: ctx?.currentTime ?? 0,
      sampleRate: ctx?.sampleRate ?? 0,
      settings: { ...this.settings },
      nodes: {
        convolver: ready,
        impulseSeconds: ready ? impulseDuration : 0,
        stereoPanner: ready,
        compressor: ready,
        limiter: ready,
      },
      error: this.error,
      ...(this.stage?.status() ?? {
        peak: 0,
        rms: 0,
        reductionDb: 0,
        activeSources: 0,
        lastEvent: null,
        lastEcho: null,
        events: {},
        stems: {
          drone: 0,
          glass: 0,
          hunt: 0,
          huntTarget: 0,
          leviathan: 0,
          leviathanTarget: 0,
          depthId: 1,
          bossPhase: 0,
          transposition: 0,
          victory: false,
          scheduledSteps: 0,
        },
      }),
    }
  }

  dispose(): void {
    const ctx = this.context
    this.context = undefined
    this.stage = undefined
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
  }
}
