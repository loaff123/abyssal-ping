import type { GameEvent, Player, Point, WorldState } from '../game/types'
import { rng, TAU } from './math'

export interface Particle extends Point {
  vx: number
  vy: number
  life: number
  age: number
  color: string
  size: number
  style: 'bubble' | 'spark' | 'shard'
  seeking?: boolean
}
export interface Burst extends GameEvent {
  age: number
  life: number
  color: string
  radius: number
}
export interface Wake extends Point {
  age: number
  angle: number
}

const ice = '#89fffa',
  gold = '#ffdc68',
  orange = '#ff8045',
  red = '#ff4c73'
const kinds: Partial<Record<GameEvent['type'], [number, number, string, number]>> = {
  // Lifetime, pressure radius, hue and fragment count.
  slam: [0.98, 142, '#ffce77', 80],
  dash: [0.42, 72, ice, 29],
  hit: [0.58, 60, red, 39],
  crystal: [0.54, 42, '#cfa4ff', 23],
  explosion: [0.7, 136, orange, 68],
  core: [1.04, 86, gold, 40],
  gate: [1.72, 198, ice, 74],
  throw: [0.26, 26, '#ccbcff', 9],
  pulse: [0.35, 38, '#ccbcff', 6],
  fire: [0.19, 39, ice, 13],
  latch: [0.28, 32, ice, 15],
  whip: [0.42, 53, '#ffbd61', 14],
  echo: [0.46, 37, ice, 2],
  over: [0.51, 120, '#68f6ff', 40],
  ping: [0.26, 42, ice, 9],
  nova: [0.63, 185, ice, 74],
  thermal: [0.76, 186, orange, 86],
  siren: [0.85, 242, '#dfa3ff', 53],
  titanium: [0.57, 158, '#bfdcff', 39],
  defeat: [1.14, 186, red, 91],
  harmonic: [0.66, 60, '#6dfaff', 16],
  ricochet: [0.42, 48, '#89c8ff', 15],
  siphon: [0.93, 93, '#80ffb0', 44],
  capacitor: [0.49, 115, '#ffc869', 47],
  refract: [0.62, 81, '#db9dff', 26],
  heal: [0.78, 69, '#9df9cf', 34],
  block: [0.38, 47, '#ffbc6c', 19],
  armorBreak: [0.81, 105, '#ffa665', 54],
  overload: [0.73, 160, '#97caff', 76],
  interrupt: [1.1, 290, ice, 101],
  nodeBreak: [0.86, 123, '#fa97e9', 67],
  bossHit: [0.54, 79, '#fbd7ff', 24],
  heartRip: [1.44, 350, gold, 190],
  dissolve: [1.26, 121, '#68ecff', 54],
}
export class Effects {
  private random = rng(0x07ac52)
  particles: Particle[] = []
  bursts: Burst[] = []
  trail: Wake[] = []
  damage = 0
  flash = 0
  slamCount = 0
  private nozzle = 0

  emit(e: GameEvent) {
    const kind = kinds[e.type]
    if (!kind) return
    let [life, radius, color, count] = kind
    if (e.type === 'hit') this.damage = 0.49
    if (e.type === 'slam') {
      this.flash = 0.19
      this.slamCount++
    }
    if (e.type === 'over') this.flash = 0.095
    if (e.type === 'echo')
      color = e.target === 'enemy' || e.target === 'mine' ? red : e.target === 'core' ? gold : ice
    this.bursts.push({ ...e, life, radius, age: 0, color })
    const rand = this.random
    const seeking = e.type === 'siphon' || e.type === 'heal'
    const fracture = e.type === 'nodeBreak' || e.type === 'armorBreak'
    for (let j = 0; j < count; j++) {
      let a = rand() * TAU
      if (e.type === 'fire' || e.type === 'ping') a = e.angle + (rand() - 0.5) * 1.1
      if (e.type === 'dash' || (e.type === 'slam' && j % 2 === 0))
        a = e.angle + Math.PI + (rand() - 0.5) * 1.52
      const speed = ((0.27 + rand() ** 2 * 2.65) * radius) / Math.min(1, life)
      const bubble = !seeking && !fracture && j % 3 === 1
      const scatter = seeking ? 21 + rand() * 40 : 0
      this.add({
        x: e.x + Math.cos(a) * scatter,
        y: e.y + Math.sin(a) * scatter,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        age: 0,
        life: seeking ? 0.52 + rand() * 0.39 : 0.17 + rand() * life * 1.14,
        color: bubble ? '#bbfaff' : e.type === 'dissolve' && j % 4 === 0 ? gold : color,
        size: 0.62 + rand() * (fracture ? 4.8 : 2.66),
        style: bubble ? 'bubble' : fracture || j % 4 === 0 ? 'shard' : 'spark',
        seeking,
      })
    }
  }
  private add(p: Particle) {
    if (this.particles.length < 680) this.particles.push(p)
  }
  private exhaust(p: Player, speed: number) {
    const rand = this.random
    const dash = p.dashTime > 0
    const a = speed > 26 ? Math.atan2(p.vy, p.vx) : p.angle
    const side = rand() < 0.5 ? -1 : 1
    const x = p.x - Math.cos(a) * 22 - Math.sin(a) * side * 5
    const y = p.y - Math.sin(a) * 22 + Math.cos(a) * side * 5
    const direction = a + (rand() - 0.5) * (dash ? 0.79 : 0.59)
    const v = dash ? 160 + rand() * 360 : 27 + rand() * 112
    this.add({
      x: x + rand() * 4,
      y: y + rand() * 4,
      vx: -Math.cos(direction) * v,
      vy: -Math.sin(direction) * v,
      life: 0.29 + rand() * 0.55,
      age: 0,
      color: '#adf9ff',
      size: rand() * (dash ? 3.3 : 1.74) + 0.55,
      style: rand() > 0.3 ? 'bubble' : 'spark',
    })
  }
  tick(w: WorldState, dt: number) {
    this.damage = Math.max(0, this.damage - dt)
    this.flash = Math.max(0, this.flash - dt)
    this.trail = this.trail.filter((a) => (a.age += dt) < 0.21)
    this.bursts = this.bursts.filter((b) => (b.age += dt) < b.life)
    const p = w.player
    const speed = Math.hypot(p.vx, p.vy)
    if (p.dashTime > 0 || speed > 510) this.trail.push({ x: p.x, y: p.y, angle: p.angle, age: 0 })
    this.nozzle += dt * (p.dashTime > 0 ? 490 : p.thrust * 53 + speed * 0.072 + 3)
    while (this.nozzle > 1) {
      this.nozzle--
      this.exhaust(p, speed)
    }
    for (const body of [...w.enemies, ...w.mines]) {
      if (!body.flight) continue
      for (let i = 0; i < 4; i++)
        this.add({
          x: body.x + this.random() * 8 - 4,
          y: body.y + this.random() * 8 - 4,
          vx: -body.vx * 0.1,
          vy: -body.vy * 0.1,
          age: 0,
          life: 0.12 + this.random() * 0.2,
          color: orange,
          size: 1 + this.random() * 2,
          style: 'spark',
        })
    }
    const drag = Math.exp(-dt * 3.54)
    this.particles = this.particles.filter((p) => {
      p.age += dt
      if (p.age >= p.life) return false
      if (p.seeking && p.age > 0.095) {
        const t = Math.min(1, dt / Math.max(0.001, p.life - p.age))
        p.x += (w.player.x - p.x) * t * 1.5
        p.y += (w.player.y - p.y) * t * 1.5
        p.vx *= 0.89
        p.vy *= 0.89
      }
      p.vx *= drag
      p.vy = p.vy * drag - (p.style === 'bubble' ? 135 : 15) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      return true
    })
  }
}
