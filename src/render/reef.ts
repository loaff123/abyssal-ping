import { clamp, lerp, rng } from '../engine/math'
import type { Frame } from '../engine/camera'
import type { DepthId, Point, WorldState, Wave } from '../game/types'
import { buffer, dot, halo, line, oval, stops, path as svg } from './draw'
import type { Ctx, Paint } from './draw'
import { flora } from './flora'
import { fault } from './backdrop'

type Sample = Point & { nx: number; ny: number; u: number }
type Bed = Point & {
  species: 'fan' | 'kelp' | 'tube'
  seed: number
  size: number
  hue: number
  angle: number
}
const DENSITY = 1.32
const palettes = {
  1: {
    rock: ['#0a2038', '#0b263d', '#0d2944', '#102e47', '#12354e', '#143d56'],
    bed: ['#071b2e', '#071a2d', '#061526'],
    edge: '#67dfdf',
    vein: '#1dcbce',
    flora: [0, 2, 1, 3, 4],
  },
  2: {
    rock: ['#0b222d', '#09262c', '#0c2f2f', '#0f3834', '#0d413a', '#165248'],
    bed: ['#081c25', '#071f23', '#051722'],
    edge: '#67ebbc',
    vein: '#38f1bc',
    flora: [1, 0, 5, 1, 2],
  },
  3: {
    rock: ['#111223', '#1c1924', '#251e28', '#2c2232', '#372a36', '#473038'],
    bed: ['#100f1c', '#130f18', '#0c0c1b'],
    edge: '#dd9063',
    vein: '#ff651f',
    flora: [6, 3, 2, 4, 1],
  },
  4: {
    rock: ['#101c2c', '#162533', '#1f2d38', '#2b353e', '#32404d', '#414c52'],
    bed: ['#0b1a28', '#0d1b24', '#071723'],
    edge: '#e2af6d',
    vein: '#d9a254',
    flora: [2, 4, 0, 1, 3],
  },
  5: {
    rock: ['#0f1228', '#17162f', '#211633', '#2a1e41', '#352346', '#38274b'],
    bed: ['#0b0e25', '#0b0b1f', '#07081a'],
    edge: '#de7ea3',
    vein: '#ec4e9f',
    flora: [7, 1, 2, 4, 7],
  },
}
const wrap = <T>(arr: T[], i: number) => arr[(i + arr.length) % arr.length]

/** Split long, collision-accurate edges into smoothly varying rock strata. */
function coast(points: Point[], rand: () => number, width: number, height: number) {
  const wind = Math.sign(
    points.reduce((a, p, i) => a + p.x * wrap(points, i + 1).y - p.y * wrap(points, i + 1).x, 0),
  )
  const normals = points.map((p, i) => {
    const next = wrap(points, i + 1)
    const dx = next.x - p.x,
      dy = next.y - p.y
    const length = Math.hypot(dx, dy)
    return { x: (wind * dy) / length, y: (-wind * dx) / length, length }
  })
  let u = 0
  const result: Sample[] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = wrap(points, i + 1)
    const n = normals[i],
      before = wrap(normals, i - 1),
      after = wrap(normals, i + 1)
    // Outer border seams are shared by adjacent collision polygons.
    if (
      a.x === 0 ||
      a.y === 0 ||
      b.x === 0 ||
      b.y === 0 ||
      a.x === width ||
      a.y === height ||
      b.x === width ||
      b.y === height
    )
      continue
    const count = Math.ceil(n.length / 5.6)
    for (let j = 0; j < count; j++) {
      const t = j / count
      const q = Math.pow(1 - t, 3) * 0.5,
        r = t * t * t * 0.5
      const nx = n.x * (1 - q - r) + before.x * q + after.x * r,
        ny = n.y * (1 - q - r) + before.y * q + after.y * r
      const wobble = (rand() - 0.5) * 4.7 + Math.sin(u * 0.102) * 1.6
      result.push({ x: lerp(a.x, b.x, t) + n.x * wobble, y: lerp(a.y, b.y, t) + n.y * wobble, nx, ny, u })
      u += n.length / count
    }
  }
  return result
}

function contour(c: Ctx, samples: Sample[], level: number, width: number, color: Paint, closed: boolean) {
  c.beginPath()
  for (const s of samples) {
    const inner =
      level + (Math.sin(s.u * 0.04 + level * 0.04) + Math.cos(s.u * 0.076)) * Math.min(5, 0.12 * level)
    c.lineTo(s.x - s.nx * inner, s.y - s.ny * inner)
  }
  if (closed) c.closePath()
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function stratum(c: Ctx, s: Sample, d: number, r: number, rand: () => number, palette: string[]) {
  const x = s.x - s.nx * d,
    y = s.y - s.ny * d
  const tilt = 0.37 * rand() - 0.16
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(s.nx, -s.ny) + tilt)
  const w = r * (0.64 + rand() * 0.72),
    h = r * (0.46 + rand() * 0.48)
  const j = Math.floor(lerp(3, 0.2, clamp(d / 74)) + rand() * 3)
  c.fillStyle = palette[j]
  c.beginPath()
  c.moveTo(-w, -h * 0.22)
  c.lineTo(-0.81 * w, -h * 0.76)
  c.lineTo(-0.34 * w, -h)
  c.lineTo(0.4 * w, -h * (0.71 + rand() * 0.35))
  c.lineTo(w, -0.46 * h)
  c.lineTo(0.78 * w, 0.4 * h)
  c.lineTo(0.08 * w, h * 1.6)
  c.lineTo(-0.59 * w, 0.73 * h)
  c.closePath()
  c.fill()
  c.save()
  c.clip()
  c.fillStyle = '#04122e66'
  c.beginPath()
  c.moveTo(-w, -0.58 * h)
  c.lineTo(-w * 0.2, -0.47 * h)
  c.lineTo(w * 0.55, -h * 0.78)
  c.lineTo(w * 1.5, 0)
  c.lineTo(0, 2 * h)
  c.lineTo(-w, h)
  c.fill()
  c.fillStyle = '#4b967c1e'
  c.beginPath()
  c.moveTo(-w, 0)
  c.lineTo(-w * 0.22, -h * 1.25)
  c.lineTo(0.7 * w, -h * 0.95)
  c.lineTo(w * 0.1, -0.47 * h)
  c.fill()
  for (let k = 0; k < 7; k++) {
    const x0 = -w + 2 * w * rand(),
      y0 = -h + rand() * h * 1.9
    line(
      c,
      x0,
      y0,
      x0 + w * 0.28,
      y0 - h * 0.22,
      rand() > 0.47 ? '#0413265e' : '#a7faee18',
      0.45 + rand() * 0.7,
    )
  }
  c.restore()
  c.restore()
}

function bulkhead(c: Ctx, edge: Sample[], rand: () => number) {
  for (let j = 1; j < edge.length - 11; ) {
    const steps = Math.min(edge.length - 1 - j, Math.floor(11 + rand() * 19))
    const a = edge[j],
      b = edge[j + steps]
    const dx = b.x - a.x,
      dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    j += steps + Math.floor(rand() * 7)
    if (len < 51) continue
    c.save()
    c.translate(a.x, a.y)
    c.rotate(Math.atan2(dy, dx))
    c.scale(1, dx * a.ny - dy * a.nx < 0 ? 1 : -1)
    const metal = stops(
      c.createLinearGradient(0, 0, 0, 34),
      '#dda767',
      '#7d5c3d',
      '#263440',
      '#142534',
      '#5b4b42',
      '#151e25',
    )
    c.fillStyle = metal
    c.fillRect(-2, 0, len + 3, 34)
    for (let k = 0; k < 4; k++) line(c, 0, 8 + k * 4, len, 8 + k * 4, k % 2 ? '#b3916939' : '#150f1c70', 1.8)
    line(c, 0, 4, len, 4, '#f3c17d', 1.2)
    line(c, 0, 28, len, 28, '#baa884', 0.9)
    line(c, 0, 37, len, 37, '#050914', 5)
    line(c, 0, 36, len, 36, '#b6804c', 1.9)
    for (let x = 6; x < len; x += 18) {
      dot(c, x, 10, 3, '#092131')
      dot(c, x - 0.3, 9, 1.8, '#a07e5d')
      dot(c, x - 0.7, 8.5, 0.8, '#f5cf8a')
      if (rand() > 0.81) halo(c, x, 17, 18, '#b8622c', 0.36)
    }
    if (rand() > 0.55) {
      for (let x = 15; x < len - 8; x += 13) {
        c.save()
        c.translate(x, 15)
        svg(c, 'M-5 0L2 0L-4 10H-11Z', '#e7b551a8')
        c.restore()
      }
    } else {
      const x = len * 0.41
      line(c, x, 21, x + 17, 21, '#3bbbd4', 4.3)
      line(c, x, 20.5, x + 17, 20.5, '#a7edee', 1.7)
      halo(c, x + 8, 20, 31, '#44d7ff', 0.53, 16)
    }
    c.restore()
  }
}

function drawBeds(c: Ctx, path: Path2D, shelves: Sample[][], width: number, height: number, depth: DepthId) {
  const random = rng(10291)
  const { rock, bed, edge: rim, vein } = palettes[depth]
  c.save()
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, height), ...bed)
  c.fill(path)
  c.clip(path)
  for (const samples of shelves) {
    for (let j = 4; j >= 0; j--) {
      const r = 6 + j * 7
      for (let i = 0; i < samples.length; i += 1 + Math.floor(random() * (2 + j))) {
        stratum(c, samples[i], j === 0 ? 3 : Math.pow(j, 1.5) * 14, (0.5 + random()) * r, random, rock)
      }
    }
  }
  if (depth === 4) for (const samples of shelves) bulkhead(c, samples, random)
  if (depth === 3 || depth === 5) {
    for (const samples of shelves) {
      for (let i = 14; i < samples.length; i += 19 + Math.floor(random() * 33)) {
        const { x, y, nx, ny } = samples[i]
        c.save()
        c.translate(x, y)
        c.rotate(Math.atan2(nx, -ny))
        const heat = depth === 3
        fault(
          c,
          random,
          0,
          3,
          81 + random() * (heat ? 87 : 262),
          random() * 0.66 - 0.33,
          heat,
          1.1 + random() * 3.6,
        )
        halo(c, 0, 0, 64, heat ? '#ff5723' : '#ffab42', 0.51)
        c.restore()
      }
    }
  }
  for (let i = 0; i < 24000; i++) {
    const x = random() * width,
      y = random() * height
    c.fillStyle = random() > 0.5 ? '#8ccfd428' : '#030e209c'
    c.fillRect(x, y, random() * 2.35, 0.35 + random())
  }
  c.restore()
  for (const [idx, edge] of shelves.entries()) {
    contour(c, edge, 0, 5, vein + '24', idx >= 4)
    contour(c, edge, 0, 1.65, rim + 'ad', idx >= 4)
    contour(c, edge, 4, 0.95, rim + '78', idx >= 4)
    for (let i = 0; i < edge.length; i += 2) {
      const pt = edge[i]
      if (random() > 0.21) continue
      halo(c, pt.x, pt.y, 12 + random() * 24, vein, 0.33)
      for (let j = 0; j < 6; j++) {
        const x = pt.x + random() * 20 - 10,
          y = pt.y + random() * 12 - 6
        oval(c, x, y, 0.3 + random() * 1.8, 0.3 + random() * 0.85, random() < 0.65 ? rim + 'ae' : vein + '99')
      }
    }
  }
}

function chart(c: Ctx, path: Path2D, shelves: Sample[][], w: number, h: number) {
  c.save()
  c.clip(path)
  c.fillStyle = '#11537066'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i <= w; i += 34) line(c, i, 0, i, h, '#34c5ef65', 0.75)
  for (let j = 0; j <= h; j += 34) line(c, 0, j, w, j, '#34c5ef65', 0.75)
  for (const [index, samples] of shelves.entries()) {
    const loop = index >= 4
    for (let j = 0; j < 15; j++) {
      c.globalAlpha = 1 - j / 16
      contour(c, samples, j * 9.4 + 3, j % 4 === 0 ? 1.4 : 0.84, j % 4 === 0 ? '#62fbd9' : '#27dce7c9', loop)
    }
    c.globalAlpha = 1
    for (let j = 0; j < samples.length; j += 3) {
      const p = samples[j],
        l = j % 15 === 0 ? 17 : 6
      line(c, p.x, p.y, p.x - p.nx * l, p.y - p.ny * l, '#b5fffbcc', 1.14)
    }
  }
  c.restore()
  for (const [index, edge] of shelves.entries()) {
    contour(c, edge, 0, 16, '#25c9d947', index >= 4)
    contour(c, edge, 0, 7, '#26dee89c', index >= 4)
    contour(c, edge, 0, 2.5, '#83fff4', index >= 4)
    for (let j = 0; j < edge.length; j += 10) {
      const p = edge[j]
      halo(c, p.x, p.y, 31, '#1adaf6', 0.62)
      dot(c, p.x, p.y, 1.95, '#e2ffff')
    }
  }
}

/** The mask samples retarded time at each radius. A point starts fading only
 * once sound reaches it, using the same cubic curve as the simulation. */
function sweepMask(c: Ctx, wave: Wave) {
  const r = Math.min(wave.radius, wave.maxRadius)
  if (r <= 0 || !wave.afterglow) return
  const g = c.createRadialGradient(wave.x, wave.y, 0, wave.x, wave.y, r)
  for (let i = 0; i <= 12; i++) {
    const u = i / 12
    const elapsed = clamp((wave.age - (r * u) / wave.speed) / wave.afterglow)
    g.addColorStop(u, 'rgba(255,255,255,' + (1 - elapsed * elapsed * (3 - 2 * elapsed)) + ')')
  }
  c.fillStyle = g
  c.beginPath()
  c.moveTo(wave.x, wave.y)
  c.arc(wave.x, wave.y, r, wave.angle - wave.halfAngle, wave.angle + wave.halfAngle)
  c.closePath()
  c.fill()
}

export class Reef {
  private rocks: HTMLCanvasElement
  private lines: HTMLCanvasElement
  private beds: Bed[] = []
  private mask = buffer(1, 1)
  constructor({ rocks, width, height, depthId }: WorldState) {
    const random = rng(0xc04a1)
    const base = buffer(width * DENSITY, height * DENSITY)
    const echo = buffer(width * DENSITY, height * DENSITY)
    base.ctx.scale(DENSITY, DENSITY)
    echo.ctx.scale(DENSITY, DENSITY)
    const p = new Path2D()
    const shelves = rocks.map((group) => {
      p.moveTo(group[0].x, group[0].y)
      for (const pt of group.slice(1)) p.lineTo(pt.x, pt.y)
      p.closePath()
      return coast(group, random, width, height)
    })
    drawBeds(base.ctx, p, shelves, width, height, depthId)
    chart(echo.ctx, p, shelves, width, height)
    this.rocks = base.surface
    this.lines = echo.surface
    for (const samples of shelves) {
      for (let j = 3; j < samples.length; j += 5 + Math.floor(random() * 10)) {
        if (depthId === 4 && random() < 0.74) continue
        const { x, y, nx, ny } = samples[j]
        const hue = random()
        const size = (22 + random() ** 2 * (ny > 0.5 ? 46 : 71)) * [0, 1, 1.31, 0.75, 0.59, 1.05][depthId]
        const a = Math.atan2(nx, -ny)
        const species = random()
        this.beds.push({
          x: x - nx * 5,
          y: y - ny * 5,
          angle: a + random() * 0.56 - 0.28,
          size,
          seed: Math.floor(random() * 10),
          hue: palettes[depthId].flora[hue < 0.32 ? 0 : hue < 0.71 ? 1 : hue < 0.87 ? 2 : hue < 0.93 ? 3 : 4],
          species:
            depthId === 3 && species < 0.58
              ? 'tube'
              : species < 0.49
                ? 'kelp'
                : species < 0.83
                  ? 'fan'
                  : 'tube',
        })
      }
    }
  }
  draw(c: Ctx, view: Frame, time: number) {
    c.drawImage(this.rocks, 0, 0, this.rocks.width / DENSITY, this.rocks.height / DENSITY)
    for (const b of this.beds) {
      if (
        b.x < view.x - 130 ||
        b.x > view.x + view.w + 130 ||
        b.y < view.y - 130 ||
        b.y > view.y + view.h + 130
      )
        continue
      flora(c, b.species, b.hue, b.seed, b.x, b.y, b.size, b.angle, time)
    }
  }
  /** Beyond the map on ultra-wide screens, fade the cut ends of the
   * mineral veins into the dark bedrock before the parallax resumes. */
  blendMargins(c: Ctx, v: Frame, w: number, h: number, tint: string) {
    const bleed = 48
    const shade = (gradient: CanvasGradient) => stops(gradient, tint + '00', [0.14, tint], tint + 'da')
    if (v.w > w) {
      c.fillStyle = shade(c.createLinearGradient(bleed, 0, -305, 0))
      c.fillRect(v.x, v.y, bleed - v.x, v.h)
      c.fillStyle = shade(c.createLinearGradient(w - bleed, 0, w + 305, 0))
      c.fillRect(w - bleed, v.y, v.x + v.w - w + bleed, v.h)
    }
    if (v.h > h) {
      c.fillStyle = shade(c.createLinearGradient(0, bleed, 0, -305))
      c.fillRect(v.x, v.y, v.w, bleed - v.y)
      c.fillStyle = shade(c.createLinearGradient(0, h - bleed, 0, h + 305))
      c.fillRect(v.x, h - bleed, v.w, v.y + v.h - h + bleed)
    }
  }
  illuminate(c: Ctx, v: Frame, waves: Wave[]) {
    if (!waves.some((w) => w.afterglow > 0)) return
    const { surface, ctx } = this.mask
    const z = Math.min(1.5, v.scale * v.ratio)
    const width = Math.ceil(v.w * z),
      height = Math.ceil(v.h * z)
    if (surface.width !== width || surface.height !== height) {
      surface.width = width
      surface.height = height
    }
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.scale(z, z)
    ctx.translate(-v.x, -v.y)
    for (const w of waves) sweepMask(ctx, w)
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = 0.055
    c.drawImage(surface, v.x, v.y, width / z, height / z)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(this.lines, 0, 0, this.lines.width / DENSITY, this.lines.height / DENSITY)
    c.globalAlpha = 0.94
    c.drawImage(surface, v.x, v.y, width / z, height / z)
    c.restore()
    ctx.restore()
  }
}
