import type { Point } from '../game/types'
import type { Ctx, Paint } from './draw'

/** Local transverse frames shared by swimming animals. Source points are
 * simulation joints in head-to-tail order. Smooth both outside contours to
 * avoid opening gaps on inside bends during a charge or an anchor turn. */
export function frames(points: Point[], widths: number[]) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)]
    const angle = Math.atan2(a.y - b.y, a.x - b.x)
    return { x: p.x, y: p.y, angle, nx: -Math.sin(angle), ny: Math.cos(angle), r: widths[i] }
  })
}
export type Spine = ReturnType<typeof frames>
export function ribbon(
  c: Ctx,
  joints: Spine,
  top: number,
  bottom: number,
  paint: Paint,
  edge?: Paint,
  width = 1,
) {
  if (joints.length < 2) return
  c.beginPath()
  for (const sign of [1, -1]) {
    const offset = sign === 1 ? top : bottom
    const at = (index: number) => joints[sign === 1 ? index : joints.length - index - 1]
    const v = at(0)
    c.lineTo(v.x + v.nx * offset * v.r, v.y + v.ny * offset * v.r)
    for (let j = 1; j < joints.length; j++) {
      const a = at(j - 1),
        b = at(j)
      const x = a.x + a.nx * offset * a.r,
        y = a.y + a.ny * offset * a.r
      const u = b.x + b.nx * offset * b.r,
        w = b.y + b.ny * offset * b.r
      c.quadraticCurveTo(x, y, (x + u) * 0.5, (y + w) * 0.5)
      if (j === joints.length - 1) c.lineTo(u, w)
    }
  }
  c.closePath()
  c.fillStyle = paint
  c.fill()
  if (edge) {
    c.lineWidth = width
    c.strokeStyle = edge
    c.stroke()
  }
}
