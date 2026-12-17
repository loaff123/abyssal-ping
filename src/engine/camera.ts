import { clamp, lerp, smooth } from './math'
import type { Point } from '../game/types'

export type View = { w: number; h: number; scale: number; ratio: number }
export type Frame = View & Point

export class Camera {
  x = 0
  y = 0
  private oldX = 0
  private oldY = 0
  private shakeX = 0
  private shakeY = 0
  private phase = 0
  private boundX = 0
  private boundY = 0

  private destination(p: Point, aim: Point, v: View) {
    const dx = aim.x - p.x,
      dy = aim.y - p.y
    const lead = Math.min(0.21, 106 / (Math.hypot(dx, dy) || 1))
    const bound = (value: number, end: number) => (end < 0 ? end / 2 : clamp(value, 0, end))
    return {
      x: bound(p.x + dx * lead - v.w / 2, this.boundX - v.w),
      y: bound(p.y + dy * lead - v.h / 2, this.boundY - v.h),
    }
  }
  reset(p: Point, width: number, height: number, v: View) {
    this.boundX = width
    this.boundY = height
    this.phase = this.shakeX = this.shakeY = 0
    const start = this.destination(p, p, v)
    this.oldX = this.x = start.x
    this.oldY = this.y = start.y
  }
  kick(angle: number, power: number) {
    this.shakeX = clamp(this.shakeX + Math.cos(angle) * power, -24, 24)
    this.shakeY = clamp(this.shakeY + Math.sin(angle) * power, -24, 24)
    this.phase = 0
  }
  tick(dt: number, p: Point, aim: Point, v: View, openGate?: Point) {
    this.oldX = this.x
    this.oldY = this.y
    const dest = this.destination(p, aim, v)
    // Let the hatch enter the frame before the hull in the final approach.
    // The pointer remains the aiming reference, only camera lead is blended.
    if (openGate) {
      const dx = openGate.x - p.x,
        dy = openGate.y - p.y
      const f = clamp((540 - Math.hypot(dx, dy)) / 285)
      const focus = this.destination(p, { x: p.x + dx * 2.3, y: p.y + dy * 2.3 }, v)
      dest.x = lerp(dest.x, focus.x, f)
      dest.y = lerp(dest.y, focus.y, f)
    }
    const mix = smooth(dt, 7.2)
    this.x = lerp(this.x, dest.x, mix)
    this.y = lerp(this.y, dest.y, mix)
    this.phase += dt * 74
    this.shakeX *= Math.exp(-dt * 11)
    this.shakeY *= Math.exp(-dt * 11)
  }
  frame(view: View, alpha: number): Frame {
    const u = Math.cos(this.phase),
      v = Math.sin(this.phase * 0.76) * 0.38
    return {
      ...view,
      x: lerp(this.oldX, this.x, alpha) + this.shakeX * u - this.shakeY * v,
      y: lerp(this.oldY, this.y, alpha) + this.shakeY * u + this.shakeX * v,
    }
  }
}

export function fitCanvas(canvas: HTMLCanvasElement): View {
  const w = Math.max(1, window.innerWidth),
    h = Math.max(1, window.innerHeight)
  const scale = Math.min(w / 1220, h / 720)
  const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4_300_000 / (w * h)))
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  return { w: w / scale, h: h / scale, scale, ratio }
}
