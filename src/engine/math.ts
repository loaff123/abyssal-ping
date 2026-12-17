export const TAU = Math.PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(v, hi))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (dt: number, rate: number) => 1 - Math.exp(-dt * rate)
export const angleLerp = (from: number, to: number, t: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t

/** Seeded only for the artwork. Visual variation never affects game simulation. */
export function rng(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}
