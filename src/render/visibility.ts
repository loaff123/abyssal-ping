import { clamp, lerp } from '../engine/math'
import { clearSegment } from '../game/geometry'
import type { Arc, DepthId, Enemy, Mine, Point, WorldState } from '../game/types'

export const LAMP = { tip: 23, reach: 444, slope: 0.36 }
const murk = [0, 0.38, 0.22, 0.18, 0.15, 0.12]
export type Lamp = Point & { angle: number }
type Trace = Point & { glow: number; state?: string; species?: string; flight?: number; phase?: number }

function ease(value: number) {
  const f = clamp(value)
  return f * f * (3 - 2 * f)
}

/** Same origin, divergence and falloff as the painted bathysphere beam. */
export function illumination(ship: Lamp, p: Point, rocks?: Point[][]) {
  const dx = p.x - ship.x,
    dy = p.y - ship.y
  const x = Math.cos(ship.angle),
    y = Math.sin(ship.angle)
  const forward = dx * x + dy * y - LAMP.tip
  const side = Math.abs(dx * y - dy * x)
  const aura = ease((164 - Math.hypot(dx, dy)) / 78)
  const cone =
    forward <= 0
      ? 0
      : ease((LAMP.reach - forward) / 94) *
        ease((1 - side / (LAMP.reach * 0.015 + forward * LAMP.slope)) / 0.37)
  const light = Math.max(aura, cone)
  return light && rocks && !clearSegment(rocks, ship, p) ? 0 : light
}

/** Use the live arc endpoints, never the sonar timer. A severed circuit goes dark immediately. */
export function arcLight(e: Enemy | Mine, arcs: readonly Arc[], time: number) {
  if (e.kind === 'enemy' ? e.species !== 'eel' : !e.battery) return 0
  return arcs.some(({ a, b }) => a === e || b === e) ? 0.76 + 0.1 * Math.sin(time * 9) : 0
}

/** Positive glow represents time remaining on the *moving* contact, so it
 * stays lit even after swimming out of the original sonar sector. */
export function visibility(ship: Lamp, e: Trace, depth: DepthId, rocks?: Point[][], selfLight = 0) {
  if (e.flight || (e.state && e.state !== 'patrol' && e.state !== 'alerted')) return 1
  const floor = e.phase
    ? e.phase === 1
      ? 0.044
      : e.phase === 2
        ? 0.72
        : 0.94
    : e.species === 'angler'
      ? 0.037
      : murk[depth]
  return Math.max(selfLight, lerp(floor, 1, Math.max(ease(e.glow), illumination(ship, e, rocks))))
}

/** New runs can share immutable geometry. Only serialize once per rock array,
 * including dimensions and theme in the key to avoid stale charts on restart. */
const keys = new WeakMap<Point[][], string>()
export function terrainKey(w: Pick<WorldState, 'depthId' | 'width' | 'height' | 'rocks'>) {
  let data = keys.get(w.rocks)
  if (!data) keys.set(w.rocks, (data = JSON.stringify(w.rocks)))
  return [w.depthId, w.width, w.height, data].join(':')
}
