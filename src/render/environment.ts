import type { Frame } from '../engine/camera'
import { clamp, rng, TAU } from '../engine/math'
import { raycast } from '../game/geometry'
import type { Anchor, Kelp, Mine, Point, Searchlight, Shockwave, Vent } from '../game/types'
import { buffer, dot, halo, line, oval, path, ring, stops, type Ctx } from './draw'
import { noiseField } from './oceanArt'

/** A masking meadow has broad, upright fronds with phosphorescent gas
 * bladders. Their roots and heights follow the acoustic ellipse. */
export function thicket(c: Ctx, k: Kelp, t: number, inside: boolean) {
  c.save()
  c.translate(k.x, k.y)
  const sway = t * 0.91 + k.x * 0.023
  const { rx, ry } = k
  halo(c, 0, 0, rx * 1.45, '#26f39b', inside ? 0.45 : 0.15, ry * 1.21)
  const strands = 19
  const rand = rng(Math.floor(k.x * 137 + k.y))
  for (let i = 0; i < strands; i++) {
    const u = (i / (strands - 1)) * 1.94 - 0.97
    const extent = ry * Math.sqrt(1 - u * u)
    const h = extent * (1.47 + rand() * 0.58)
    const root = u * rx
    const width = 6 + rand() * 13
    const phase = rand() * TAU
    const blade = (f: number) =>
      root +
      Math.sin(phase + 8 * f - 1.8 * t) * 6.2 +
      f * (11 * Math.cos(sway + u * 2 + 4 * f) + 9 * Math.sin(sway * 0.81 + 8 * f))
    const hue = i % 4 === 0 ? '#ca85ff' : i % 5 === 0 ? '#89fcac' : '#43ffca'
    const fill = stops(
      c.createLinearGradient(0, extent, 0, extent - h),
      '#061f2b00',
      '#074439d0',
      i % 4 === 0 ? '#673fa9aa' : '#13835ba9',
      hue + '89',
    )
    const stroke = stops(
      c.createLinearGradient(0, extent, 0, extent - h),
      '#0c473600',
      hue + '83',
      hue + 'cc',
    )
    c.beginPath()
    for (const side of [-1, 1])
      for (let j = 0; j <= 24; j++) {
        const f = side === -1 ? j / 24 : 1 - j / 24
        const twist = Math.sin(f * 10.5 + phase + sway) * Math.sin(Math.PI * f) * width
        c.lineTo(blade(f) + twist * side, extent - h * f)
      }
    c.fillStyle = fill
    c.fill()
    c.lineWidth = 0.79
    c.strokeStyle = stroke
    c.stroke()
    c.beginPath()
    for (let j = 0; j <= 24; j++) c.lineTo(blade(j / 24), extent - (h * j) / 24)
    c.lineWidth = 1.14
    c.stroke()
    for (let j = 0; j < 7; j++) {
      const f = (j + rand() * 0.36) * 0.085 + 0.37
      const x = blade(f),
        y = extent - h * f
      c.save()
      c.translate(x, y)
      c.scale(j % 2 ? -1 : 1, 1)
      c.rotate(0.2 * Math.sin(t + i + f * 5))
      path(c, 'M0 0Q18 -9 10 -28 Q-2 -17 0 0', hue + '41', hue + 'a5', 0.7)
      if (i % 2 === 0) {
        halo(c, 0, -1, 9, hue, 0.54)
        oval(c, 0, -1, 1.56, 2.7, hue + 'dc')
      }
      c.restore()
    }
  }
  for (let i = 0; i < 24; i++) {
    const u = (i * 0.7147 + t * 0.13) % 1
    const y = ry * (1 - 2 * u)
    const x = (rand() - 0.5) * rx * 1.72 * Math.sqrt(1 - (1 - 2 * u) ** 2) + Math.sin(4 * u + t) * 5
    halo(c, x, y, 8, '#67ffb6', 0.47)
    dot(c, x, y, 1.4, '#c8ffb3bf')
  }
  c.restore()
}

/** The two projections of the same noise volume wrap exactly one turn
 * vertically. Scroll them at different rates to model shear in the plume. */
function flowTexture() {
  const { ctx, surface } = buffer(180, 768)
  const noise = noiseField(7613)
  const image = ctx.createImageData(180, 384)
  for (let y = 0; y < 384; y++) {
    const a = (TAU * y) / 384
    const phase = (k: number) => Math.sin(a) * k
    const swirl = (k: number) => Math.cos(a) * k
    for (let x = 0; x < 180; x++) {
      const u = (x - 90) / 90
      const bend = noise(phase(2.4) + u * 3, swirl(2.4)) - 0.5
      const shear = u + bend * 0.31
      const f =
        noise(shear * 4 + swirl(1.4), phase(1.4)) * 0.51 +
        noise(shear * 13 + phase(4.55), swirl(4.55)) * 0.39 +
        noise(shear * 43 + swirl(16.3), phase(16.3)) * 0.1
      const temp = clamp(0.85 - Math.abs(u) * 0.6 + (f - 0.5) * 1.63)
      const alpha = clamp((1.39 - Math.abs(shear) * 1.55 + (f - 0.5) * 0.88) * clamp((1 - Math.abs(u)) * 6))
      const i = (y * 180 + x) * 4
      image.data[i] = 255
      image.data[i + 1] = 34 + temp * temp * 155
      image.data[i + 2] = 14 + temp * temp * 48
      image.data[i + 3] = 255 * alpha * (0.29 + f * 0.64)
    }
  }
  ctx.putImageData(image, 0, 0)
  ctx.putImageData(image, 0, 384)
  const { ctx: g, surface: plume } = buffer(180, 384)
  const falloff = stops(
    g.createLinearGradient(0, 0, 0, 384),
    '#ffffff00',
    [0.14, '#ffffffc9'],
    [0.34, '#ffffff'],
    '#ffffff',
  )
  return (c: Ctx, t: number, r: number, h: number) => {
    g.clearRect(0, 0, 180, 384)
    g.save()
    g.drawImage(surface, 0, (t * 241) % 384, 180, 384, 0, 0, 180, 384)
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.62
    g.drawImage(surface, 0, (t * 534) % 384, 180, 384, 18 + 4 * Math.sin(t * 6.3), 0, 145, 384)
    g.globalCompositeOperation = 'destination-in'
    g.globalAlpha = 1
    g.fillStyle = falloff
    g.fillRect(0, 0, 180, 384)
    g.restore()
    c.drawImage(plume, -r * 1.44, -h - 28, r * 2.88, h + 29)
  }
}
let flow: ReturnType<typeof flowTexture> | undefined

function column(c: Ctx, t: number, r: number, h: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  flow ??= flowTexture()
  flow(c, t, r, h)
  // Fast pressure jets shear against slower water at the outer boundary.
  for (let j = -3; j <= 3; j++) {
    const strand = (f: number) =>
      j * r * 0.26 + Math.sin(t * 8.5 - f * 14 - j) * 3 + Math.cos(t * 11.2 - f * 18 + j) * f * 6
    c.beginPath()
    for (const side of [-1, 1])
      for (let i = 0; i <= 27; i++) {
        const f = side === -1 ? i / 27 : 1 - i / 27
        const width =
          (1.72 - Math.abs(j) * 0.21) * (9 + Math.sin(f * 28 - t * 15 + j) * 3) * clamp((1 - f) * 5)
        const lift = (8 + 9 * Math.sin(t * 12 + j * 2.8) + Math.abs(j) * 4) * f ** 5
        c.lineTo(strand(f) + width * side, -f * h + lift)
      }
    c.fillStyle = stops(
      c.createLinearGradient(0, 0, 0, -h),
      '#ffae3639',
      '#fd52191f',
      [0.8, '#ff531717'],
      '#ff9e3e00',
    )
    c.fill()
  }
  for (let j = 0; j < 78; j++) {
    const f = (j * 0.729 + t * (0.85 + (j % 5) * 0.34)) % 1
    const x = Math.sin(j * 31.6) * r * (0.49 + f * 0.42) + 4 * Math.sin(j + t * 8)
    const y = -h * f
    c.globalAlpha = 0.86 * Math.sin(f * Math.PI) ** 0.6
    line(c, x, y, x + 2 * Math.cos(j * 9), y - 4 - Math.cos(j * 8) * 4, '#ffce66', 1.1 + (j % 3))
    if (j % 4 === 0) halo(c, x, y, 21, '#fa4911', 0.58)
  }
  c.globalAlpha = 1
  const rand = rng(6123)
  for (let i = 0; i < 62; i++) {
    const f = (t * (0.82 + rand() * 0.83) + rand()) % 1
    const x = (rand() - 0.5) * r * (1.46 + 1.83 * f),
      y = -h + 42 - f * (84 + rand() * 63)
    const mist = i % 4 === 0
    halo(c, x, y, (mist ? 34 : 16) + 31 * f, mist ? '#ffc38f' : '#ff6122', (1 - f) * 0.2, 22 + f * 36)
    if (i % 2) dot(c, x, y, 2.23 * (1 - f), '#ffdb91')
    if (mist) oval(c, x, y, 1 + f * 5, 1 + f * 6, undefined, '#ffd7ad80', 0.68)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 25; i++) {
      const f = (t * (0.32 + rand() * 1.17) + rand()) % 1
      const x = side * r * (0.67 + rand() * 0.53) + Math.sin(t * 4.4 + i) * 5
      const y = -h * f
      halo(c, x, y, 9 + 13 * rand(), '#ff661e', 0.27 * Math.sin(f * Math.PI), 31 + 37 * rand())
    }
  }
  halo(c, 0, -h * 0.32, r * 1.27, '#ff5b10', 0.67, h * 0.86)
  c.restore()
}

export function geyser(c: Ctx, vent: Vent, t: number, abyss: boolean) {
  const { state, timer, width, height } = vent
  const r = width / 2
  const active = state === 'erupting',
    warn = state === 'warning'
  const heat = active ? 1 : warn ? 0.61 + clamp(1 - timer / 1.6) * 0.39 : 0.18
  const boil = 0.5 + Math.sin(t * 13 + vent.x) * 0.5
  c.save()
  c.translate(vent.x, vent.y)
  if (abyss) {
    c.save()
    const foot = stops(c.createLinearGradient(0, 6, 0, 157), '#211027', '#1b102ccd', '#301b3200')
    path(c, 'M-63 12L-71 53L-59 70L-73 136L-34 121L-17 177L32 145L65 114L53 94L76 57L68 15Z', foot)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      path(c, 'M46 22L54 64L44 76L32 117L30 63L20 31Z', '#612e4b54')
      path(c, 'M0 16L14 43L11 57L25 69L14 96M32 17L45 46L37 59L41 69', undefined, '#f199457a', 1.39)
      halo(c, 28, 28, 38, '#ff5b19', 0.21, 93)
      c.restore()
    }
    c.restore()
  }
  halo(c, 0, -6, 124, '#ff3717', heat, 105)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    const rock = stops(c.createLinearGradient(0, -8, 0, 29), '#f35a1d', '#66222c', '#2b1929', '#120d1c')
    path(c, 'M-5 0L26 -9L36 -5L43 -20L54 -13L55 2L67 5L74 24L51 22L33 34L-3 24Z', rock, '#6c4152', 1)
    path(c, 'M30 -4L43 4L39 10L49 21L51 17L56 24M12 8L19 18L11 27', undefined, '#ff752f', 1.6)
    path(c, 'M47 -13L51 4L65 11L58 13L46 7Z', '#150e22')
    c.restore()
  }
  oval(c, 0, 0, 44, 11, '#320f24', '#fd7139', 2.3)
  oval(c, 0, 0, 37, 6.5, active || warn ? '#f94816' : '#9a321c', '#ffa03c', 1.1)
  halo(c, 0, 1, 61, '#ffc44a', heat, 13)
  if (warn || active) {
    halo(c, 0, -height * 0.5, r * 1.46, '#ff5b16', 0.28 + heat * 0.23, height * 0.81)
    if (warn) {
      flow ??= flowTexture()
      c.save()
      c.setLineDash([5, 5])
      c.lineDashOffset = 8 * t
      for (const side of [-1, 1]) {
        line(c, side * r, 0, side * r, -height, '#ffac5071', 1.3)
      }
      line(c, -r, -height, r, -height, '#ffb25280', 1.14)
      c.restore()
      for (let i = 0; i < 3; i++) {
        const f = (t * 1.51 + i * 0.333) % 1
        c.save()
        c.translate(0, -32 - f * (height - 44))
        c.globalAlpha = 0.68 + 0.32 * boil
        path(c, 'M-12 6L0 -1L12 6', undefined, '#ffad4e', 2.2)
        c.restore()
      }
      ring(c, 0, -24, 19, '#ff814a', 2.3, -Math.PI / 2, TAU * clamp(1 - timer / 1.6) - Math.PI / 2)
    } else column(c, t, r, height)
  }
  for (let i = 0; i < (active ? 38 : warn ? 55 : 9); i++) {
    const u = (t * (0.28 + 0.47 * heat + (i % 6) * 0.087) + i * 0.651) % 1
    const x = (r * 0.78 + u * 10) * Math.cos(i * 37.43) + Math.sin(t * 4 + i + u * 10) * 4
    const y = -u * height * (active ? 1 : warn ? 0.85 : 0.29)
    const size = 0.81 + (i % 6) * 0.6 + u * 1.37
    c.globalAlpha = (1 - u) * (warn || active ? 0.98 : 0.53)
    oval(c, x, y, size, size * 1.13, active ? '#ffbb55' : '#f8783728', '#ffb454', 0.84)
    dot(c, x - size * 0.3, y - size * 0.41, size * 0.33, '#fff4c4')
  }
  c.globalAlpha = 1
  c.restore()
}

/** Render exactly the sensor sweep, cutting it off at the first solid face. */
export function beacon(c: Ctx, light: Searchlight, rocks: Point[][], t: number) {
  const { x, y, angle, range, halfAngle, triggered } = light
  const f = 0.5 + 0.5 * Math.sin(t * 7)
  c.save()
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 0; i <= 34; i++) {
    const a = angle + halfAngle * (i / 17 - 1)
    const end = { x: x + range * Math.cos(a), y: y + range * Math.sin(a) }
    const edge = raycast(rocks, light, end) ?? end
    c.lineTo(edge.x, edge.y)
  }
  c.clip()
  c.translate(x, y)
  c.rotate(angle)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = triggered ? 0.97 : 0.66 + 0.18 * f
  const red = triggered ? '#ff162b' : '#ff2843'
  c.fillStyle = stops(c.createLinearGradient(0, 0, range, 0), red + 'db', red + '5c', red + '2b', red + '17')
  const breadth = range * Math.sin(halfAngle)
  c.fillRect(0, -breadth, range, breadth * 2)
  for (const side of [-1, 1]) {
    line(c, 0, 0, range, side * range * Math.tan(halfAngle), red + 'dd', 3.72)
    line(c, 0, 0, range, side * range * Math.tan(halfAngle * 0.38), red + '2f', 2)
  }
  for (let i = 0; i < 5; i++) {
    const u = (i / 5 + t * 0.47) % 1
    ring(c, 0, 0, range * u, red + '72', i % 2 ? 1 : 2.7, -halfAngle, halfAngle)
  }
  ring(c, 0, 0, range - 1, red + 'dc', 2, -halfAngle, halfAngle)
  for (let i = 1; i <= 37; i++) {
    const a = Math.sin(i * 0.62 + t * 0.27) * halfAngle,
      d = ((i * 0.687 + 0.035 * t) % 1) * range
    dot(c, d * Math.cos(a), d * Math.sin(a), i % 2 ? 1 : 1.52, '#ff867c91')
  }
  c.restore()
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const brass = stops(c.createLinearGradient(0, -18, 0, 18), '#efbf7b', '#725136', '#321e2e', '#a66b45')
  dot(c, 0, 0, 21, '#101323')
  ring(c, 0, 0, 19, brass, 5.37)
  path(c, 'M-14 -12H4L20 -16V16L4 12H-14Z', brass, '#e9bc81', 1.3)
  for (let j = 0; j < 3; j++) line(c, -10 + j * 5, -10, -10 + j * 5, 10, '#241b25', 2.85)
  oval(c, 20, 0, 7, 15, '#d31835', '#ffa561', 2)
  oval(c, 22, 0, 3.8, 11, '#ffdba0')
  halo(c, 24, 0, 58, '#ff183b', 0.61 + 0.29 * f)
  halo(c, 23, 0, 16, '#fff598', 0.78)
  c.restore()
}

export function battery(c: Ctx, m: Mine, p: Point, t: number, current = 0) {
  c.save()
  c.translate(p.x, p.y + Math.sin(m.y + t * 2.46) * 1.74)
  c.rotate(m.flight ? t * 7 : 0.12 * Math.sin(t + m.x))
  halo(c, 0, 0, 67, '#2dc6ff', 0.56 + 0.26 * m.glow)
  const steel = stops(
    c.createLinearGradient(-18, 0, 17, 0),
    '#405c72',
    '#b4c8d8',
    '#507693',
    '#233a50',
    '#63533d',
  )
  const brass = stops(
    c.createLinearGradient(-16, 0, 16, 0),
    '#7f5026',
    '#ffffae',
    '#dd8537',
    '#ae6826',
    '#422b3a',
  )
  const glass = stops(c.createLinearGradient(-9, 0, 9, 0), '#1763b2', '#75efff', '#35a9ec', '#183984')
  path(c, 'M-14 -19L-18 -14V15L-13 20H13L18 14V-14L13 -19Z', steel, '#e2c698', 1.47)
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(1, sign)
    path(c, 'M-14 13H14V22H-14ZM-7 22V26H7V22Z', brass, '#573838', 1.15)
    if (current) {
      halo(c, 0, 26, 32 * current, '#158aff', current)
      halo(c, 0, 26, 28, '#51faff', current, 6)
      line(c, -8, 26, 8, 26, '#edffff', 3)
    } else line(c, -5, 26, 5, 26, '#b3fbff', 2)
    line(c, -15, -11, -15, 12, '#192a40', 2.7)
    c.restore()
  }
  path(c, 'M-10 -13H10V13H-10Z', glass, '#0a293e', 2.5)
  path(c, 'M6 -11H0L-6 2H-1L-4 11L7 -3H1Z', '#fffdb1', '#0d335b', 0.94)
  halo(c, 0, -24, 17, '#50e9ff', 0.69)
  c.restore()
}

export function lightning(c: Ctx, a: Point, b: Point, t: number) {
  const u = t * 14
  const dx = b.x - a.x,
    dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  const n = Math.max(4, Math.round(len / 12))
  const rand = rng(Math.floor(u) * 1549 + Math.floor(a.x) * 314)
  c.save()
  c.translate(a.x, a.y)
  c.rotate(Math.atan2(dy, dx))
  c.globalCompositeOperation = 'lighter'
  const trace = new Path2D()
  trace.moveTo(0, 0)
  for (let i = 1; i < n; i++) {
    const x = (i * len) / n,
      y = (rand() - 0.5) * 16 + 3 * Math.cos(t * 9 + i * 0.8)
    trace.lineTo(x, y)
    if (i % 4 === 1) {
      const side = rand() < 0.5 ? -1 : 1
      line(c, x, y, x + 7, y + 9 * side, '#5ca9ffda', 1.33)
      line(c, x + 7, y + 9 * side, x + 21, y + 11 * side, '#4aa7ff86', 0.97)
      halo(c, x, y, 18, '#318bff', 0.44)
    }
  }
  trace.lineTo(len, 0)
  for (const [width, color] of [
    [18, '#0f5aff1f'],
    [8, '#1554ff55'],
    [3.7, '#34baff'],
    [1.65, '#bcf5ff'],
  ] as const) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke(trace)
  }
  const p = (u * 0.096) % 1
  halo(c, len * p, 0, 28, '#46a7ff', 0.84)
  halo(c, 0, 0, 21, '#287aff', 0.81)
  halo(c, len, 0, 21, '#287aff', 0.82)
  c.restore()
}

/** The throne anchors emerge from smaller, golden-veined basalt columns. */
export function pylon(c: Ctx, a: Anchor, t: number) {
  c.save()
  c.translate(a.x, a.y)
  const shell = stops(
    c.createLinearGradient(-21, 0, 23, 0),
    '#151535',
    '#22455b',
    '#112643',
    '#08172c',
    '#351536',
  )
  halo(c, 0, 30, 48, '#38eaa9', 0.22, 105)
  path(
    c,
    'M-19 -19L-8 4L-22 22L-16 45L-19 51L-10 69L-5 58L0 83L8 67L12 47L15 54L21 31L10 14L21 -16L0 0Z',
    shell,
    '#4e9fa6',
    1.2,
  )
  path(c, 'M0 8L-7 21L1 31L-4 43L3 66L5 47L2 35L11 23Z', '#153d4d', '#1b9f87', 1)
  path(c, 'M-14 21L-2 24L-6 32L-1 37L-3 51M14 25L10 37L5 40L10 49', undefined, '#f9c374', 1.4)
  for (let i = 0; i < 3; i++) {
    oval(c, 0, 22 + i * 5, 21 - i * 2.1, 6, undefined, i === 1 ? '#9efdc5' : '#d59346', 1.56)
  }
  halo(c, 0, 37, 30, '#28f4ad', 0.25 + 0.11 * Math.cos(t * 3))
  c.restore()
}

export function shock(c: Ctx, w: Shockwave, v: Frame) {
  const r = w.radius
  if (!r || w.x + r < v.x || w.x - r > v.x + v.w || w.y + r < v.y || w.y - r > v.y + v.h) return
  const boss = w.kind === 'boss'
  const pigment = boss ? '#ff2158' : '#ff663e'
  const start = w.angle - w.halfAngle,
    end = w.angle + w.halfAngle
  c.save()
  const band = stops(
    c.createRadialGradient(w.x, w.y, Math.max(0, r - 47), w.x, w.y, r),
    pigment + '00',
    pigment + '29',
    pigment + 'a0',
  )
  c.fillStyle = band
  c.beginPath()
  c.moveTo(w.x, w.y)
  c.arc(w.x, w.y, r, start, end)
  c.fill()
  ring(c, w.x, w.y, r, pigment + '47', 18, start, end)
  ring(c, w.x, w.y, r, pigment, 6.5, start, end)
  ring(c, w.x, w.y, r, '#ffe8a6', 1.96, start, end)
  if (r > 15) ring(c, w.x, w.y, r - 12, '#ffa570ba', 1.6, start, end)
  for (let i = start; i < end; i += 44 / Math.max(r, 1)) {
    const x = Math.cos(i),
      y = Math.sin(i)
    line(c, w.x + x * r, w.y + y * r, w.x + x * (r - 18), w.y + y * (r - 18), '#ffd49bb3', 1.52)
  }
  c.restore()
}
