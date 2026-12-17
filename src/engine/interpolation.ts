import type { WorldState, Point } from '../game/types'
import { lerp, angleLerp } from './math'

type Pose = Point & { angle?: number }

/** Keep only the previous transform of each live, moving object. */
export class Motion {
  private old = new WeakMap<Pose, Pose>()
  private save(p: Pose) {
    const prev = this.old.get(p) ?? { x: 0, y: 0 }
    prev.x = p.x
    prev.y = p.y
    prev.angle = p.angle
    this.old.set(p, prev)
  }
  capture(w: WorldState) {
    this.save(w.player)
    for (const list of [w.enemies, w.decoys, w.cores, w.mines]) for (const p of list) this.save(p)
    for (const enemy of w.enemies) for (const segment of enemy.segments) this.save(segment)
    const b = w.boss
    if (b) {
      this.save(b)
      this.save(b.heart)
      for (const list of [b.nodes, b.segments, b.orbs]) for (const p of list) this.save(p)
    }
  }
  at(p: Pose, alpha: number) {
    const prev = this.old.get(p) ?? p
    return {
      x: lerp(prev.x, p.x, alpha),
      y: lerp(prev.y, p.y, alpha),
      angle: angleLerp(prev.angle ?? 0, p.angle ?? 0, alpha),
    }
  }
}
