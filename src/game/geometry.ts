import type { Body, Point } from './types'

export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const bearing = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x)
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const tick = (remaining: number, dt: number) => (remaining <= dt + 1e-9 ? 0 : remaining - dt)

type Bounds = { left: number; top: number; right: number; bottom: number }
const boxes = new WeakMap<Point[], Bounds>()

function bounds(rock: Point[]): Bounds {
  let box = boxes.get(rock)
  if (!box) {
    const xs = rock.map((p) => p.x)
    const ys = rock.map((p) => p.y)
    box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
    boxes.set(rock, box)
  }
  return box
}

function fraction(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x,
    dy = b.y - a.y
  return clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))
}

export function segmentDist2(p: Point, a: Point, b: Point): number {
  const t = fraction(p, a, b)
  const dx = p.x - a.x - t * (b.x - a.x)
  const dy = p.y - a.y - t * (b.y - a.y)
  return dx * dx + dy * dy
}

export function inside(rock: Point[], p: Point): boolean {
  let hit = false
  for (let i = 0, j = rock.length - 1; i < rock.length; j = i++) {
    const a = rock[i],
      b = rock[j]
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)) hit = !hit
  }
  return hit
}

// Signed depth is positive in the rock. A single static shape is shared by
// navigation, the winch, sonar returns and body contacts.
function contact(rock: Point[], p: Point, radius: number) {
  const box = bounds(rock)
  if (
    p.x < box.left - radius ||
    p.y < box.top - radius ||
    p.x > box.right + radius ||
    p.y > box.bottom + radius
  )
    return null
  let dist2 = Infinity,
    nx = 0,
    ny = 0
  for (let i = 0, j = rock.length - 1; i < rock.length; j = i++) {
    const a = rock[j],
      b = rock[i]
    const t = fraction(p, a, b)
    const dx = p.x - a.x - (b.x - a.x) * t
    const dy = p.y - a.y - (b.y - a.y) * t
    const d2 = dx * dx + dy * dy
    if (d2 < dist2) {
      dist2 = d2
      nx = dx
      ny = dy
    }
  }
  const interior = inside(rock, p)
  if (!interior && dist2 >= radius * radius) return null
  const dist = Math.sqrt(dist2) * (interior ? -1 : 1)
  if (dist === 0) return { x: 0, y: -1, depth: radius }
  return { x: nx / dist, y: ny / dist, depth: radius - dist }
}

export function clearAt(rocks: Point[][], p: Point, radius: number): boolean {
  return rocks.every((rock) => !contact(rock, p, radius))
}

function intersection(a: Point, b: Point, c: Point, d: Point): number {
  const x = b.x - a.x,
    y = b.y - a.y
  const u = d.x - c.x,
    v = d.y - c.y
  const det = x * v - y * u
  if (Math.abs(det) < 1e-9) return Infinity
  const s = ((c.x - a.x) * y - (c.y - a.y) * x) / det
  if (s < 0 || s > 1) return Infinity
  const t = ((c.x - a.x) * v - (c.y - a.y) * u) / det
  return t < 0 || t > 1 ? Infinity : t
}

/** First rock face struck by the closed segment [a,b]. */
export function raycast(rocks: Point[][], a: Point, b: Point): Point | null {
  return raycastFace(rocks, a, b)?.point ?? null
}

export function raycastFace(rocks: Point[][], a: Point, b: Point) {
  let t = Infinity
  let tangent = 0
  for (const rock of rocks) {
    for (let i = 0, j = rock.length - 1; i < rock.length; j = i++) {
      const hit = intersection(a, b, rock[j], rock[i])
      if (hit < t) {
        t = hit
        tangent = bearing(rock[j], rock[i])
      }
    }
  }
  return t === Infinity ? null : { point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, tangent }
}

/** Moving the head tows each successive joint from its previous position.
 * A weak restoring force and a travelling sine wave keep it breathing at rest. */
export function towSpine(
  head: Point & { angle: number; segments: Point[] },
  link: number,
  neck: number,
  phase: number,
  dt: number,
  rocks: Point[][],
) {
  let parent: Point = head
  let axis = head.angle + Math.PI
  for (let i = 0; i < head.segments.length; i++) {
    const joint = head.segments[i]
    const old = bearing(parent, joint)
    const rest = axis + Math.sin(phase - i * 0.67) * (0.16 + i * 0.025)
    const next = old + angleDelta(old, rest) * (1 - Math.exp(-dt * (link < 20 ? 12 : 5)))
    axis += clamp(angleDelta(axis, next), -0.62, 0.62)
    // Preserve the bend direction through a hairpin turn. At a concave
    // face there can be two valid solutions on opposite sides of the neck.
    const swing = dt * (link < 20 ? 24 : 10)
    axis = old + clamp(angleDelta(old, axis), -swing, swing)
    // The crown can turn towards the arena while the tail is still brushing
    // rock. Rotate that joint along its constraint circle to keep every
    // socket in open water without stretching the articulated chain.
    const len = i ? link : neck
    const radius = link < 20 ? 6 : 31 - i
    const sign = angleDelta(old, axis) < 0 ? -1 : 1
    for (let k = 0; k <= 64; k++) {
      const angle = k ? old + ((Math.floor(k / 2) * Math.PI) / 32) * (k % 2 ? sign : -sign) : axis
      joint.x = parent.x + Math.cos(angle) * len
      joint.y = parent.y + Math.sin(angle) * len
      if (clearAt(rocks, joint, radius)) {
        axis = angle
        break
      }
    }
    parent = joint
  }
}

/** Both endpoints already lie in water. Check the entire cable or swept capsule. */
export function clearSegment(rocks: Point[][], a: Point, b: Point, radius = 0): boolean {
  const left = Math.min(a.x, b.x) - radius,
    right = Math.max(a.x, b.x) + radius
  const top = Math.min(a.y, b.y) - radius,
    bottom = Math.max(a.y, b.y) + radius
  const r2 = radius * radius
  for (const rock of rocks) {
    const box = bounds(rock)
    if (left > box.right || right < box.left || top > box.bottom || bottom < box.top) continue
    for (let i = 0, j = rock.length - 1; i < rock.length; j = i++) {
      const c = rock[j],
        d = rock[i]
      if (intersection(a, b, c, d) <= 1) return false
      if (
        radius > 0 &&
        (segmentDist2(c, a, b) < r2 || segmentDist2(a, c, d) < r2 || segmentDist2(b, c, d) < r2)
      )
        return false
    }
  }
  return true
}

/** Substeps bound each displacement to <1 radius, even on a winch-assisted slam. */
export function moveBody(body: Body, dt: number, rocks: Point[][]): boolean {
  const n = Math.max(1, Math.ceil((Math.hypot(body.vx, body.vy) * dt) / (body.radius * 0.8)))
  let collided = false
  for (let i = 0; i < n; i++) {
    body.x += (body.vx * dt) / n
    body.y += (body.vy * dt) / n
    for (let pass = 0; pass < 4; pass++) {
      let moved = false
      for (const rock of rocks) {
        const normal = contact(rock, body, body.radius)
        if (!normal) continue
        body.x += normal.x * (normal.depth + 0.001)
        body.y += normal.y * (normal.depth + 0.001)
        const inward = Math.min(0, body.vx * normal.x + body.vy * normal.y)
        body.vx -= normal.x * inward
        body.vy -= normal.y * inward
        moved = collided = true
      }
      if (!moved) break
    }
  }
  return collided
}
