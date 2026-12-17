import { clamp, TAU } from '../engine/math'
import type { Motion } from '../engine/interpolation'
import type { Boss, BossNode, BossPhase, Point } from '../game/types'
import { dimmed, dot, halo, line, oval, path, ring, stops, type Ctx } from './draw'
import { frames, ribbon, type Spine } from './spine'
import { illumination, visibility, type Lamp } from './visibility'

// The Crowned Leviathan is drawn in profile. Muscle tapers along the same
// articulated joints used for hit tests and the three breakable dorsal plates.
const thickness = [40, 34, 33, 32, 29, 27, 24, 21, 18, 14, 10]
const palettes = {
  1: { fin: '#c22d9e', base: '#271e54', top: '#3d2b75', rim: '#ff5caf', trim: '#50e9ff', light: '#bcffff' },
  2: { fin: '#8341ee', base: '#231855', top: '#472481', rim: '#ff6ac7', trim: '#55fff8', light: '#d2fffd' },
  3: { fin: '#f9256b', base: '#361335', top: '#70194b', rim: '#ff4470', trim: '#ffa442', light: '#ffeaa2' },
}
type Palette = (typeof palettes)[BossPhase]
const ivory = '#fff5cc',
  gold = '#ffcb63',
  ink = '#100d2c',
  pale = '#94feff'

/** A pair of opening gill fans. Flexible crown spines oscillate with a lag
 * from their rigid roots out to their glowing, teardrop-shaped terminals. */
function coronet(c: Ctx, t: number, p: Palette, flared: number) {
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    c.translate(-11, 20)
    c.rotate(-flared * 0.24)
    const stretch = 0.85 + flared * 0.42
    c.scale(stretch, stretch)
    const membrane = stops(
      c.createLinearGradient(0, 0, -55, 96),
      p.base,
      p.fin + 'bc',
      p.rim + '55',
      p.trim + '38',
    )
    path(
      c,
      'M-17 0C-44 16 -92 23 -118 82 Q-93 63 -77 68 Q-66 81 -56 102 Q-45 72 -32 76 Q-21 78 -16 93 Q-7 73 3 66 Q8 65 27 75 C9 45 14 13 19 0Z',
      membrane,
      p.rim + 'ac',
      1.4,
    )
    for (let j = 0; j < 6; j++) {
      const u = j / 5
      const phase = t * 2.3 - j * 0.42 + side
      const x = -118 + 149 * u + Math.cos(phase) * 8
      const y = 79 + Math.sin(u * Math.PI) * 36 + Math.sin(phase) * 7
      const a = -18 + 36 * u
      c.beginPath()
      c.moveTo(a, 0)
      c.bezierCurveTo(a - 12, 38, x + 25, 51, x, y)
      c.quadraticCurveTo(x + 24, 58, a - 6, 7)
      c.fillStyle = stops(c.createLinearGradient(0, 0, x, y), ink, p.fin, p.rim, gold)
      c.fill()
      c.strokeStyle = j % 2 ? gold : p.trim
      c.lineWidth = j % 2 ? 1.8 : 1.2
      c.stroke()
      c.beginPath()
      c.moveTo(a, 0)
      c.bezierCurveTo(a - 8, 31, x + 23, 63, x + 8, y - 14)
      c.strokeStyle = ivory + '99'
      c.lineWidth = 0.84
      c.stroke()
      halo(c, x, y, 21 + 3 * Math.sin(phase), j % 2 ? gold : p.trim, 0.75)
      c.save()
      c.translate(x, y)
      c.rotate(0.8 - 0.91 * u)
      path(c, 'M0 6C-6 -3 -2 -8 0 -12C2 -7 6 -3 0 6Z', j % 2 ? gold : p.trim, ivory, 0.96)
      dot(c, 0, -3, 1.36, ivory)
      c.restore()
    }
    // Feathery trailing streamers follow through a turn.
    for (let j = 0; j < 3; j++) {
      const x = -131 - j * 29,
        y = 47 + Math.sin(t * 2.1 + side + j) * 17
      c.beginPath()
      c.moveTo(-23, 0)
      c.bezierCurveTo(-51, 57, -82, 2, x, y)
      c.strokeStyle = (j === 2 ? p.trim : p.rim) + 'ca'
      c.lineWidth = j * 0.72 + 0.94
      c.stroke()
      dot(c, x, y, 1.88, ivory)
    }
    c.restore()
  }
}

/** The scientific catalogue shares this head painting with the live fight. */
export function crownedHead(c: Ctx, t: number, phase: BossPhase, open: number, flare: number) {
  const p = palettes[phase]
  const beat = Math.sin(3 * t)
  halo(c, 0, 0, 151, p.fin, 0.27 + flare * 0.34)
  coronet(c, t, p, flare)
  const skin = stops(c.createLinearGradient(0, -51, 0, 40), p.fin, p.top, p.base, ink, p.top)
  const nacre = stops(c.createLinearGradient(-64, 0, 42, 0), p.base, p.fin, p.rim, gold)
  // Lower jaw rotates around a permanent hinge below the cheek plate.
  c.save()
  c.translate(-3, 9)
  c.rotate(open * 0.39 + 0.025 * beat)
  path(c, 'M-13 2Q22 -19 54 -1L63 6 Q49 43 -12 29Z', '#3a0d2a')
  path(c, 'M0 10Q43 19 67 1 L62 18L48 26L50 31Q27 33 -13 22Z', skin, p.rim, 2)
  path(c, 'M6 18Q36 23 62 12M19 23L40 25L55 18', undefined, p.trim, 1.55)
  path(c, 'M3 29L46 24L28 36L21 34L15 43L-19 24Z', nacre, p.trim, 1)
  for (let i = 0; i < 9; i++) {
    const x = 19 + 5.21 * i,
      y = 11 + 2.2 * Math.sin(i * 0.48) - i * 0.56
    c.save()
    c.translate(x, y)
    c.scale(0.94, i % 3 === 0 ? 1.15 : 0.54 + 0.22 * Math.sin(i))
    path(c, 'M-2 1L-5 -17Q0 -7 2 0Z', ivory, gold, 0.76)
    c.restore()
  }
  c.restore()
  path(
    c,
    'M-54 -21Q-45 -46 -18 -48L-8 -43Q28 -42 39 -29L60 -21L75 -1L48 -7L12 5L-12 31L-51 20Z',
    skin,
    p.rim,
    1.93,
  )
  path(c, 'M9 7L16 -7Q40 -18 72 -4L59 -1L40 -3L24 7Z', '#500e30', '#e84966', 1.32)
  for (let i = 0; i < 10; i++) {
    c.save()
    c.translate(18 + 5.15 * i, 1 - 4 * Math.sin(i * 0.27))
    c.scale(1, i === 9 ? 1.44 : i % 3 === 1 ? 1.05 : 0.41 + 0.12 * Math.cos(i))
    path(c, 'M-3 0 L2 0 Q1 9 -7 17Z', ivory, gold, 0.71)
    c.restore()
  }
  // Iridescent overlapping cheek plates and swept horns.
  path(
    c,
    'M20 -32Q-14 -44 -46 -78L-31 -52Q-64 -68 -88 -74Q-63 -43 -46 -32Q-63 -36 -82 -31Q-41 -21 -34 2L-51 30L-14 14L5 -7Z',
    skin,
    p.rim,
    1.63,
  )
  path(c, 'M38 -23Q12 -47 -6 -69L8 -42L-33 -70L-23 -46L-75 -63L-47 -39L-26 -30L-2 -26Z', nacre, gold, 1.7)
  path(c, 'M-27 -48L12 -30L23 -29L0 -34L-16 -44M-59 -56L-45 -45L-20 -39', undefined, ivory, 1.21)
  path(c, 'M-10 -19 L-60 -40L-35 -9L-55 2L-25 5L-61 27L-23 24L-10 13L1 -9Z', p.base, p.trim, 1.84)
  path(c, 'M-10 -18L-32 -24L-17 -12L-30 -5L-17 -5L-33 14L-12 5L-1 -5', p.fin, p.rim, 1.75)
  path(c, 'M12 -14L1 2L-14 22L6 12L11 5L22 -1L36 -8L61 -10L47 -17Z', ink, p.rim, 1.41)
  path(c, 'M6 2L17 -6L27 -8M-24 -31L-15 -29L-6 -23M40 -18L55 -15L65 -9', undefined, p.trim, 1.9)
  // Three sensory pits, the largest with an extremely narrow vertical pupil.
  halo(c, 17, -21, 34, gold, 0.73)
  path(c, 'M-5 -27Q14 -39 35 -20 Q21 -5 8 -12Z', ink, gold, 1.8)
  oval(c, 17, -21, 8.6, 8.2, gold, ivory, 1.5)
  oval(c, 18, -21, 2.55, 7.4, '#8b1733')
  dot(c, 14, -24, 2.32, '#ffffff')
  for (let i = 0; i < 2; i++) {
    dot(c, -6 - i * 9, -29 - i * 4, 4.3 - i, ink)
    dot(c, -6 - i * 9, -29 - i * 4, 2.7 - i, ivory)
  }
  const vents = [
    [-39, -34],
    [-30, -19],
    [-28, -12],
    [-22, 8],
    [-28, 14],
    [-17, 11],
    [-10, 3],
    [-3, -4],
    [2, -11],
    [43, -20],
    [56, -16],
  ]
  for (const [x, y] of vents) {
    halo(c, x, y, 8, p.trim, 0.69)
    dot(c, x, y, 1.58, p.light)
  }
  if (open > 0.19) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    halo(c, 47, 8, 29, p.rim, open)
    halo(c, 48, 8, 25, gold, open, 8)
    c.restore()
  }
}

function fluke(c: Ctx, t: number, p: Palette) {
  c.save()
  c.rotate(0.29 * Math.sin(t * 4))
  for (const side of [-1, 1]) {
    c.save()
    c.scale(1, side)
    c.rotate(0.07 * Math.sin(t * 3 + side))
    const fin = stops(
      c.createLinearGradient(0, 0, -48, 69),
      p.base,
      p.fin + 'c0',
      p.rim + 'a0',
      p.trim + 'cc',
    )
    path(c, 'M9 0 C-21 3 -38 5 -68 69 Q-55 61 -43 61L-55 72Q-5 64 5 8Z', fin, p.rim, 1.67)
    path(c, 'M6 3Q-12 40 -49 59M5 0Q-22 12 -56 59M-5 11Q-26 42 -41 46', undefined, p.light + 'b0', 1.4)
    path(c, 'M-3 2 Q-7 21 -8 48 Q9 33 11 7Z', p.fin + '95', p.trim, 1.33)
    halo(c, -59, 65, 21, p.trim, 0.51)
    c.restore()
  }
  c.restore()
}

function gills(c: Ctx, spine: Spine, t: number, p: Palette) {
  for (let i = spine.length - 1; i >= 1; i--) {
    const v = spine[i]
    c.save()
    c.translate(v.x, v.y)
    c.rotate(v.angle)
    if (i === 10) fluke(c, t, p)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(1, (side * v.r) / 30)
      c.translate(-4, 22)
      c.rotate(0.09 * Math.sin(t * 3.6 + i * 0.97 + side))
      const size = i % 3 === 1 ? 1 : 0.65
      c.scale(size, size)
      const fin = stops(c.createLinearGradient(0, 0, -26, 48), p.base, p.fin + 'be', p.rim + '87')
      path(c, 'M18 0 Q2 20 -49 53 L-32 34L-57 39Q-16 13 -10 -6Z', fin, p.rim, 1.41)
      path(c, 'M9 1 Q-9 26 -36 42 M-5 0L-43 34M13 0L-19 11', undefined, p.trim + 'ba', 1.58)
      dot(c, -40, 46, 1.7, p.light)
      c.restore()
    }
    c.restore()
  }
}

function torso(c: Ctx, spine: Spine, t: number, p: Palette) {
  gills(c, spine, t, p)
  ribbon(c, spine, -1, 1, ink, p.rim, 2.31)
  ribbon(c, spine, -0.95, -0.33, p.top)
  ribbon(c, spine, 0.42, 0.87, p.base)
  ribbon(c, spine, -0.81, -0.74, p.trim)
  ribbon(c, spine, 0.81, 0.75, p.rim)
  for (let i = spine.length - 1; i > 0; i--) {
    const v = spine[i]
    c.save()
    c.translate(v.x, v.y)
    c.rotate(v.angle)
    c.scale(1, v.r / 32)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(1, side)
      const skin = stops(c.createLinearGradient(0, 0, 0, 29), ink, p.top, p.fin, p.base)
      path(c, 'M-21 0L-26 13L-9 27L8 31L21 26L17 8L7 0Z', skin, p.rim, 1.28)
      path(c, 'M-6 1Q3 18 17 23L4 8L17 0M-20 9L-7 22L1 21', undefined, p.trim, 1.83)
      path(c, 'M-19 14L-9 24L4 29L-6 24L-13 17Z', p.light + '83')
      for (let q = 0; q < 3; q++) {
        const x = -8 + q * 6,
          y = 23 + q
        halo(c, x, y, 8, p.trim, 0.46 + 0.23 * Math.cos(4 * t + i))
        dot(c, x, y, 1.25 + q * 0.22, p.light)
      }
      c.restore()
    }
    path(c, 'M12 0L3 -9L-13 -13L-2 0L-13 13L4 7Z', p.base, p.rim, 1.2)
    dot(c, 4, 0, 3, p.trim)
    c.restore()
  }
}

function socket(c: Ctx, node: BossNode, at: Point, t: number) {
  const active = node.active
  c.save()
  c.translate(at.x, at.y)
  if (node.broken) {
    path(
      c,
      'M-17 -4L-22 -11L-9 -9L-5 -16L6 -9L17 -14L15 -3L20 8L9 11L4 17L-9 13L-18 4Z',
      ink,
      '#cd5c91',
      1.45,
    )
    path(c, 'M-15 -8L-7 -5L-11 6L1 4L4 14 M2 -9L8 0L16 -3', undefined, '#ff7343', 1.21)
    halo(c, 0, 0, 16, '#f94a2c', 0.42)
  } else {
    const f = 0.5 + 0.5 * Math.sin(t * 6 + at.x * 0.01)
    const color = active ? gold : '#cc6dca'
    dot(c, 0, 0, 19, ink)
    ring(c, 0, 0, 18, color, 1.62)
    if (active) {
      halo(c, 0, 0, 50 + 9 * f, '#ffbc46', 0.81)
      halo(c, 0, 0, 35, '#ffd35c', 0.84, 6)
      ring(c, 0, 0, 23 + f * 2, '#fff7bf90', 1.38)
    }
    c.rotate(t)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      ring(c, 0, 0, 20.5, active ? ivory : '#ef83b5', 2, 0, 0.87)
      if (active) path(c, 'M0 -18L-4 -24L4 -24Z', ivory)
    }
    path(c, 'M0 -13L11 0L0 13L-11 0Z', active ? '#ed7531' : '#642564', color, 1.92)
    path(c, 'M0 -10L7 0L0 10L-6 0Z', active ? '#fffbc2' : '#a54d90')
    dot(c, 0, 0, 3.3, active ? '#ffffff' : '#ff95c7')
  }
  c.restore()
}

function heart(c: Ctx, p: Point, t: number, exposed: boolean) {
  const k = exposed ? 1.29 : 0.93
  const f = 0.5 + 0.5 * Math.sin(5.5 * t)
  c.save()
  c.translate(p.x, p.y)
  c.scale(k, k)
  halo(c, 0, 0, 89, '#ff9629', 0.57 + f * 0.18)
  halo(c, 0, 0, 54, ink, 1)
  dot(c, 0, 0, 26, '#160f30eb')
  // The two gyroscopes precess in opposite directions around the cut crystal.
  for (const sign of [-1, 1]) {
    c.save()
    const color = sign > 0 ? gold : pale
    const rx = 35 + sign * 3,
      ry = 16 - sign * 3
    c.rotate(sign * (0.65 + t * 0.73))
    oval(c, 0, 0, rx, ry, undefined, color, 1.25)
    const a = sign * (2.3 * t + 0.5)
    for (const side of [-1, 1]) {
      const x = side * rx * Math.cos(a),
        y = side * ry * Math.sin(a)
      halo(c, x, y, 10, color, 0.94)
      dot(c, x, y, 1.9, '#ffffff')
      const start = a + (side * Math.PI) / 2
      ring(c, 0, 0, 28 + 2 * f, color, 1.8, start, start + 0.43 + f * 0.45)
    }
    c.restore()
  }
  for (let i = 0; i < 18; i++) {
    const u = (0.618 * i + 0.74 * t) % 1
    const a = (TAU * i) / 18 + 0.18 * t
    const r = 23 + u * 35,
      x = Math.cos(a),
      y = Math.sin(a)
    c.globalAlpha = Math.sin(Math.PI * u)
    line(c, x * r, y * r, x * (r + 4 * u), y * (r + 4 * u), i % 3 ? ivory : pale, 1.6)
  }
  c.globalAlpha = 1
  halo(c, 0, 0, 33 + 5 * f, '#ffb539', 0.82)
  c.rotate(0.13 * Math.sin(1.7 * t))
  c.scale(1 + 0.055 * f, 1 + 0.055 * f)
  path(c, 'M0 -23L15 -6L12 8L0 23L-12 8L-15 -6Z', '#f7942c', ivory, 1.6)
  path(c, 'M0 -23L-15 -6L-6 -4Z', '#fff5b2')
  path(c, 'M0 -23L15 -6L6 -4Z', '#ffd560')
  path(c, 'M-15 -6L-6 -4L0 23L-12 8Z', '#dc6521')
  path(c, 'M15 -6L6 -4L0 23L12 8Z', '#ffbf3d')
  path(c, 'M-12 8L0 2L12 8L0 23Z', '#ffed89')
  path(c, 'M0 -23L6 -4L0 23L-6 -4Z', '#fffde4', '#ffffff', 1)
  path(c, 'M-15 -6L0 2L15 -6M-12 8L0 2L12 8', undefined, ivory, 0.94)
  c.globalCompositeOperation = 'lighter'
  halo(c, 0, 2, 57, '#ffe393', 0.47 + f * 0.32, 2.5)
  halo(c, 0, 2, 2.8, '#ffdd85', 0.57, 48)
  c.restore()
}

function charge(c: Ctx, p: Lamp, power: number, reach: number) {
  c.save()
  c.translate(p.x, p.y)
  c.rotate(p.angle)
  const color = power > 0.59 ? '#ff455e' : '#ff658f'
  c.fillStyle = stops(c.createLinearGradient(0, 0, reach, 0), color + '69', color + '3d', color + '1e')
  c.fillRect(0, -52, reach, 104)
  for (const side of [-1, 1]) {
    line(c, 0, side * 52, reach, side * 52, color + 'd7', 2.23)
    line(c, 0, side * 46, reach, side * 46, color + '91', 0.82)
  }
  c.setLineDash([11, 7])
  line(c, 15, 0, reach, 0, '#ffeab3ac', 1.62)
  c.setLineDash([])
  for (let i = 0; i < 8; i++) {
    c.save()
    c.translate(84 + ((i / 8 + power * 0.6) % 1) * (reach - 105), 0)
    path(c, 'M-13 -21L0 0L-13 21', undefined, '#ffaf8dcb', 2.61)
    c.restore()
  }
  ring(c, 0, 0, 70, '#ffac81', 3, -Math.PI / 2, TAU * power - Math.PI / 2)
  c.restore()
}

function sing(c: Ctx, p: Point, t: number, power: number) {
  c.save()
  c.translate(p.x, p.y)
  c.globalCompositeOperation = 'lighter'
  halo(c, 0, 0, 300, '#a82eeb', 0.49 + power * 0.24)
  for (let i = 0; i < 4; i++) {
    const f = (t * 0.72 + i * 0.25) % 1,
      r = 72 + 164 * (1 - f)
    c.globalAlpha = f
    ring(c, 0, 0, r, '#f53ac87c', 6)
    ring(c, 0, 0, r, '#ffaffc', 1.57)
    for (let j = 0; j < 7; j++) {
      const a = (j * TAU) / 7 + f * 1.45
      dot(c, r * Math.cos(a), r * Math.sin(a), 2.44, pale)
    }
  }
  c.globalAlpha = 0.88
  ring(c, 0, 0, 126, '#fff4bd', 3, -Math.PI / 2, TAU * power - Math.PI / 2)
  c.restore()
}

function temptation(c: Ctx, p: Point, t: number) {
  c.save()
  c.translate(p.x, p.y)
  halo(c, 0, 0, 65, '#f22270', 0.78)
  c.rotate(2.5 * t)
  const ruby = stops(c.createRadialGradient(-3, -4, 0, 0, 0, 13), '#fff9cd', '#ff9f72', '#f52179', '#471042')
  dot(c, 0, 0, 13, ruby)
  ring(c, 0, 0, 13, '#ff6ba0', 1.47)
  for (let i = 0; i < 3; i++) {
    c.rotate(TAU / 3)
    path(c, 'M-12 11Q-24 -12 -12 -27Q-17 -8 -9 10Z', '#f83676', '#ff9287', 1)
  }
  c.restore()
}

function storm(c: Ctx, centre: Point, r: number, time: number) {
  c.save()
  c.translate(centre.x, centre.y)
  c.fillStyle = stops(
    c.createRadialGradient(0, 0, r - 54, 0, 0, r + 205),
    '#fd124400',
    [0.21, '#fa034900'],
    [0.29, '#f706573c'],
    '#8f123b86',
  )
  c.fillRect(-1900, -1900, 3800, 3800)
  ring(c, 0, 0, r, '#ff347f61', 17)
  ring(c, 0, 0, r, '#ff7d97', 2.55)
  for (let i = 0; i < 73; i++) {
    const f = (i * 0.3571 + time * 0.49) % 1
    const a = (i * TAU) / 73 + time * (0.2 + (i % 3) * 0.054)
    const radius = r + 108 * (1 - f)
    c.globalAlpha = 0.51 + 0.49 * Math.cos(f * 5)
    ring(c, 0, 0, radius, i % 3 ? '#ff4e92' : '#ffbe85', 1.16 + f * 2.7, a, a + 0.22)
    halo(c, radius * Math.cos(a), radius * Math.sin(a), 33, '#ff1e6b', 0.6)
  }
  c.restore()
}

export function leviathan(
  c: Ctx,
  b: Boss,
  centre: Point,
  ship: Lamp,
  t: number,
  motion: Motion,
  alpha: number,
) {
  const dying = b.state === 'dissolving'
  const closing = b.state === 'finisher'
  const elapsed = b.duration - b.timer
  const power = clamp(elapsed / (b.duration || 1))
  const head = motion.at(b, alpha)
  const points = [head, ...b.segments.map((x) => motion.at(x, alpha))]
  // A fracture travels from tail to head at the same instants as the
  // simulation's dissolve events. Each piece blooms and melts into sparks.
  if (dying) {
    const lost = clamp(Math.floor((elapsed - 0.25) / 0.16) + 1, 0, 11)
    points.length = Math.max(0, 11 - lost)
    if (!points.length) return
  }
  const spine = frames(points, thickness)
  const p = palettes[b.phase]
  if (b.phase === 3 && !dying && !closing) storm(c, centre, b.stormRadius, t)
  if (b.state === 'telegraph') charge(c, head, power, b.phase === 3 ? 660 : 760)
  if (b.state === 'chant') sing(c, head, t, power)
  const open =
    b.state === 'charge'
      ? 1
      : b.state === 'telegraph' || b.state === 'chant'
        ? 0.32 + power * 0.68
        : b.state === 'stunned'
          ? 0.8
          : 0.09
  const flare = closing ? 0 : b.state === 'chant' ? 0.72 + power * 0.38 : b.phase === 3 ? 0.51 : open * 0.41
  const light = Math.max(visibility(ship, b, 5), ...b.segments.map((s) => illumination(ship, s)))
  const x0 = Math.min(...points.map((v) => v.x)),
    x1 = Math.max(...points.map((v) => v.x))
  const y0 = Math.min(...points.map((v) => v.y)),
    y1 = Math.max(...points.map((v) => v.y))
  dimmed(c, light, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) / 2 + 247, (g) => {
    torso(g, spine, t, p)
    g.save()
    g.translate(head.x, head.y)
    g.rotate(head.angle)
    if (Math.cos(head.angle) < 0) g.scale(1, -1)
    crownedHead(g, t, b.phase, open, flare)
    g.restore()
    if (!closing && !dying)
      b.nodes.forEach((n, i) => {
        if (spine.length > i * 3 + 2) socket(g, n, motion.at(n, alpha), t)
      })
    if (b.heart.active) heart(g, motion.at(b.heart, alpha), t, closing)
    if (dying) {
      const last = points[points.length - 1]
      halo(g, last.x, last.y, 140, '#4acaff', 0.96)
      halo(g, last.x, last.y, 72, gold, 0.88)
    }
  })
  if (light < 0.71) {
    // Only the iridescent lateral line remains in pitch-black water.
    c.save()
    c.globalAlpha = clamp((0.71 - light) * 0.99)
    for (let i = 0; i < spine.length; i++) {
      const u = spine[i],
        pulse = 0.5 + 0.5 * Math.cos(i * 0.82 - t * 3.6)
      const x = u.x + u.nx * u.r * 0.43,
        y = u.y + u.ny * u.r * 0.43
      halo(c, x, y, i % 3 === 2 ? 19 : 10, p.trim, 0.36 + pulse * 0.48)
      dot(c, x, y, i % 3 === 2 ? 2.38 : 1.55, p.light)
    }
    c.restore()
  }
  if (b.state === 'stunned') {
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + t * 2.4
      halo(c, head.x + Math.cos(a) * 75, head.y + Math.sin(a) * 57, 14, '#50efff', 0.95)
      dot(c, head.x + Math.cos(a) * 75, head.y + Math.sin(a) * 57, 2.95, pale)
    }
  }
  for (const orb of b.orbs) temptation(c, motion.at(orb, alpha), t)
}
