import { clearAt, clearSegment } from './geometry'
import type { Body, Point } from './types'

interface Node extends Point {
  links: number[]
}

/** Sparse reef graph shared by pursuit and objective guidance. All links are
 * tested with enough clearance for the hull, not only its center. */
export class Navigation {
  private readonly nodes: Node[] = []

  constructor(
    private readonly rocks: Point[][],
    private width: number,
    private height: number,
  ) {}

  private build() {
    const grid = 90
    for (let y = grid / 2; y < this.height; y += grid) {
      for (let x = grid / 2; x < this.width; x += grid) {
        const node: Node = { x, y, links: [] }
        if (!clearAt(this.rocks, node, 40)) continue
        const id = this.nodes.length
        this.nodes.forEach((other, i) => {
          if (Math.abs(other.x - x) > grid || Math.abs(other.y - y) > grid) return
          if (!clearSegment(this.rocks, node, other, 32)) return
          node.links.push(i)
          other.links.push(id)
        })
        this.nodes.push(node)
      }
    }
  }

  private nearest(point: Point, radius: number): number {
    // Most of the time the closest grid point is in sight. Avoid testing a
    // capsule through half the map for every successive candidate in a row.
    for (const requireSight of [false, true]) {
      let best = Infinity,
        index = -1
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i]
        const d2 = (point.x - node.x) ** 2 + (point.y - node.y) ** 2
        if (d2 >= best || (requireSight && !clearSegment(this.rocks, point, node, radius))) continue
        best = d2
        index = i
      }
      if (index < 0 || requireSight || clearSegment(this.rocks, point, this.nodes[index], radius))
        return index
    }
    return -1
  }

  next(from: Body, to: Point): Point {
    const clearance = Math.min(from.radius, 22)
    if (clearSegment(this.rocks, from, to, clearance)) return { x: to.x, y: to.y }
    if (!this.nodes.length) this.build()

    const a = this.nearest(from, clearance),
      b = this.nearest(to, Math.min(10, clearance))
    if (a < 0 || b < 0) return { x: to.x, y: to.y }
    const queue = [a]
    const previous = new Int32Array(this.nodes.length).fill(-1)
    previous[a] = a
    for (let i = 0; i < queue.length && previous[b] < 0; i++) {
      const current = queue[i]
      for (const next of this.nodes[current].links) {
        if (previous[next] >= 0) continue
        previous[next] = current
        queue.push(next)
      }
    }
    // String-pull each route. The distant, still-visible corner is more useful
    // for steering than the center of the neighboring grid cell.
    for (let i = b; i >= 0; i = previous[i]) {
      const node = this.nodes[i]
      if (i === a || clearSegment(this.rocks, from, node, clearance)) {
        return { x: node.x, y: node.y }
      }
    }
    return { x: to.x, y: to.y }
  }
}
