import type { Frame, View } from '../engine/camera'
import type { Effects } from '../engine/effects'
import type { Motion } from '../engine/interpolation'
import { TAU } from '../engine/math'
import type { Point } from '../game/types'
import type { World } from '../game/world'
import { hud, reticle } from '../ui/hud'
import type { Language } from '../ui/locale'
import { copy } from '../ui/locale'
import type { Training } from '../ui/tutorial'
import { searchBeam, sub } from './bathysphere'
import { dimmed, dot, halo, ring, stops } from './draw'
import type { Ctx } from './draw'
import { anchor, buoy, cable, core, crystal, gate, mine } from './entities'
import { jelly, predator } from './fauna'
import { leviathan } from './leviathan'
import { battery, beacon, geyser, lightning, pylon, shock, thicket } from './environment'
import { afterimages, fronts, particles, warning } from './feedback'
import { Ocean } from './ocean'
import { poster } from './poster'
import { Reef } from './reef'
import { arcLight, terrainKey, visibility } from './visibility'

interface DiveFrame {
  world: World
  view: Frame
  motion: Motion
  fx: Effects
  training: Training
  lang: Language
  cursor: Point | null
  alpha: number
}

export class Renderer {
  private ocean = new Ocean()
  private reef?: Reef
  private key = ''
  private prepared?: World
  constructor(private c: Ctx) {}
  private reset(v: View) {
    const zoom = v.scale * v.ratio
    this.c.setTransform(zoom, 0, 0, zoom, 0, 0)
    this.c.lineCap = this.c.lineJoin = 'round'
  }
  title(v: View, t: number) {
    this.reset(v)
    poster(this.c, this.ocean, v, t)
  }
  prepare(w: World) {
    if (this.prepared === w) return
    const key = terrainKey(w)
    if (this.key !== key) {
      this.ocean.prepare(w.depthId)
      this.reef = new Reef(w)
      this.key = key
    }
    this.prepared = w
  }
  dive({ world: w, view: v, motion, fx, training, lang, cursor, alpha }: DiveFrame) {
    this.reset(v)
    this.prepare(w)
    const c = this.c
    const t = w.time,
      p = w.player,
      ship = motion.at(p, alpha)
    const seen = (a: Point, margin = 160, marginY = margin) =>
      a.x > v.x - margin && a.x < v.x + v.w + margin && a.y > v.y - marginY && a.y < v.y + v.h + marginY
    const target = cursor ? w.getTarget(cursor.x + v.x, cursor.y + v.y) : null
    this.ocean.draw(c, v.w, v.h, t, v.x, v.y, false, w.depthId)
    c.save()
    c.translate(-v.x, -v.y)
    for (const k of w.kelp)
      if (seen(k, k.rx + 40, k.ry + 40)) {
        const inside = ((p.x - k.x) / k.rx) ** 2 + ((p.y - k.y) / k.ry) ** 2 <= 1
        thicket(c, k, t, inside)
      }
    this.reef!.draw(c, v, t)
    const tint = ['', '#050e28', '#031426', '#090815', '#020d1f', '#06051b'][w.depthId]
    const veil = stops(
      c.createRadialGradient(ship.x, ship.y, 18, ship.x, ship.y, Math.max(v.h, v.w * 0.63)),
      '#03112700',
      [0.4, tint + '0f'],
      [0.74, tint + '52'],
      tint + '7d',
    )
    c.fillStyle = veil
    c.fillRect(v.x, v.y, v.w, v.h)
    this.reef!.illuminate(c, v, w.waves)
    if (v.w > w.width || v.h > w.height) this.reef!.blendMargins(c, v, w.width, w.height, tint)
    c.save()
    c.globalCompositeOperation = 'lighter'
    halo(c, ship.x, ship.y, 195, '#0b8dbe', 0.22)
    halo(c, ship.x, ship.y, 72, '#ecab52', 0.4)
    c.restore()
    searchBeam(c, ship, t, w.rocks)
    for (const l of w.lights) if (seen(l, l.range)) beacon(c, l, w.rocks, t)
    for (const r of w.vents) if (seen(r, r.height + 100)) geyser(c, r, t, w.depthId === 5)
    for (const a of w.arcs) if (seen(a.a, 285)) lightning(c, motion.at(a.a, alpha), motion.at(a.b, alpha), t)
    if (w.cores.length && seen(w.gate)) gate(c, w.gate, t, w.collected, w.cores.length)
    for (const x of w.crystals) if (!x.broken && seen(x)) crystal(c, x, t)
    for (const a of w.anchors)
      if (seen(a)) {
        if (w.depthId === 5) pylon(c, a, t)
        anchor(c, a, t, Math.hypot(p.x - a.x, p.y - a.y) < w.hookRange)
      }
    const upgrades = w.upgrades,
      twin = upgrades.includes('winch')
    if (w.boss) leviathan(c, w.boss, w.gate, ship, t, motion, alpha)
    for (const j of w.medusae) if (j.alive && seen(j)) jelly(c, j, t)
    if (w.tether)
      cable(c, ship, motion.at(w.tether.target, alpha), w.tether, t, upgrades.includes('thermal'), twin)
    for (const item of w.cores) if (!item.collected && seen(item)) core(c, item, motion.at(item, alpha), t)
    for (const m of w.mines)
      if (m.alive && seen(m)) {
        const pos = motion.at(m, alpha)
        const current = arcLight(m, w.arcs, t)
        const light = w.tether?.target === m ? 1 : visibility(ship, m, w.depthId, w.rocks, current)
        dimmed(c, light, pos.x, pos.y, 76, (g) =>
          m.battery ? battery(g, m, pos, t, current) : mine(g, m, pos, t),
        )
        if (!current && light < 0.7) {
          const blink = (1 - light) * (0.45 + 0.2 * Math.sin(t * 5 + m.y))
          const color = m.battery ? '#51daff' : '#ff5542'
          halo(c, pos.x, pos.y, 14, color, blink)
          c.save()
          c.globalAlpha = blink
          dot(c, pos.x, pos.y, 2.34, m.battery ? '#acfbff' : '#ffa762')
          c.restore()
        }
      }
    for (const e of w.enemies)
      if (e.alive && seen(e, e.state === 'telegraph' ? 540 : 160)) {
        const pos = motion.at(e, alpha)
        const current = arcLight(e, w.arcs, t)
        const light = visibility(ship, e, w.depthId, w.rocks, current)
        predator(c, e, pos, t, light, motion, alpha, current)
      }
    for (const b of w.decoys) if (seen(b)) buoy(c, motion.at(b, alpha), b, t, upgrades.includes('siren'))
    for (const pulse of w.shockwaves) shock(c, pulse, v)
    afterimages(c, fx, t)
    if (p.invulnerable > 0) {
      ring(c, ship.x, ship.y, 34, '#95fff2ab', 2, t * 4, t * 4 + TAU * 0.82)
      halo(c, ship.x, ship.y, 51, '#65ffd3', 0.43)
    }
    if (p.charge > 0) {
      const radius = 53 - p.charge * 15
      halo(c, ship.x, ship.y, 102, '#44ffff', 0.16 + p.charge * 0.45)
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (TAU * i) / 3
        ring(c, ship.x, ship.y, radius, '#88fff2', 1.9, a, a + (TAU * p.charge) / 3)
        if (upgrades.includes('capacitor')) {
          const b = -a + TAU / 6
          ring(c, ship.x, ship.y, radius + 7, '#ffca62', 3.14, b, b + (TAU * p.charge) / 3)
          halo(
            c,
            ship.x + Math.cos(b) * (radius + 7),
            ship.y + Math.sin(b) * (radius + 7),
            17,
            '#ffa935',
            0.88,
          )
        }
      }
    }
    if (p.hp > 0)
      sub(c, ship.x, ship.y, ship.angle, 0.258, t, {
        thrust: p.thrust,
        charge: p.charge,
        armor: upgrades.includes('titanium'),
        twin,
        ghost: p.ghostReady,
      })
    fronts(c, w.waves, alpha, upgrades)
    particles(c, fx, v, copy[lang], ship)
    c.restore()
    warning(c, fx, v, p.pressure, p.dashTime)
    if (cursor && w.boss?.state !== 'dissolving') {
      hud(c, w, v, training, lang)
      reticle(c, v, w, cursor, target, lang)
    }
  }
}
