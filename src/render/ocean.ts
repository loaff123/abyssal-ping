import { clamp, rng, TAU } from '../engine/math'
import { buffer, type Ctx } from './draw'
import { lightFan, reefs, surface, water } from './oceanArt'
import type { DepthId } from '../game/types'
import { abyssBackdrop } from './backdrop'
import { halo } from './draw'

const wrap = (value: number, size: number) => value - size * Math.floor(value / size)

// An oblique view from below. The far wing banks before the near wing, with
// a delayed wave travelling down the whip-like tail.
function manta(g: Ctx, x: number, y: number, scale: number, t: number, opacity: number) {
  g.save()
  g.translate(x, y + Math.cos(t) * 5 * scale)
  g.scale(scale, scale)
  g.rotate(0.105 + Math.sin(0.63 * t) * 0.042)
  g.globalAlpha = opacity
  const far = 21 * Math.cos(t + 0.44),
    near = 28 * Math.sin(t)
  const end = 14 * Math.sin(t - 3.3)
  g.fillStyle = '#0a3b62'
  g.beginPath()
  g.moveTo(-44, -9)
  g.bezierCurveTo(-11, -34, 24, -25, 63 + far, -70 + far)
  g.bezierCurveTo(56 + far * 0.54, -40 + far, 28, -28, 31, -9)
  g.quadraticCurveTo(31, -6, 38, -5)
  g.quadraticCurveTo(37, -1, 33, 3)
  g.bezierCurveTo(74, 4, 108, 26 + 18 * Math.sin(t - 1.7), 198, end)
  g.bezierCurveTo(109, 27 + 18 * Math.sin(t - 1.7), 73, 8, 31, 7)
  g.lineTo(36, 12)
  g.quadraticCurveTo(22, 10, 19, 23)
  g.bezierCurveTo(12, 44, 38 + near * 0.7, 71, 57 + near, 85 + near * 0.42)
  g.bezierCurveTo(25 + near * 0.8, 80 + near * 0.33, -29, 47, -44, 17)
  g.quadraticCurveTo(-54, 9, -67, 15)
  g.quadraticCurveTo(-65, 6, -51, 5)
  g.lineTo(-48, -4)
  g.quadraticCurveTo(-65, -4, -62, -17)
  g.quadraticCurveTo(-55, -9, -44, -9)
  g.closePath()
  g.fill()
  g.clip()

  const belly = g.createRadialGradient(-25, 0, 0, -12, 10, 63)
  belly.addColorStop(0, '#4ba6b775')
  belly.addColorStop(0.5, '#23749571')
  belly.addColorStop(1, '#0a476000')
  g.fillStyle = belly
  g.beginPath()
  g.moveTo(-46, -6)
  g.quadraticCurveTo(-32, -5, -6, -19)
  g.quadraticCurveTo(12, -24, 31, -33 + far * 0.15)
  g.quadraticCurveTo(9, -16, 17, 10)
  g.quadraticCurveTo(4, 26, 19 + near * 0.4, 53)
  g.quadraticCurveTo(-21, 31, -46, 8)
  g.fill()
  g.fillStyle = '#031a3b'
  g.beginPath()
  g.ellipse(-44, 13, 2.6, 1.6, 0.3, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#aedbe5'
  g.fillRect(-45, 12, 1.5, 1.5)
  g.strokeStyle = '#062847aa'
  g.lineWidth = 1.35
  for (let i = 0; i < 5; i++) {
    const a = -35 + i * 4.7
    g.beginPath()
    g.moveTo(a, 6)
    g.quadraticCurveTo(a + 3, 10, a + i * 1.1 + 2, 12 + i * 0.72)
    g.stroke()
    g.beginPath()
    g.moveTo(a, -2)
    g.quadraticCurveTo(a + 2, -6, a + i + 1, -8 - i * 0.46)
    g.stroke()
  }
  g.fillStyle = '#80dddc99'
  for (let i = 0; i < 15; i++) {
    const a = i / 15
    g.beginPath()
    g.arc(
      -40 + 74 * a + near * 0.69 * a * a,
      17 + 79 * a - 24 * a * a + near * 0.22 * a * a,
      0.5 + (1 + Math.sin(11 * i)) * 0.41,
      0,
      2 * Math.PI,
    )
    g.fill()
    g.beginPath()
    g.arc(
      -42 + 72 * a + far * 0.57 * a * a,
      -7 - 42 * a + 13 * a * a + far * 0.2 * a * a,
      0.3 + (1 + Math.cos(8 * i)) * 0.38,
      0,
      2 * Math.PI,
    )
    g.fill()
  }
  g.restore()
}

function shoals() {
  const rand = rng(2231)
  // x, y, width, count, size, velocity
  return [
    [1068, 174, 218, 34, 15, -18],
    [583, 310, 152, 22, 9, 11],
    [803, 553, 285, 31, 24, -21],
    [301, 115, 187, 19, 12, 13],
    [1220, 381, 186, 18, 10, -9],
    [390, 640, 205, 17, 16, 18],
  ].map(([x, y, width, count, size, speed]) => ({
    x,
    y,
    speed,
    size,
    fish: Array.from({ length: count }, () => {
      const s = rand() - 0.5
      return {
        ox: s * width,
        oy: (rand() - 0.5) * width * (0.37 - 0.78 * s ** 2),
        length: size * (0.44 + 0.79 * rand()),
        phase: rand() * TAU,
      }
    }),
  }))
}

function drawShoals(
  g: Ctx,
  schools: ReturnType<typeof shoals>,
  t: number,
  cx: number,
  cy: number,
  title: boolean,
) {
  g.fillStyle = '#021930'
  for (const school of schools) {
    const { x, y, speed, size } = school
    const z = size * 0.016
    const headX = wrap(x + t * speed - cx * z + 216, 1712) - 216
    const headY = wrap(y - cy * z + 140, 1000) - 140
    const sign = Math.sign(speed)
    g.globalAlpha = (title ? 0.45 : 0.26) + z * 0.56
    g.beginPath()
    for (const fish of school.fish) {
      const { ox, oy, length, phase } = fish
      const drift = t * 0.71 + 0.01 * ox * sign
      const px = headX + ox + 8 * Math.cos(t * 0.54 + phase)
      const py = headY + oy + 18 * Math.sin(drift) + 3 * Math.sin(phase + t)
      const dx = sign * length,
        dy = length * (0.17 * Math.cos(drift) + 0.09 * Math.sin(phase + t * 1.05))
      const tail = 0.84 + 0.11 * Math.sin(8 * t + phase)
      g.moveTo(px, py)
      g.quadraticCurveTo(px - 0.32 * dx, py - 0.25 * length - 0.32 * dy, px - 0.68 * dx, py - 0.7 * dy)
      g.lineTo(px - tail * dx, py - 0.16 * length - dy)
      g.lineTo(px - (tail - 0.048) * dx, py - dy)
      g.lineTo(px - tail * dx, py + 0.16 * length - dy)
      g.lineTo(px - 0.68 * dx, py + 0.04 * length - 0.7 * dy)
      g.quadraticCurveTo(px - 0.3 * dx, py + 0.24 * length - 0.3 * dy, px, py)
    }
    g.fill()
  }
}

function plankton(depth: DepthId = 1) {
  const rand = rng(7748)
  const { ctx: g } = buffer(40, 40)
  const glow = g.createRadialGradient(20, 20, 0, 20, 20, 20)
  const color = ['', '#2fe5ff', '#67ffbf', '#ff7a26', '#74daff', '#f36eba'][depth]
  glow.addColorStop(0, depth === 3 ? '#fff2b1' : '#e0fff8')
  glow.addColorStop(0.09, depth === 1 ? '#befffd' : color)
  glow.addColorStop(0.16, depth === 1 ? '#5efff569' : color + '81')
  glow.addColorStop(0.4, color + '25')
  glow.addColorStop(1, color + '00')
  g.fillStyle = glow
  g.fillRect(0, 0, 40, 40)
  const points = Array.from({ length: 360 }, () => {
    const z = rand()
    return {
      x: rand() * 1320,
      y: rand() * 760,
      depth: 0.2 + z * 0.66,
      size: 1.85 + 6.1 * z ** 4 + (rand() < 0.042 ? rand() * 10 : 0),
      phase: rand() * TAU,
      drift: 3 + 6 * rand(),
    }
  })
  return { sprite: g.canvas, points }
}

/** Cached water textures, two parallax reef planes, schools and marine snow. */
export class Ocean {
  private readonly base = water()
  private readonly caustic = surface()
  private readonly rays = lightFan(false)
  private readonly shafts = lightFan(true)
  private readonly far = reefs(false)
  private readonly near = reefs(true)
  private readonly schools = shoals()
  private readonly snow = plankton()
  private abyss?: {
    id: DepthId
    far: HTMLCanvasElement
    near: HTMLCanvasElement
    snow: ReturnType<typeof plankton>
  }

  prepare(id: DepthId) {
    if (id === 1) {
      this.abyss = undefined
      return
    }
    if (id === this.abyss?.id) return
    this.abyss = { id, far: abyssBackdrop(id, false), near: abyssBackdrop(id, true), snow: plankton(id) }
  }

  draw(
    g: Ctx,
    width: number,
    height: number,
    time: number,
    camX: number,
    camY: number,
    title: boolean,
    depth: DepthId = 1,
  ) {
    if (width <= 0 || height <= 0) return
    const cx = title ? 0 : (camX * 1280) / width
    const cy = title ? 0 : (camY * 720) / height
    const surfaceShift = clamp(cy * 0.19, 0, 190)
    const sunlight = clamp(1 - cy / 1080)
    g.save()
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.scale(width / 1280, height / 720)
    if (depth !== 1) {
      this.prepare(depth)
      this.deep(g, time, cx, cy)
      g.restore()
      return
    }
    g.drawImage(this.base, 0, 0)
    g.globalAlpha = title ? 0.78 : 0.48
    this.pan(g, this.far, 0.25, cx, cy, time)

    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.31 + 0.035 * Math.cos(time * 0.28)
    g.drawImage(this.rays, -80 + 16 * Math.cos(time * 0.43), 0, 1460, 776)
    g.globalCompositeOperation = 'source-over'
    // A following pair swims into the light while the previous pair recedes.
    const spacing = title ? 960 : 1920
    const first = wrap(717 - time * 8 - cx * 0.27 + 320, spacing) - 320
    for (let mx = first; mx < 1360; mx += spacing) {
      const phase = (mx - 717) * 0.002
      const my = 129 + 14 * Math.sin(time * 0.22 + phase) - cy * 0.18
      manta(g, mx + 210, my - 49, 0.4, time * 1.49 + 2 + phase, title ? 0.49 : 0.27)
      manta(g, mx, my, title ? 0.92 : 0.78, time * 1.08 + phase, title ? 0.83 : 0.45)
    }
    drawShoals(g, this.schools, time, cx, cy, title)
    g.globalAlpha = title ? 0.94 : 0.62
    this.pan(g, this.near, 0.5, cx, cy, time)

    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = 0.54 + 0.12 * sunlight + 0.06 * Math.sin(time * 0.31)
    g.drawImage(this.shafts, -80 + 21 * Math.sin(time * 0.37), -0.45 * surfaceShift, 1460, 765)
    g.globalAlpha = sunlight * (0.55 + 0.06 * Math.cos(time * 0.64))
    g.drawImage(this.caustic, -64 + Math.cos(time * 0.23) * 45, -2 - surfaceShift)
    g.globalAlpha = sunlight * (0.46 + 0.03 * Math.sin(time * 0.78))
    g.drawImage(
      this.caustic,
      -23 - Math.sin(time * 0.49) * 19,
      -11 - surfaceShift,
      1340,
      183 + Math.sin(time * 0.37) * 15,
    )
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    if (!title) {
      g.fillStyle = 'rgba(3,18,42,' + (0.52 + 0.17 * clamp(cy / 1100)) + ')'
      g.fillRect(0, 0, 1280, 720)
    }
    for (const p of this.snow.points) {
      const { size, depth, phase, drift } = p
      const x =
        wrap(p.x - cx * depth + time * drift * 0.6 + depth * 18 * Math.sin(phase + time * 0.38), 1320) - 20
      const y =
        wrap(p.y - cy * depth + time * drift * (depth - 0.42) + 8 * Math.cos(phase + time * 0.5), 760) - 20
      g.globalAlpha = (title ? 0.61 : 0.4) * (0.73 + 0.27 * Math.sin(phase + time * 1.1))
      g.drawImage(this.snow.sprite, x - size, y - size, 2 * size, 2 * size)
    }
    if (title) {
      g.globalAlpha = 1
      const shade = g.createLinearGradient(0, 0, 680, 0)
      shade.addColorStop(0, '#010f21ee')
      shade.addColorStop(0.52, '#031429ba')
      shade.addColorStop(1, '#02122b00')
      g.fillStyle = shade
      g.fillRect(0, 0, 680, 720)
    }
    g.restore()
  }

  private deep(g: Ctx, t: number, cx: number, cy: number) {
    const { id, far, near, snow } = this.abyss!
    this.pan(g, far, 0.25, cx, cy, t)
    if (id === 2) drawShoals(g, this.schools, t, cx, cy, false)
    g.globalCompositeOperation = 'lighter'
    const shaft = [0, 0, 0.56, 0.056, 0.223, 0.108][id]
    g.globalAlpha = shaft * 0.61
    g.drawImage(this.rays, -80 + 21 * Math.sin(t * 0.4) - cx * 0.025, -34, 1460, 780)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = [0, 0, 0.72, 0.72, 0.57, 0.75][id]
    this.pan(g, near, 0.5, cx, cy, t)
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = shaft * (0.95 + 0.05 * Math.sin(t * 0.25))
    if (id === 3) {
      g.save()
      g.transform(-1, 0, 0, -1, 1280, 720)
      g.drawImage(this.shafts, -85, 0, 1450, 792)
      g.restore()
    } else {
      g.drawImage(this.shafts, -55 + 21 * Math.cos(t * 0.33), -60, 1450, 780)
      g.globalAlpha = shaft * 0.45
      g.drawImage(this.caustic, -32 + 27 * Math.cos(t * 0.44), -49)
    }
    g.globalAlpha = 1
    if (id === 5) {
      halo(g, 818, 100, 703, '#4687ff', 0.072 + 0.035 * Math.sin(t * 0.8))
      halo(g, 681, 726, 830, '#ff239e', 0.063 + 0.031 * Math.sin(t * 1.42))
    } else if (id === 3) {
      halo(g, 387, 675, 712, '#ff4819', 0.106 + 0.039 * Math.sin(t * 1.6), 463)
    }
    g.globalCompositeOperation = 'source-over'
    for (const p of snow.points) {
      const { size, depth, phase, drift } = p
      const x = wrap(p.x - cx * depth + t * drift * 0.6 + depth * 18 * Math.sin(phase + t * 0.33), 1320) - 20
      const y =
        wrap(
          p.y -
            cy * depth +
            t * drift * (id === 3 ? -2 - depth * 4 : depth - 0.42) +
            8 * Math.cos(phase + t * 0.52),
          760,
        ) - 20
      g.globalAlpha = (id === 3 ? 0.77 : 0.42) * (0.64 + 0.36 * Math.sin(phase + t * (id === 3 ? 3 : 1.1)))
      const r = id === 3 ? size * 1.3 : size
      g.drawImage(snow.sprite, x - r, y - r, r * 2, r * (id === 3 ? 2.4 : 2))
    }
  }

  private pan(g: Ctx, source: HTMLCanvasElement, depth: number, x: number, y: number, t: number) {
    const left = clamp(80 + (x + Math.sin(t * 0.15) * 14) * depth, 0, source.width - 1280)
    const top = clamp(60 + (y + Math.cos(t * 0.17) * 5) * depth, 0, source.height - 720)
    g.drawImage(source, left, top, 1280, 720, 0, 0, 1280, 720)
  }
}
