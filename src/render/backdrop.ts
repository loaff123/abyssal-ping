import type { DepthId } from '../game/types'
import { rng, TAU } from '../engine/math'
import { buffer, dot, halo, line, oval, path, ring, stops, type Ctx } from './draw'

type Plane = Exclude<DepthId, 1>
type Random = () => number
const canopy = {
  2: ['#0c4743', '#0a3336', '#051924', '#0c1324', '#3ceeb1'],
  3: ['#182032', '#181725', '#22151e', '#3a1d1c', '#ff531d'],
  4: ['#183245', '#0a2132', '#091b29', '#071827', '#64c3c8'],
  5: ['#0d0e26', '#12102a', '#0b0a22', '#050719', '#6249bc'],
}

/** Each plane is painted once with its own perspective, relief and lighting.
 * It is free of collision silhouettes and is always behind physical reefs. */
export function abyssBackdrop(depth: Plane, near: boolean) {
  const { surface, ctx: c } = near ? buffer(2260, 1410) : buffer(1800, 1100)
  const { width: w, height: h } = surface
  c.lineCap = c.lineJoin = 'round'
  const random = rng(4706 + depth * 259 + (near ? 700 : 0))
  const [a, b, d, e, f] = canopy[depth]
  if (!near) {
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), a, b, d, e)
    c.fillRect(0, 0, w, h)
    halo(c, 905, depth === 3 ? 835 : 165, 900, f, depth === 3 ? 0.24 : 0.38, 670)
    // Spreading clouds of microorganisms, soot or mineral precipitate.
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 63; i++) {
      const x = random() * w,
        y = random() * h
      halo(c, x, y, 86 + random() * 310, f, 0.007 + random() * 0.04, 61 + random() * 164)
    }
    c.restore()
  }
  switch (depth) {
    case 2:
      forest(c, random, w, h, near)
      break
    case 3:
      volcano(c, random, w, h, near)
      break
    case 4:
      station(c, random, w, h, near)
      break
    case 5:
      throne(c, random, w, h, near)
      break
  }
  if (!near) {
    const tint = depth === 3 ? '#160b1d' : depth === 2 ? '#031a29' : depth === 4 ? '#02111f' : '#02051b'
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), tint + '22', tint + '51', tint + '26')
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 24000; i++) {
      c.fillStyle = random() < 0.5 ? '#a4dbef0a' : '#00041212'
      c.fillRect(random() * w, random() * h, random() * 2.55, 0.26 + random() * 1.35)
    }
  }
  return surface
}

function forest(c: Ctx, rand: Random, w: number, h: number, near: boolean) {
  const count = near ? 17 : 46
  for (let j = 0; j < count; j++) {
    // Broad, tangled kelp towering beyond view. Longer gaps catch emerald light.
    const x = (j / count) * w + rand() * 67
    if (near && (Math.cos(x * 0.011) < -0.5 || Math.abs(x - 935) < 158)) continue
    const length = h * (0.33 + rand() * 0.98)
    const sway = (rand() - 0.5) * 350
    const phase = rand() * TAU
    const stem = (u: number) =>
      x + sway * u + Math.sin(phase + u * 10) * 31 + Math.cos(phase * 2 + u * 18) * 14
    const pigment = near ? '#061d28' : '#072932'
    const color = near ? '#0c3737' : '#125248'
    const thick = 0.7 + rand() * 1.34
    c.save()
    c.globalAlpha = 0.26 + rand() * 0.27
    c.beginPath()
    for (let k = 0; k <= 126; k++) c.lineTo(stem(k / 126), h - (length * k) / 126)
    c.strokeStyle = pigment
    c.lineWidth = 11 * thick
    c.stroke()
    c.lineWidth = 2.6 * thick
    c.strokeStyle = color
    c.stroke()
    for (let k = 0; k < 30; k++) {
      const u = (k + rand() * 0.55) / 30,
        xx = stem(u),
        yy = h - length * u
      c.save()
      c.translate(xx, yy)
      c.scale((k % 2 ? 1 : -1) * thick, thick)
      c.rotate(0.18 + rand() * 1.2)
      path(c, 'M0 0 Q18 -24 8 -45 T23 -106 Q-13 -76 -6 -42 Q4 -24 0 0Z', pigment, color, 0.6)
      path(c, 'M0 0Q6 -16 2 -45T19 -99', undefined, color, 1)
      if (near && rand() > 0.76) {
        halo(c, 0, 0, 24, '#8e66ff', 0.25)
        oval(c, 0, 0, 1.7, 4.1, '#886ddd88')
      }
      c.restore()
    }
    c.restore()
  }
  for (let j = 0; j < (near ? 9 : 18); j++) {
    c.save()
    c.translate(rand() * w, 0)
    c.scale(1, rand() * 0.72 + 0.34)
    c.rotate((rand() - 0.5) * 0.45)
    for (let k = 0; k < 5; k++) {
      c.save()
      c.translate(rand() * 67, 0)
      const len = 90 + rand() * 330,
        end = (rand() - 0.5) * 106
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-30, len * 0.45, 56, len * 0.78, end, len)
      c.strokeStyle = near ? '#081924ae' : '#07253691'
      c.lineWidth = 1.2 + rand() * 5
      c.stroke()
      c.translate(end, len)
      c.rotate((rand() - 0.5) * 0.74)
      halo(c, 0, 0, 42, '#984fff', 0.22)
      path(c, 'M0 0Q18 9 0 32Q-16 9 0 0', '#2f225984', '#9752e571')
      path(c, 'M0 4Q6 16 0 30Q-5 17 0 4', '#914fee5c')
      dot(c, 0, 30, 1.5, '#c280fca3')
      c.restore()
    }
    c.restore()
  }
}

/** Split hot veins into fine, irregular cracks. Coordinates are local to a
 * cliff face or clipped rock chart, never free-floating above open water. */
export function fault(
  c: Ctx,
  rand: Random,
  x: number,
  y: number,
  len: number,
  tilt: number,
  amber: boolean,
  width = 2.4,
) {
  const color = amber ? '#ff6726' : '#eab65b'
  let px = x,
    py = y
  const count = Math.ceil(len / 17)
  const curve = new Path2D()
  curve.moveTo(x, y)
  for (let i = 0; i < count; i++) {
    const fall = (len / count) * (0.5 + rand())
    const xx = px + fall * tilt + (rand() - 0.5) * 32,
      yy = py + fall
    curve.lineTo(xx, yy)
    if (rand() < 0.51) {
      let u = xx,
        v = yy
      const dir = rand() < 0.5 ? 1 : -1
      for (let j = 0; j < 5; j++) {
        const a = u + dir * (4 + rand() * 11),
          b = v + (rand() - 0.3) * 25
        line(c, u, v, a, b, color + '86', width * (0.52 - j * 0.08))
        u = a
        v = b
      }
    }
    if (rand() > 0.18) {
      halo(c, px, py, 18 + width * 4, color, 0.31)
      dot(c, px, py, rand() * width, amber ? '#ffca7d' : '#fff097')
    }
    px = xx
    py = yy
  }
  for (const [size, paint] of [
    [width * 6, color + '16'],
    [width * 2.8, color + '48'],
    [width, color],
    [width * 0.4, amber ? '#ffb45c' : '#ffe596'],
  ] as const) {
    c.lineWidth = size
    c.strokeStyle = paint
    c.stroke(curve)
  }
}

function volcano(c: Ctx, rand: Random, w: number, h: number, near: boolean) {
  const count = near ? 16 : 44
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count) * w,
      y = h * (0.192 + rand() * 0.61)
    const radius = (near ? 66 : 38) * (0.84 + rand() * 0.7)
    const slope = (rand() - 0.5) * 0.38
    const pigment = near ? '#080d1c' : '#161525'
    if (near && i % 4 === 1) continue
    c.save()
    c.translate(x, y)
    c.transform(1, 0, slope, 1, 0, 0)
    const hot = rand() > 0.36
    if (hot) {
      for (let j = 0; j < 23; j++) {
        const f = j / 23,
          r = radius * (0.35 + f * 2)
        const x = Math.cos(f * 6 + i) * r * 0.32
        halo(c, x, -f * radius * 5, r, '#e6391c', 0.2 * (1 - f))
        halo(c, x, -f * radius * 6, r * 0.44, '#ffc467', 0.12 * (1 - f) ** 2)
      }
    }
    const outline = new Path2D()
    const steps = Math.ceil((h - y) / 30)
    for (let k = -1; k <= 1; k += 2) {
      if (k === 1) {
        // Eroded lips of distant basalt chimneys, partly hidden in steam.
        for (let j = 0; j < 11; j++) {
          outline.lineTo(radius * (j / 11 - 0.5) * 0.46, radius * (rand() - 0.75) * 0.22)
        }
      }
      for (let j = 0; j <= steps; j++) {
        const v = (k < 0 ? steps - j : j) / steps,
          xx = k * radius * (0.24 + rand() * 0.35 + 1.23 * v)
        outline.lineTo(xx, v * (h - y + 60))
      }
    }
    outline.closePath()
    c.fillStyle = stops(
      c.createLinearGradient(-radius * 0.6, 0, radius, 0),
      near ? '#281522' : '#321c26',
      pigment,
      pigment,
      '#341b25',
    )
    c.fill(outline)
    c.clip(outline)
    for (let j = 0; j < 62; j++) {
      const u = (rand() - 0.5) * radius * 2,
        v = rand() * (h - y)
      const run = 15 + rand() * 135
      line(c, u, v, u + run * 0.08, v + run, j % 2 ? '#6e433623' : '#03091868', rand() * 17 + 2)
    }
    if (hot) {
      halo(c, 0, 0, radius * 1.2, '#ff4819', 0.62)
      fault(c, rand, 0, 0, rand() * 205 + 55, 0.08, true, 0.7 + rand() * 1.4)
    }
    c.restore()
  }
  c.fillStyle = stops(c.createLinearGradient(0, h * 0.63, 0, h), '#8e2c1800', '#aa2e1a1d', '#fa60281f')
  c.fillRect(0, h * 0.63, w, h * 0.37)
}

function truss(c: Ctx, x: number, y: number, angle: number, len: number, r: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  for (const side of [-1, 1]) {
    line(c, 0, side * r, len, side * r, '#071624', r * 0.64)
    line(c, 0, side * r - 3, len, side * r - 3, '#806044', 2)
    line(c, 0, side * r + 2, len, side * r + 2, '#203b47', 2.2)
  }
  for (let x = 0, i = 0; x < len - r; x += r * 1.6, i++) {
    const h = r * (i % 2 ? -1 : 1)
    line(c, x, h, x + 1.6 * r, -h, '#081827', r * 0.3)
    line(c, x - 1, h - 1, x + 1.6 * r - 1, -h - 1, '#6a5d48', 1.3)
    dot(c, x, h, 4, '#263443')
    dot(c, x, h, 2, '#ad8248')
  }
  c.restore()
}

function dome(c: Ctx, x: number, y: number, scale: number, tilt: number, rand: Random) {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(scale, scale)
  // Internal framework behind the shattered pressure dome.
  halo(c, 33, -136, 443, '#31869d', 0.35)
  for (let i = 0; i < 12; i++) {
    const x = -220 + i * 38,
      y = -Math.sqrt(248 ** 2 - x * x) * (0.15 + rand() * 0.52)
    c.fillStyle = '#0e2432'
    c.fillRect(x, y, 42, 244)
    for (let j = 0; j < 6; j++) {
      const py = y + j * 9 + 8
      line(c, x + 5, py, x + 31, py, rand() < 0.19 ? '#e99545a8' : '#045972a3', 3)
    }
  }
  const pane = new Path2D(
    'M-266 0 A266 266 0 0 1 52 -261 L40 -226L87 -200L74 -177L154 -162L171 -199 A266 266 0 0 1 266 0 Z',
  )
  c.fillStyle = stops(
    c.createRadialGradient(-105, -235, 0, 0, -60, 350),
    '#8ce8fc66',
    '#2184a95e',
    '#09253ac1',
    '#0c1b2e',
  )
  c.fill(pane)
  c.save()
  c.clip(pane)
  for (let i = 0; i < 19; i++) {
    const x = rand() * 520 - 260
    line(c, x, -266, x - 105, 0, '#94e5e711', 3 + rand() * 36)
  }
  for (let i = -3; i <= 3; i++) {
    c.beginPath()
    c.moveTo(i * 14, -265)
    c.quadraticCurveTo(i * 83, -197, i * 82, 0)
    c.strokeStyle = '#122535'
    c.lineWidth = 8
    c.stroke()
    c.strokeStyle = '#8c7859'
    c.lineWidth = 1.7
    c.stroke()
  }
  for (let i = 0; i <= 4; i++) {
    const y = -26 - i * 51
    c.beginPath()
    c.moveTo(-277, y)
    c.quadraticCurveTo(0, y + 44, 277, y)
    c.strokeStyle = '#0b2134'
    c.lineWidth = 6
    c.stroke()
    c.strokeStyle = '#54858c'
    c.lineWidth = 1.1
    c.stroke()
  }
  for (const [u, v] of [
    [-122, -121],
    [78, -201],
    [147, -76],
  ]) {
    for (let j = 0; j < 10; j++) {
      let x = u,
        y = v
      const a = (TAU * (j + 0.48 * rand())) / 10
      for (let k = 0; k < 6; k++) {
        const px = x + Math.cos(a) * (5 + rand() * 25),
          py = y + Math.sin(a) * (4 + rand() * 26)
        line(c, x, y, px, py, '#9fcdd5c4', 1.8 - k * 0.32)
        x = px
        y = py
      }
    }
  }
  c.restore()
  c.lineWidth = 2.4
  c.strokeStyle = '#b7e5da'
  c.stroke(pane)
  ring(c, 0, 0, 272, '#061425', 13, Math.PI, TAU)
  ring(c, 0, 0, 278, '#ac7f4e', 3.3, Math.PI, TAU)
  ring(c, 0, 0, 269, '#436575', 3.3, Math.PI, TAU)
  for (let i = 0; i < 35; i++) {
    const a = (-Math.PI * (i + 0.4)) / 35
    dot(c, 272 * Math.cos(a), 272 * Math.sin(a), 2.2, '#a7845e')
  }
  path(c, 'M-297 -4 H290 L239 64V99H-213V54L-297 18Z', '#071824', '#7c6246', 3)
  for (let i = 0; i < 14; i++) {
    const x = -235 + 35 * i
    oval(c, x, 21, 10, 10, '#162739', '#685646', 3)
    dot(c, x, 21, 6, rand() > 0.82 ? '#f8b45a' : '#36718b')
    if (rand() > 0.74) halo(c, x, 21, 25, '#f1a155', 0.5)
  }
  for (const sign of [-1, 1]) truss(c, sign * 176, 67, Math.PI * 0.5 + sign * 0.085, 930, 33)
  truss(c, -231, 80, 0, 469, 23)
  c.restore()
}

function station(c: Ctx, rand: Random, w: number, h: number, near: boolean) {
  if (!near) {
    for (const x of [224, 697, 1100, 1581]) {
      const t = 125 + rand() * 270
      truss(c, x, t, 1.62, h, 17)
      line(c, x + 1, t, x + 12, t - 126, '#14222c', 6)
      halo(c, x + 12, t - 126, 21, '#fd473a', 0.59)
    }
    dome(c, 192, 889, 0.89, -0.18, rand)
    dome(c, 1480, 464, 1.22, 0.16, rand)
    truss(c, 0, 410, 0.13, w, 21)
    c.fillStyle = '#03152854'
    c.fillRect(0, 0, w, h)
    return
  }
  c.globalAlpha = 0.94
  dome(c, 774, 496, 1.04, -0.11, rand)
  dome(c, 1650, 989, 1.67, 0.28, rand)
  truss(c, -120, 54, 0.31, 845, 32)
  truss(c, 1080, 419, -0.29, 754, 32)
  truss(c, 100, 1003, -0.21, 997, 25)
  truss(c, 1108, -35, 1.61, 699, 24)
  truss(c, 1710, -40, 1.36, 773, 15)
  c.globalAlpha = 1
  for (let i = 0; i < 13; i++) {
    const x = rand() * w,
      y = rand() * 263 - 103
    c.beginPath()
    c.moveTo(x, y - 177)
    c.bezierCurveTo(x - 40, 499, x - 81, 715, x + 230 + rand() * 323, -23)
    c.strokeStyle = '#061724'
    c.lineWidth = 2 + rand() * 7
    c.stroke()
  }
}

function throne(c: Ctx, rand: Random, w: number, h: number, near: boolean) {
  if (!near) {
    halo(c, w / 2, h * 0.35, 850, '#4747d4', 0.28, 752)
    halo(c, w / 2, h * 0.7, 910, '#b0239f', 0.21, 442)
    for (let j = 0; j < 56; j++) {
      const a = rand() * TAU
      ring(
        c,
        w / 2,
        h / 2,
        204 + Math.floor(j / 8) * 30,
        j % 3 ? '#8453c633' : '#ffc67030',
        j % 8 === 0 ? 4 : 1,
        a,
        a + rand() * 1.5,
      )
    }
  }
  const count = near ? 11 : 26
  const scale = near ? 1.0 : 0.46
  for (let i = 0; i < count; i++) {
    const center = (i + 0.49) / count
    const distance = Math.abs(center - 0.5) * 2
    const x = w * center,
      y = h * (1.04 - 0.78 * distance - rand() * 0.28)
    const r = rand() * 84 * scale + 45
    c.save()
    c.translate(x, y)
    c.transform(1, 0, (center - 0.5) * 0.67, 1, 0, 0)
    const tooth = new Path2D()
    tooth.moveTo(-r, h)
    tooth.lineTo(-r * 0.67, 43)
    tooth.lineTo(-r * 0.46, -34)
    tooth.lineTo(-r * 0.38, -7)
    tooth.lineTo(-r * 0.32, -87)
    tooth.lineTo(-r * 0.07, -107 - rand() * 118)
    tooth.lineTo(r * 0.4, -44)
    tooth.lineTo(r * 0.42, -2)
    tooth.lineTo(r * 0.62, -31)
    tooth.lineTo(r * 0.64, 94)
    tooth.lineTo(r, h)
    tooth.closePath()
    c.fillStyle = stops(
      c.createLinearGradient(-r, 0, r, 0),
      '#251842',
      '#0c0920',
      '#17122a',
      '#191537',
      '#0c0b22',
    )
    c.fill(tooth)
    c.strokeStyle = '#8b48786e'
    c.lineWidth = 1.8
    c.stroke(tooth)
    c.clip(tooth)
    for (let j = 0; j < 61; j++) {
      const u = (rand() - 0.5) * r * 1.6,
        v = rand() * 676 - 150
      line(c, u, v, u + rand() * 13, v + rand() * 225, j % 2 ? '#a95ca811' : '#01032248', rand() * 11)
    }
    if (i % 3 !== 2) {
      fault(c, rand, 0, -98, 611, 0.04, false, 1.7)
      halo(c, 0, 15, r, '#ffc157', 0.24, 248)
    }
    c.restore()
  }
}
