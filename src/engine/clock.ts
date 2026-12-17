import { clamp } from './math'

export const TICK = 1 / 60
/** RAF can stall during a tab switch. Never simulate a long time jump on resume. */
export class FixedClock {
  private last = -1
  private buffer = 0
  private stopFor = 0
  private holdPose = true
  get hitstop() {
    return this.stopFor
  }

  reset() {
    this.last = -1
    this.buffer = this.stopFor = 0
    this.holdPose = true
  }
  freeze(seconds: number) {
    this.stopFor = Math.max(this.stopFor, seconds)
    this.holdPose = true
  }
  frame(nowMs: number, tick: (dt: number) => void, timeScale = 1) {
    const dt = this.last < 0 ? 0 : clamp((nowMs - this.last) * 0.001, 0, 0.1)
    this.last = nowMs
    const held = Math.min(this.stopFor, dt)
    this.stopFor -= held
    // Hitstop is measured in wall time even when the final harpoon slows the simulation.
    this.buffer += (dt - held) * clamp(timeScale, 0.1, 1)
    while (this.buffer + 1e-9 >= TICK && this.stopFor === 0) {
      this.buffer = Math.max(0, this.buffer - TICK)
      this.holdPose = false
      tick(TICK)
      if (this.stopFor > 0) this.buffer = 0
    }
    // Interpolating the old pose before the first post-freeze tick would
    // visibly rewind a fast projectile or camera by a fraction of a frame.
    return { dt, alpha: this.holdPose ? 1 : clamp(this.buffer / TICK) }
  }
}
