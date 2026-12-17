import type { Point, UpgradeId, Wave } from '../game/types'
import { clamp, lerp, rng, TAU } from '../engine/math'
import type { Effects, Burst } from '../engine/effects'
import { dot, halo, label, line, oval, path, ring, stops } from './draw'
import type { Ctx } from './draw'
import { sub } from './bathysphere'
import type { Frame } from '../engine/camera'
import type { Copy } from '../ui/locale'

const spectrum: Record<Wave['kind'], string> = {
  decoy: '#b483ff',
  ghost: '#a1ccff',
  ping: '#39e7ff',
  over: '#39e7ff',
  refract: '#d38cff',
  ricochet: '#55ffb9',
}
export function fronts(c: Ctx, waves: Wave[], alpha: number, upgrades: UpgradeId[]) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (const w of waves) {
    const r = Math.min(w.maxRadius, w.radius - ((1 - alpha) * w.speed) / 60)
    if (r <= 1 || w.radius > w.maxRadius + 32) continue
    const lure = w.kind === 'decoy'
    const hue = spectrum[w.kind]
    const a = w.angle - w.halfAngle,
      b = w.angle + w.halfAngle
    const fade = clamp((w.maxRadius - r) / 70)
    c.globalAlpha = fade * (lure ? 0.58 : 0.93)
    const g = stops(
      c.createRadialGradient(w.x, w.y, Math.max(0, r - (lure ? 21 : 87)), w.x, w.y, r),
      hue + '00',
      [0.69, hue + '1d'],
      [0.96, hue + '5c'],
      hue + '97',
    )
    c.beginPath()
    c.moveTo(w.x, w.y)
    c.arc(w.x, w.y, r, a, b)
    c.fillStyle = g
    c.fill()
    ring(c, w.x, w.y, r, hue + '26', 13, a, b)
    ring(c, w.x, w.y, r, hue + '94', 4, a, b)
    ring(c, w.x, w.y, r, lure ? '#fddfff' : '#c9ffff', 1.6, a, b)
    if (r > 13) ring(c, w.x, w.y, r - 11, hue + 'b0', 1.1, a, b)
    if (lure) continue
    const charged = w.kind === 'over' && upgrades.includes('capacitor')
    const echo = (w.kind === 'ping' || w.kind === 'ghost') && upgrades.includes('harmonic')
    if (r > 25 && (charged || echo || w.kind === 'refract')) {
      ring(c, w.x, w.y, r - 23, charged ? '#ffb14cce' : '#d789ffb6', charged ? 2.4 : 1.67, a, b)
    }
    if (w.kind === 'ricochet' || w.kind === 'refract') {
      const power = clamp(1 - w.age * 1.58)
      halo(c, w.x, w.y, 78, hue, 0.89 * power)
      halo(c, w.x, w.y, 142, hue, 0.72 * power, 7)
    }
    if (w.halfAngle < Math.PI) {
      for (const rad of [a, b]) {
        line(c, w.x, w.y, w.x + Math.cos(rad) * r, w.y + Math.sin(rad) * r, hue + '8a', 1.05)
      }
    }
    const ticks = Math.ceil(((b - a) * r) / 15)
    for (let i = 0; i < ticks; i++) {
      const t = a + ((b - a) * (i + 0.5)) / ticks
      const dx = Math.cos(t),
        dy = Math.sin(t),
        len = i % 6 === 0 ? 15 : 5
      line(
        c,
        w.x + dx * (r - 4),
        w.y + dy * (r - 4),
        w.x + dx * (r - 4 - len),
        w.y + dy * (r - 4 - len),
        '#eafff1b0',
        1,
      )
      if (i % 14 === 0) halo(c, w.x + dx * r, w.y + dy * r, 19, hue, 0.73)
    }
  }
  c.restore()
}

export function afterimages(c: Ctx, fx: Effects, t: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < fx.trail.length; i += 2) {
    const a = fx.trail[i]
    c.globalAlpha = 0.32 * (1 - a.age / 0.21)
    c.save()
    c.translate(a.x, a.y)
    c.rotate(a.angle)
    c.scale(1 + a.age * 1.6, 1 - a.age * 0.93)
    sub(c, 0, 0, 0, 0.235, t)
    halo(c, 0, 0, 46, '#45ebff', 0.65)
    ring(c, -6, -2, 18, '#63ffff9d', 2, 1.8, 4.3)
    ring(c, -6, 2, 18, '#ff72977d', 2, 1.8, 4.3)
    c.restore()
  }
  c.restore()
}

function pressureRing(c: Ctx, b: Burst) {
  const f = b.age / b.life
  const u = clamp(f * (b.type === 'slam' || b.type === 'core' ? 1.83 : 1.08))
  if (u >= 1) return
  const r = 5 + (b.radius - 5) * (1 - (1 - u) ** 2)
  const impact = [
    'slam',
    'hit',
    'thermal',
    'nova',
    'explosion',
    'siren',
    'titanium',
    'overload',
    'interrupt',
    'armorBreak',
    'nodeBreak',
    'capacitor',
  ].includes(b.type)
  c.globalAlpha = (1 - u) ** 1.25 * (impact ? 1 : 0.68)
  halo(c, b.x, b.y, r + 26, b.color, 0.64)
  ring(c, b.x, b.y, r, b.color + '44', impact ? 13 : 4)
  ring(c, b.x, b.y, r, b.color, impact ? 3.2 : 1.3)
  if (impact || b.type === 'core' || b.type === 'gate') {
    ring(c, b.x, b.y, r * 0.69, '#f1ffff', 2)
    ring(c, b.x, b.y, r * 0.93, '#ffffffba', 0.94)
    halo(c, b.x, b.y, 40, b.color, 0.98)
    halo(c, b.x, b.y, r + 47, '#fceec6', 1 - u, 5)
  }
  if (b.type === 'fire') {
    const length = b.target ? 46 : 196
    const x = b.x + Math.cos(b.angle) * length,
      y = b.y + Math.sin(b.angle) * length
    line(c, b.x, b.y, x, y, b.color, 1.8)
    halo(c, x, y, 14, b.color, 1)
  }
  if (b.type === 'armorBreak' || b.type === 'nodeBreak') {
    for (const side of [-1, 1]) {
      c.save()
      c.translate(b.x + side * r * 0.73, b.y - r * 0.43 + f * f * 60)
      c.rotate(side * f * 6 + b.angle)
      c.scale(side * (1 - f), 1 - f)
      path(
        c,
        'M-19 -2L-22 -17L-9 -15L-3 -22L14 -14L22 1L3 -6L5 1L-8 -5Z',
        b.type === 'armorBreak' ? '#db642e' : '#ba3bc2',
        '#ffd269',
        1.74,
      )
      path(c, 'M-15 -14L-9 -8L3 -14L13 -11', undefined, '#fff7a5', 1.32)
      c.restore()
    }
  }
}

/** A fast blue pressure front and a delayed gold return cross the arena
 * while the extracted heart traces a short arc back to the bathysphere. */
function release(c: Ctx, b: Burst, v: Frame, ship: Point) {
  c.save()
  const { age, x, y } = b
  const duration = b.life
  const energy = clamp(1 - age / duration) ** 1.6
  const rand = rng(2176)
  c.globalAlpha = energy
  const far = Math.hypot(v.w, v.h)
  const field = stops(
    c.createRadialGradient(x, y, 5, x, y, far * 0.83),
    '#ffda7865',
    '#23dbff3f',
    '#296cff2f',
    '#092ebf04',
  )
  c.fillStyle = field
  c.fillRect(v.x, v.y, v.w, v.h)
  halo(c, x, y, 463, '#fff7bd', 0.48 * energy)
  halo(c, x, y, far, '#43d7ff', 0.61 * energy, 11)
  halo(c, x, y, 14, '#ffcd74', 0.65 * energy, far)
  for (let i = 0; i < 86; i++) {
    const a = (i * TAU) / 86 + rand() * 0.063
    const length = far * (0.08 + rand() * 0.55)
    const d = 49 + age * (179 + rand() * 431)
    c.save()
    c.translate(x, y)
    c.rotate(a)
    const color = i % 3 === 0 ? '#ffa329' : '#3ddaff'
    c.fillStyle = stops(c.createLinearGradient(d, 0, d + length, 0), color + '63', color + '00')
    c.beginPath()
    c.moveTo(d, 0)
    c.lineTo(d + length, -rand() * 13)
    c.lineTo(d + length, rand() * 16)
    c.fill()
    c.restore()
  }
  for (let i = 0; i < 3; i++) {
    const r = 44 + (age + 0.043) * far * (1.12 - i * 0.23)
    const color = i === 1 ? '#52eaff' : '#ffce71'
    ring(c, x, y, r, color + '40', 23)
    ring(c, x, y, r, color, 4.2)
    ring(c, x, y, r - 11, '#cffbffce', 1.67)
    for (let j = 0; j < 65; j++) {
      const a = (j * TAU) / 65
      const d = r - rand() * 43
      line(c, x + r * Math.cos(a), y + r * Math.sin(a), x + d * Math.cos(a), y + d * Math.sin(a), color, 1.5)
    }
  }
  const f = clamp(age / 0.59)
  c.globalAlpha = clamp(4 * (1 - f))
  c.translate(lerp(x, ship.x, f), lerp(y, ship.y, f) - 81 * Math.sin(f * Math.PI))
  halo(c, 0, 0, 87, '#ffaf31', 0.97)
  c.rotate(f * TAU)
  path(c, 'M0 -27L17 -3L0 24L-17 -3Z', '#ffb03d', '#fff7a7', 2.7)
  path(c, 'M0 -22L9 -4L0 20L-10 -4Z', '#fffaaa')
  c.restore()
}

export function particles(c: Ctx, fx: Effects, v: Frame, s: Copy, ship: Point) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (const b of fx.bursts) {
    pressureRing(c, b)
    if (b.type === 'heartRip') release(c, b, v, ship)
  }
  for (const p of fx.particles) {
    if (p.x < v.x - 5 || p.x > v.x + v.w + 5 || p.y < v.y - 5 || p.y > v.y + v.h + 5) continue
    const u = p.age / p.life
    const r = p.size * (1 - 0.35 * u)
    c.globalAlpha = (1 - u) * (p.style === 'bubble' ? 0.72 : 0.9)
    if (p.style === 'bubble') {
      oval(c, p.x, p.y, r, r * 0.9, undefined, p.color, 0.68)
      dot(c, p.x - r * 0.3, p.y - r * 0.45, r * 0.35, p.color)
    } else if (p.style === 'spark') {
      line(c, p.x - p.vx * 0.024, p.y - p.vy * 0.024, p.x, p.y, p.color, r * 0.7)
      if (p.size > 2.7) halo(c, p.x, p.y, r * 4, p.color, 0.74)
    } else {
      c.fillStyle = p.color
      c.beginPath()
      c.moveTo(p.x, p.y)
      c.lineTo(p.x - p.vx * 0.015 + r, p.y - p.vy * 0.019)
      c.lineTo(p.x + r, p.y + r)
      c.fill()
    }
  }
  c.globalCompositeOperation = 'source-over'
  c.shadowColor = '#021420'
  c.shadowBlur = 6
  for (const b of fx.bursts) {
    const u = b.age / b.life
    const x = clamp(b.x, v.x + 76, v.x + v.w - 76)
    const y = clamp(b.y - (b.type === 'slam' ? 83 : 41) - u * 38, v.y + 99, v.y + v.h - 108)
    c.globalAlpha = clamp((1 - u) * 3)
    if (b.type === 'slam') {
      label(c, 'SLAM ×' + b.combo, x, y, '#ffde85', 26 + 5 * clamp(1 - u * 4), 'center', true, true)
      label(c, '+' + b.amount, x, y + 22, '#cafffc', 16, 'center', true, true)
    } else if (b.type === 'core') {
      label(c, s.core + '  +500', x, y, '#ffe6a0', 17, 'center', true)
    } else if (b.type === 'hit') {
      label(c, '−' + b.amount, x, y, '#ff9aa7', 18, 'center', true, true)
    } else if (b.type === 'gate') {
      label(c, '◇  ' + s.unlocked + '  ◇', v.x + v.w / 2, v.y + 91, '#a8fff5', 19, 'center', true)
    } else if (b.type === 'bossHit' || b.type === 'heal' || b.type === 'siphon') {
      const heal = b.type !== 'bossHit'
      label(
        c,
        (heal ? '+' : '−') + b.amount,
        x,
        clamp(b.y + 37 - u * 23, v.y + 121, v.y + v.h - 121),
        heal ? '#8affb4' : '#ffdc93',
        19,
        'center',
        true,
        true,
      )
    } else if (b.type === 'armorBreak' || b.type === 'overload' || b.type === 'interrupt') {
      label(
        c,
        s[b.type],
        x,
        b.type === 'interrupt' ? Math.max(y - 34, v.y + 129) : y,
        b.type === 'armorBreak' ? '#ffcb76' : '#90faff',
        17,
        'center',
        true,
      )
    }
  }
  c.restore()
}

export function warning(c: Ctx, fx: Effects, view: Frame, reserve: number, dash: number) {
  const { w, h } = view
  if (fx.damage <= 0 && fx.flash <= 0 && reserve > 20 && !dash) return
  c.save()
  if (fx.flash > 0) {
    c.fillStyle = 'rgba(100,238,255,' + fx.flash + ')'
    c.fillRect(0, 0, w, h)
  }
  const alarm = fx.damage > 0
  if (alarm || reserve <= 20 || dash) {
    const low = reserve <= 20
    const color = alarm ? '#ff1438' : low ? '#a5eeff' : '#39e7ff'
    c.globalAlpha = alarm ? fx.damage * 1.68 : low ? 0.22 : 0.16
    c.fillStyle = stops(
      c.createRadialGradient(w * 0.5, h * 0.5, h * 0.18, w * 0.5, h * 0.5, w * 0.57),
      color + '00',
      [0.46, color + '0c'],
      color,
    )
    c.fillRect(0, 0, w, h)
    if (alarm || low) {
      const r = rng(331)
      c.save()
      for (let k = 0; k < 4; k++) {
        c.save()
        c.translate(k % 2 ? w : 0, k > 1 ? h : 0)
        c.scale(k % 2 ? -1 : 1, k > 1 ? -1 : 1)
        for (let i = 0; i < (alarm ? 4 : 19); i++) {
          let x = r() * w * 0.27,
            y = 0
          for (let j = 0; j < 4; j++) {
            const xx = x + r() * 41 - 12,
              yy = y + r() * (alarm ? 43 : 17)
            line(c, x, y, xx, yy, '#d5f9ffae', 1.6 - j * 0.32)
            line(c, xx, yy, xx + r() * 21, yy + r() * 4, '#dbf4ff9c', 0.84)
            x = xx
            y = yy
          }
        }
        c.restore()
      }
      c.restore()
    }
  }
  c.restore()
}
