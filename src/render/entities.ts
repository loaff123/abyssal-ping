import type { Anchor, Core, Crystal, Decoy, Enemy, Gate, Mine, Point, Tether } from '../game/types'
import { clamp, TAU } from '../engine/math'
import { dot, halo, label, line, oval, path, ring, stops } from './draw'
import type { Ctx } from './draw'

const ice = '#a8fff7',
  gold = '#ffdc78'
export function brackets(c: Ctx, x: number, y: number, r: number, color: string, strong = false) {
  c.save()
  c.translate(x, y)
  c.lineWidth = strong ? 2 : 1
  c.strokeStyle = color
  c.beginPath()
  for (let i = 0; i < 4; i++) {
    c.moveTo(-r, -r + 7)
    c.lineTo(-r, -r + 2)
    c.lineTo(-r + 2, -r)
    c.lineTo(-r + 7, -r)
    c.rotate(Math.PI / 2)
  }
  c.stroke()
  c.restore()
}

export function core(c: Ctx, item: Core, pos: Point, t: number) {
  c.save()
  c.translate(pos.x, pos.y + Math.sin(t * 2 + item.y) * 3)
  const f = 0.5 + 0.5 * Math.sin(t * 3)
  halo(c, 0, 0, 98 + 20 * f, '#ffaa26', 0.38 + item.glow * 0.37)
  halo(c, 0, 0, 50, '#ffec71', 0.73)
  c.save()
  c.globalCompositeOperation = 'lighter'
  halo(c, 0, 0, 8, '#ffda76', 0.42, 97)
  halo(c, 0, 0, 72, '#ffe399', 0.58, 2)
  for (let i = 0; i < 2; i++) {
    const sign = i === 0 ? -1 : 1
    c.save()
    c.rotate(sign * (0.49 + 0.18 * Math.sin(t * 2)))
    const rx = 29 + i * 4,
      ry = 10 + i * 2
    oval(c, 0, 0, rx, ry, undefined, '#ffd477bc', 1.2)
    const a = t * sign * 1.7
    dot(c, rx * Math.cos(a), ry * Math.sin(a), 1.88, '#fff6bf')
    c.restore()
    ring(c, 0, 0, 36, '#ffcd6aca', 1.1, sign * t, sign * t + 1.55)
    ring(c, 0, 0, 29 + f * 10, '#ffdb8061', 0.8)
  }
  c.restore()
  // Project a slowly rotating five-sided bipyramid.
  for (let i = 0; i < 5; i++) {
    const a = t * 1.3 + (i * TAU) / 5,
      b = a + TAU / 5
    if (Math.sin((a + b) / 2) < 0 && Math.sin(a) < 0 && Math.sin(b) < 0) continue
    const x1 = 14 * Math.cos(a),
      y1 = 3 * Math.sin(a) - 4
    const x2 = 14 * Math.cos(b),
      y2 = 3 * Math.sin(b) - 4
    for (const sign of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, 21 * sign)
      c.lineTo(x1, y1)
      c.lineTo(x2, y2)
      c.closePath()
      const k = 0.5 + 0.5 * Math.cos(a - 0.1)
      c.fillStyle = 'hsl(' + (35 + 16 * k) + ' 100% ' + (53 + 34 * k - sign * 7) + '%)'
      c.fill()
      c.strokeStyle = '#fff5b2'
      c.lineWidth = 1
      c.stroke()
    }
  }
  dot(c, 0, -3, 3, '#ffffed')
  for (let i = 0; i < 8; i++) {
    const u = (t * 0.37 + i * 0.277) % 1
    c.globalAlpha = 1 - u
    dot(c, Math.sin(i * 5 + t) * 20, 8 - 74 * u, i % 2 ? 0.95 : 1.46, gold)
  }
  c.restore()
}

export function anchor(c: Ctx, a: Anchor, t: number, inRange: boolean) {
  const f = 0.5 + 0.5 * Math.sin(t * 2.7 + a.x * 0.23)
  c.save()
  c.translate(a.x, a.y)
  halo(c, 0, 0, 56 + f * 14, '#21f8ae', 0.34 + a.glow * 0.43)
  for (let side = -1; side <= 1; side += 2) {
    c.save()
    c.scale(side, 1)
    const u = Math.sin(t * 1.66 + a.x + side) * 3
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 4 + u
      const y = 29 + Math.sin(i * 11) * 7
      c.beginPath()
      c.moveTo(0, 12)
      c.bezierCurveTo(x, -1, x - 12 + u, y - 4, x, y)
      c.strokeStyle = i % 2 ? '#2ad8a4ad' : '#67f8bbcc'
      c.lineWidth = 1.4
      c.stroke()
      dot(c, x, y, 1.3, '#61e3d4')
    }
    path(c, 'M0 18Q-22 8 -17 -9Q-16 2 -10 3Q-14 -9 -7 -14Q-11 0 0 13Z', '#0a7d6e', '#45ecac', 1)
    path(c, 'M-12 8Q-24 7 -24 -5M-16 3Q-21 -4 -22 -14', undefined, '#6ff0c6', 1.4)
    dot(c, -22, -14, 1.6, '#b4ffcb')
    c.restore()
  }
  c.save()
  c.rotate(Math.PI / 4)
  c.fillStyle = '#06383d'
  c.strokeStyle = '#89ffd5'
  c.lineWidth = 2
  c.fillRect(-10, -10, 20, 20)
  c.strokeRect(-10, -10, 20, 20)
  c.strokeStyle = '#2ceaa3'
  c.lineWidth = 1.2
  c.strokeRect(-7, -7, 14, 14)
  c.fillStyle = ice
  c.fillRect(-2.6, -2.6, 5.2, 5.2)
  c.restore()
  if (inRange) brackets(c, 0, 0, 23 + f * 1.5, '#71ffc3ab')
  c.restore()
}

export function crystal(c: Ctx, p: Crystal, t: number) {
  c.save()
  c.translate(p.x, p.y)
  halo(c, 0, 0, 37, '#9965ff', 0.39 + 0.1 * Math.cos(t * 3 + p.y))
  for (let i = -1; i <= 1; i++) {
    c.save()
    c.translate(i * 6, 4)
    c.rotate(i * 0.56 + 0.09)
    c.scale(i === 0 ? 1 : 0.8, i === 0 ? 1 : 0.67)
    path(c, 'M0 -20L6 -8L4 8L0 11L-6 6L-5 -9Z', '#7750c9', '#e1baff', 1)
    path(c, 'M0 -20L-2 -6L-5 -9ZM-2 -6L5 -8L0 -20Z', '#f0edff')
    path(c, 'M-1 -6L6 -8L3 7L1 9Z', '#bca3ff')
    c.restore()
  }
  c.restore()
}

export function mine(c: Ctx, m: Mine, p: Point, t: number) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 5.3 + m.x)
  c.save()
  c.translate(p.x, p.y + 1.35 * Math.sin(t * 2 + m.y))
  halo(c, 0, 0, 58, '#f42a46', 0.26 + 0.14 * pulse + m.glow * 0.42)
  c.rotate(m.flight ? t * 6 : 0.19 * Math.cos(t + m.y))
  for (let i = 0; i < 9; i++) {
    c.rotate(TAU / 9)
    path(c, 'M-3 -12L0 -25L3 -12Z', '#7d4254', '#ff8873', 1)
    dot(c, 0, -23, 1.14, '#ffe6ad')
  }
  const metal = stops(c.createRadialGradient(-6, -7, 0, 0, 0, 16), '#cc6883', '#732e49', '#341d39', '#091c2c')
  dot(c, 0, 0, 16, metal)
  ring(c, 0, 0, 16, '#ff7865', 1.1)
  ring(c, 0, 0, 11, '#ff715d', 1.1, 1.14, 4.84)
  dot(c, 0, 0, 7, '#350d29')
  for (let i = 0; i < 3; i++) {
    c.rotate(TAU / 3)
    line(c, 0, -4, 0, -11, '#fe605c', 2.6)
  }
  halo(c, 0, 0, 18, '#ff3024', pulse)
  dot(c, 0, 0, 3.1, '#ffdf8a')
  c.restore()
}

export function buoy(c: Ctx, p: Point, b: Decoy, t: number, siren: boolean) {
  c.save()
  c.translate(p.x, p.y + Math.sin(t * 5) * 2)
  const color = siren ? '#ffe47c' : '#bc9cff'
  halo(c, 0, 0, 54, siren ? '#f5aa45' : '#b282ff', 0.54)
  ring(c, 0, 0, 19, color, 2, -Math.PI / 2, -Math.PI / 2 + (TAU * b.life) / 5.5)
  path(c, 'M-9 -3L-5 -9H5L9 -3V5L4 10H-4L-9 5Z', '#1c265a', color, 1.6)
  line(c, 0, -8, 0, -17, color, 1.7)
  line(c, -8, 1, 8, 1, '#fff5fd', 3.4)
  dot(c, 0, -16, 2.5, '#ffffff')
  if (siren) ring(c, 0, 0, 22, color, 0.9)
  c.restore()
}

type DartPortrait = Pick<
  Enemy,
  'alert' | 'state' | 'timer' | 'home' | 'glow' | 'flight' | 'weak' | 'targetId'
>
export function dart(c: Ctx, e: DartPortrait, p: Point & { angle: number }, t: number) {
  const alert = e.alert > 0,
    warn = e.state === 'telegraph',
    stunning = e.state === 'stunned'
  const accent = stunning ? '#8ffefa' : alert ? '#ff3659' : '#ff679c'
  const fin = alert ? '#e42764' : '#c34078'
  const beat = Math.sin(t * (alert ? 16 : 7) + e.home.x * 0.1)
  c.save()
  c.translate(p.x, p.y)
  halo(c, 0, 0, 58 + 22 * e.glow, '#fa2870', 0.24 + (alert ? 0.2 : 0) + e.glow * 0.24)
  c.save()
  c.rotate(p.angle)
  if (Math.cos(p.angle) < 0) c.scale(1, -1)
  if (warn) {
    const power = clamp(1 - e.timer / 0.58)
    const g = stops(c.createLinearGradient(20, 0, 277, 0), '#ff4261bb', '#ff4c7833')
    c.setLineDash([8, 5])
    line(c, 21, 0, 264, 0, g, 1 + power * 1.6)
    c.setLineDash([])
    path(c, 'M15 -4L257 -15V15L15 4Z', '#ff385a22')
    halo(c, 13, 0, 31, '#ff174b', 0.5 + power * 0.5)
  }
  if (e.state === 'attack' || e.flight) halo(c, -30, 0, 60, '#ff275a', 0.7, 10)
  c.save()
  c.translate(-12, 0)
  c.rotate(beat * 0.36)
  path(c, 'M3 -3Q-10 -4 -24 -15Q-23 -6 -17 0Q-25 5 -28 14Q-9 10 4 2Z', fin, accent, 1.15)
  path(c, 'M-6 -1L-22 -11M-5 1L-19 6M-4 1L-24 12', undefined, '#ffb7b185', 1)
  c.restore()
  path(c, 'M3 -8L-8 -20L-6 -13L-22 -16L-13 -7M-2 5L-16 18L-12 4Z', fin, accent, 1.1)
  const skin = stops(c.createLinearGradient(0, -10, 0, 11), '#fc4078', '#6e214e', '#2d1538', '#fe7b82')
  path(c, 'M24 0Q11 -18 -9 -8L-21 -2L-21 3Q0 14 16 6L22 4L13 2Z', skin, accent, 1.22)
  path(c, 'M-14 -3L-5 -1L4 -5M-11 0L-4 2L3 -1M16 2L10 4L10 2', undefined, '#ffac9b', 1)
  path(c, 'M5 -8Q10 -23 22 -15', undefined, '#ffc7aa', 1.2)
  const lx = 22 + beat * 1.3,
    ly = -14 + beat * 1.2
  halo(c, lx, ly, 16, '#ff8085', 0.94)
  dot(c, lx, ly, 2.6, '#fff7ba')
  dot(c, 10, -3, 4.3, '#310d2f')
  dot(c, 10, -3, 2.65, '#fff1a8')
  dot(c, 11, -3, 1.18, '#7a002d')
  if (e.weak > 0) {
    ring(c, -3, 0, 6.6, ice, 1.45)
    dot(c, -3, 0, 2.3, ice)
  }
  c.restore()
  if (stunning) {
    oval(c, 0, -26, 13, 4, undefined, '#66efffbb', 0.9)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + t * 4.4
      dot(c, 13 * Math.cos(a), -26 + 4 * Math.sin(a), 1.96, ice)
    }
  } else if (alert && !e.flight && e.state !== 'tethered') {
    halo(c, 0, -32, 17, '#f03b65', 0.63)
    label(c, '!', 0, -31, '#ffe4cc', 17, 'center', true)
    if (e.targetId && e.targetId !== 'player') ring(c, 0, -31, 10, '#c2aaff', 1.5)
    if (warn) ring(c, 0, 0, 30, '#ff4261', 2, -Math.PI / 2, TAU * clamp(1 - e.timer / 0.58) - Math.PI / 2)
  }
  c.restore()
}

export function gate(c: Ctx, p: Gate, t: number, collected: number, total: number) {
  c.save()
  c.translate(p.x, p.y)
  const edge = p.open ? ice : '#8aa9b8'
  const color = p.open ? '#16ffe1' : '#08667c'
  halo(c, 0, 0, 166, color, p.open ? 0.79 : 0.34)
  dot(c, 0, 0, 80, '#04142ae3')
  ring(c, 0, 0, 72, '#486678', 15)
  ring(c, 0, 0, 79, '#c4a36f', 1.8)
  ring(c, 0, 0, 65, '#ceb27c', 1.8)
  if (!p.open) {
    c.save()
    for (let i = 0; i < 8; i++) {
      c.rotate(TAU / 8)
      path(c, 'M0 0Q42 -12 62 2Q62 26 40 47Q21 16 0 0Z', '#0f344c', '#4a6675', 1.1)
    }
    c.restore()
  } else {
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.4 + i / 5) % 1
      c.globalAlpha = 1 - f
      ring(c, 0, 0, 61 * (1 - f) + 2, '#a7fff5', 1.67)
    }
    c.globalAlpha = 1
    path(c, 'M-13 -9L0 1L13 -9M-13 3L0 13L13 3', undefined, '#ffffff', 3)
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    ring(c, 0, 0, 72, '#132e44', 12, a + 0.016, a + TAU / 24 - 0.016)
    ring(c, 0, 0, 72, i % 2 === 0 ? edge : '#3b5669', i % 2 === 0 ? 3 : 1, a + 0.052, a + 0.208)
  }
  for (let i = 0; i < total; i++) {
    c.save()
    c.rotate((i * TAU) / total + (p.open ? t * 0.32 : 0))
    path(c, 'M-17 -73L0 -89L17 -73L0 -57Z', '#192f41', '#f1c78d', 1.7)
    path(c, 'M-8 -73L0 -82L8 -73L0 -64Z', collected > i ? gold : '#071622', collected > i ? gold : '#6d7c82')
    if (collected > i) halo(c, 0, -73, 21, '#ffcd48', 0.8)
    c.restore()
  }
  if (!p.open) label(c, collected + ' / ' + total, 0, 0, '#e8c98d', 17, 'center', true, true)
  c.restore()
}

export function cable(
  c: Ctx,
  origin: Point,
  end: Point,
  h: Tether,
  t: number,
  thermal: boolean,
  twin: boolean,
) {
  const dx = end.x - origin.x,
    dy = end.y - origin.y
  const d = Math.max(1, Math.hypot(dx, dy))
  const hot = (h.target.kind === 'enemy' || h.target.kind === 'mine') && (thermal || h.tension > 0.82)
  const tear = h.target.kind === 'heart' || h.target.kind === 'node' || h.peeling
  const color = tear ? '#ffcd68' : hot ? '#ff8237' : '#50f8ee'
  c.save()
  c.translate(origin.x, origin.y)
  c.rotate(Math.atan2(dy, dx))
  const y = (u: number) => Math.sin(u * Math.PI) * ((1 - h.tension) * 16 + Math.sin(u * 25 - t * 28) * 1.9)
  const path = new Path2D()
  for (let i = 0; i <= 32; i++) path.lineTo((d * i) / 32, y(i / 32))
  for (const [size, paint] of [
    [8, color + '39'],
    [4, '#071d34'],
    [2.4, color],
    [0.82, hot ? '#fff1bc' : '#eeffff'],
  ] as const) {
    c.lineWidth = size
    c.strokeStyle = paint
    c.stroke(path)
  }
  if (twin) {
    c.translate(0, 4)
    c.strokeStyle = '#eecc7c'
    c.lineWidth = 1.6
    c.stroke(path)
    c.translate(0, -4)
  }
  for (let i = 0; i < 6; i++) {
    const u = (100 + i / 6 - ((t * 0.7) % 1)) % 1
    halo(c, d * u, y(u), 14, color, 0.82)
    dot(c, d * u, y(u), 1.6, '#f7ffff')
  }
  halo(c, d, 0, 34, color, 0.83)
  c.restore()
  if (tear) {
    const r = h.target.kind === 'heart' ? 46 : 34
    ring(c, end.x, end.y, r, '#291637', 5.3)
    ring(c, end.x, end.y, r, color, 3.35, -Math.PI / 2, -Math.PI / 2 + h.tension * TAU)
  }
}
