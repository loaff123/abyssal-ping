import { describe, expect, it } from 'vitest'
import { clearAt, clearSegment, distance, inside, moveBody } from '../src/game/geometry'
import { World } from '../src/game/world'
import type { GameInput, Point } from '../src/game/types'

const idle: GameInput = {
  aimX: 800,
  aimY: 360,
  moveX: 0,
  moveY: 0,
  dash: false,
  decoy: false,
  pingHeld: false,
  hookHeld: false,
}

describe.each([1, 2, 3, 4, 5] as const)('Depth %i bathymetry', (depth) => {
  it('has non-degenerate, non-self-intersecting reefs and clear spawns', () => {
    const w = new World([], depth)
    expect(w.cores).toHaveLength([3, 3, 4, 4, 0][depth - 1])
    for (const rock of w.rocks) {
      expect(rock.length).toBeGreaterThan(8)
      for (let i = 0; i < rock.length; i++) {
        const a = rock[i],
          b = rock[(i + 1) % rock.length]
        expect(a.x).toBeGreaterThanOrEqual(0)
        expect(a.x).toBeLessThanOrEqual(w.width)
        expect(a.y).toBeGreaterThanOrEqual(0)
        expect(a.y).toBeLessThanOrEqual(w.height)
        expect(distance(a, b)).toBeGreaterThan(5)
        for (let j = i + 2; j < rock.length; j++) {
          if (i === 0 && j === rock.length - 1) continue
          const c = rock[j],
            d = rock[(j + 1) % rock.length]
          expect(clearSegment([[a, b]], c, d)).toBe(true)
        }
      }
    }
    const objects = [...w.cores, ...w.anchors, ...w.enemies, ...w.mines, ...w.crystals, ...w.medusae]
    expect(new Set(objects.map((o) => o.id)).size).toBe(objects.length)
    for (const item of objects) {
      expect(clearAt(w.rocks, item, 'radius' in item ? Math.max(item.radius, 25) : 25), item.id).toBe(true)
      for (const other of objects) {
        if (item !== other) expect(distance(item, other), item.id + ' near ' + other.id).toBeGreaterThan(60)
      }
    }
    expect(clearAt(w.rocks, w.player, 108)).toBe(true)
    expect(clearAt(w.rocks, w.gate, w.gate.radius + 12)).toBe(true)
    for (const light of w.lights) expect(clearAt(w.rocks, light, 5), JSON.stringify(light)).toBe(true)
    for (const vent of w.vents) {
      const end = { x: vent.x, y: vent.y - vent.height }
      expect(
        clearAt(w.rocks, vent, 5) && clearAt(w.rocks, end, 5) && clearSegment(w.rocks, vent, end),
        JSON.stringify(vent),
      ).toBe(true)
    }
  })

  it('flood-fills a 24 px hull independently of the pursuit graph', () => {
    const w = new World([], depth)
    const stride = 24,
      cols = Math.ceil(w.width / stride)
    const index = (p: Point) => Math.round(p.x / stride) + Math.round(p.y / stride) * cols
    const queue = [index(w.player)]
    const seen = new Set(queue)
    const point = (cell: number) => ({ x: (cell % cols) * stride, y: Math.floor(cell / cols) * stride })
    for (let i = 0; i < queue.length; i++) {
      const n = queue[i]
      for (const j of [n - 1, n + 1, n - cols, n + cols]) {
        if (seen.has(j)) continue
        const q = point(j)
        if (q.x < 0 || q.y < 0 || q.x >= w.width || q.y >= w.height) continue
        if (clearAt(w.rocks, q, 24) && clearSegment(w.rocks, point(n), q, 24)) {
          queue.push(j)
          seen.add(j)
        }
      }
    }
    for (const objective of [...w.cores, w.gate, ...w.anchors, ...w.medusae]) {
      expect(seen.has(index(objective)), JSON.stringify(objective)).toBe(true)
    }
  })

  it('does not tunnel out of the arena at any launch heading', () => {
    const w = new World([], depth)
    for (let i = 0; i < 64; i++) {
      const angle = (i * Math.PI) / 32
      const shot = {
        x: w.player.x,
        y: w.player.y,
        vx: Math.cos(angle) * 1950,
        vy: Math.sin(angle) * 1950,
        radius: 14,
      }
      for (let n = 0; n < 90; n++) moveBody(shot, 1 / 60, w.rocks)
      expect(shot.x).toBeGreaterThan(0)
      expect(shot.x).toBeLessThan(w.width)
      expect(shot.y).toBeGreaterThan(0)
      expect(shot.y).toBeLessThan(w.height)
      expect(w.rocks.some((rock) => inside(rock, shot))).toBe(false)
      expect(clearAt(w.rocks, shot, 13.9)).toBe(true)
    }
  })
})

describe('A complete dive', () => {
  it.each([2, 3, 4] as const)(
    'reaches every core and lock in Depth %i with digital steering and a standard hook',
    (depth) => {
      const w = new World([], depth)
      const route: string[] = []
      let controls = idle
      for (let i = 0; i < 60 * 50 && w.status === 'playing'; i++) {
        if (i % 4 === 0) {
          const p = w.player
          const target =
            w.cores.filter((c) => !c.collected).sort((a, b) => distance(p, a) - distance(p, b))[0] ?? w.gate
          const waypoint = w.waypointTo(target)
          const dx = waypoint.x - p.x,
            dy = waypoint.y - p.y
          const threshold = Math.max(8, Math.hypot(dx, dy) * 0.24)
          const hook = 'kind' in target && w.getTarget(target.x, target.y) === target
          const axis = (v: number) => (hook || Math.abs(v) < threshold ? 0 : Math.sign(v))
          controls = {
            ...idle,
            moveX: axis(dx),
            moveY: axis(dy),
            aimX: target.x,
            aimY: target.y,
            hookPressed: hook && !w.tether,
            hookReleased: true,
          }
        }
        w.step(controls)
        for (const event of w.consumeEvents())
          if (event.type === 'gate' || event.type === 'core') route.push(event.type)
      }
      const state = JSON.stringify({
        x: w.player.x,
        y: w.player.y,
        remaining: w.cores.filter((c) => !c.collected),
        hp: w.player.hp,
      })
      expect(w.status, state).toBe('upgrade')
      expect(w.collected).toBe(w.cores.length)
      expect(route).toEqual([...w.cores.map(() => 'core'), 'gate'])
    },
  )

  it('leaves the launch basin safe while reading the first badges', () => {
    const w = new World()
    for (let i = 0; i < 60 * 18; i++) w.step(idle)
    expect(w.player.hp).toBe(100)
    expect(w.alert).toBe(0)
    expect(w.enemies.every((e) => e.alive && e.state === 'patrol')).toBe(true)
    expect(w.mines.every((m) => m.alive)).toBe(true)
    expect(w.consumeEvents()).toHaveLength(0)
  })

  it.each(['123', '132', '213', '231', '312', '321'])(
    'takes route %s and enters the gate with only WASD and the winch',
    (order) => {
      const w = new World()
      const events: string[] = []
      const route = order.split('').map((n) => w.cores[Number(n) - 1])
      for (const objective of [...route, w.gate]) {
        let controls = idle
        for (let step = 0; step < 900; step++) {
          if (w.status !== 'playing' || ('collected' in objective && objective.collected)) break
          // No teleport, invincibility, analog steering, or perfect reaction time.
          if (step % 6 === 0) {
            const waypoint = w.waypointTo(objective)
            const dx = waypoint.x - w.player.x,
              dy = waypoint.y - w.player.y
            const hook = 'collected' in objective && w.getTarget(objective.x, objective.y) === objective
            const threshold = Math.hypot(dx, dy) * 0.33
            const axis = (v: number) => (hook || Math.abs(v) < threshold ? 0 : Math.sign(v))
            controls = {
              ...idle,
              moveX: axis(dx),
              moveY: axis(dy),
              aimX: objective.x,
              aimY: objective.y,
              hookHeld: hook,
            }
          }
          w.step(controls)
          events.push(...w.consumeEvents().map((e) => e.type))
        }
        if ('collected' in objective) {
          expect(objective.collected, JSON.stringify({ goal: objective.id, player: w.player })).toBe(true)
          expect(w.gate.open).toBe(w.collected === 3)
          expect(w.player.pressure).toBe(100)
        }
      }
      expect(w.status).toBe('upgrade')
      expect(w.player.hp).toBeGreaterThan(0)
      expect(w.player.pressure).toBe(100)
      expect(events.filter((t) => t === 'core')).toHaveLength(3)
      expect(events.filter((t) => t === 'gate')).toHaveLength(1)
      const elapsed = w.time
      w.step(idle)
      expect(w.time).toBe(elapsed)
    },
  )

  it('keeps the gate locked before all three pickups', () => {
    const w = new World()
    Object.assign(w.player, { x: w.gate.x, y: w.gate.y })
    w.step(idle)
    expect(w.status).toBe('playing')
    expect(w.gate.open).toBe(false)
  })
})
