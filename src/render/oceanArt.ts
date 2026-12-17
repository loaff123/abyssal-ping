import { rng } from '../engine/math'
import { buffer, type Ctx } from './draw'

// Distant water and rock are painted once, in the same 1280 × 720 art space as Ocean.
type Point = [number, number]

// Seeded, tileable value noise. Texture generation only, never sampled in the frame loop.
export function noiseField(seed: number) {
  const random = rng(seed)
  const values = Float32Array.from({ length: 65536 }, random)
  return (x: number, y: number) => {
    const x0 = Math.floor(x),
      y0 = Math.floor(y)
    const a = x0 & 255,
      b = (a + 1) & 255,
      c = (y0 & 255) << 8,
      d = (c + 256) & 65535
    const u = x - x0,
      v = y - y0,
      i = u * u * (3 - 2 * u),
      j = v * v * (3 - 2 * v)
    const s = values[c + a] + i * (values[c + b] - values[c + a])
    return s + j * (values[d + a] + i * (values[d + b] - values[d + a]) - s)
  }
}

export function water() {
  const { ctx: g } = buffer(1280, 720)
  const deep = g.createLinearGradient(0, 0, 0, 720)
  deep.addColorStop(0, '#0d6494')
  deep.addColorStop(0.23, '#093f6d')
  deep.addColorStop(0.65, '#06274a')
  deep.addColorStop(1, '#04152d')
  g.fillStyle = deep
  g.fillRect(0, 0, 1280, 720)
  g.save()
  g.translate(860, -45)
  g.transform(1, 0, -0.38, 1.16, 0, 0)
  const sun = g.createRadialGradient(0, 0, 0, 0, 0, 680)
  sun.addColorStop(0, '#81f5ff')
  sun.addColorStop(0.15, '#27c1dd')
  sun.addColorStop(0.36, '#0e83b5')
  sun.addColorStop(0.75, '#124d93a0')
  sun.addColorStop(1, '#0d458400')
  g.fillStyle = sun
  g.fillRect(-950, 0, 1900, 700)
  g.restore()
  const cloud = noiseField(212)
  const rand = rng(431)
  const { ctx: haze } = buffer(640, 360)
  const img = haze.createImageData(640, 360)
  for (let y = 0, p = 0; y < 360; y++) {
    for (let x = 0; x < 640; x++, p += 4) {
      const u = (x + y * 0.42) * 0.042,
        v = 0.019 * y
      const turbulence = cloud(u * 0.25, v * 0.9)
      const density = cloud(u + turbulence, v) * 0.6 + cloud(2.5 * u, 4 * v) * 0.25 + rand() * 0.15
      img.data[p] = 3
      img.data[p + 1] = 15
      img.data[p + 2] = 47
      img.data[p + 3] = Math.max(0, density - 0.23) * 66
    }
  }
  haze.putImageData(img, 0, 0)
  g.drawImage(haze.canvas, 0, 0, 1280, 720)
  return g.canvas
}

// A refracting patch near the surface. Compress the crests into the distance
// and domain-warp their contours so no two bands have the same wave phase.
export function surface() {
  const w = 1408,
    h = 146
  const { ctx: g } = buffer(w, h)
  const noise = noiseField(883)
  const img = g.createImageData(w, h)
  const sunlight = Float32Array.from({ length: w }, (_, x) => Math.exp(-((x - 922) ** 2) / 159000))
  for (let y = 0, p = 0; y < h; y++) {
    const z = y * 0.069 + y * y * 0.0011
    const falloff = (1 - y / h) ** 2.7
    for (let x = 0; x < w; x++, p += 4) {
      const u = (x - 930) * (0.008 + y * 0.000053)
      const swirl = noise(u * 0.75, z)
      const a = u + swirl * 1.6,
        b = z + 0.62 * noise(1.5 * u, 0.7 * z)
      const crest = noise(a, b) * 0.58 + noise(2.8 * a, 2.8 * b) * 0.29 + noise(6 * a, 6 * b) * 0.13
      const ridge = Math.max(0, 1 - 12 * Math.abs(crest - 0.57))
      const light = Math.max(0, (crest - 0.31) * 1.85 + ridge * ridge * 0.55)
      const glow = sunlight[x]
      img.data[p] = 100 + glow * 100
      img.data[p + 1] = 211 + glow * 40
      img.data[p + 2] = 255
      img.data[p + 3] = (16 + 208 * glow) * light * light * falloff
    }
  }
  g.putImageData(img, 0, 0)
  return g.canvas
}

// The refracted intensity along a line is projected into a fan. Layers with
// different spatial frequencies are animated independently at draw time.
export function lightFan(fine: boolean) {
  const { ctx: g } = buffer(800, 480)
  const img = g.createImageData(800, 480)
  const noise = noiseField(fine ? 396 : 73)
  const rays = new Float32Array(4096)
  for (let i = 0; i < rays.length; i++) {
    const x = (i - 2048) / 4
    const u = x * (fine ? 0.111 : 0.035)
    const caustic = noise(u, 9) * 0.65 + noise(2.7 * u, 21) * 0.23 + noise(7 * u, 1) * 0.12
    rays[i] = caustic ** 2.1 * Math.exp(-(x * x) / (fine ? 15000 : 38000))
  }
  for (let y = 0, p = 0; y < 480; y++) {
    const perspective = 4 / (1 + y * (fine ? 0.0039 : 0.003))
    const power = (fine ? 147 : 215) * (1 - y / 480) ** (fine ? 2.3 : 1.7)
    for (let x = 0; x < 800; x++, p += 4) {
      const offset = (x - 508 + 0.42 * y) * perspective + 2048
      const i = offset | 0
      const light = rays[i] + (offset - i) * (rays[i + 1] - rays[i])
      img.data[p] = fine ? 190 : 84
      img.data[p + 1] = fine ? 224 : 184
      img.data[p + 2] = fine ? 206 : 255
      img.data[p + 3] = power * light
    }
  }
  g.putImageData(img, 0, 0)
  return g.canvas
}

// Hand-shaped canyons, allowing the camera to look down through narrow gaps
// between rock stacks. The first 1280 × 720 doubles as the title composition.
const farReefs: Point[][] = [
  // The central ridge needs to sit behind both flanks as the camera descends.
  [
    [480, 480],
    [598, 390],
    [665, 370],
    [685, 348],
    [704, 371],
    [723, 431],
    [750, 422],
    [755, 380],
    [796, 355],
    [825, 365],
    [837, 342],
    [878, 355],
    [911, 387],
    [930, 450],
    [955, 389],
    [951, 330],
    [978, 288],
    [993, 314],
    [1005, 288],
    [1029, 316],
    [1020, 362],
    [1137, 260],
    [1380, 160],
  ],
  [
    [-80, 100],
    [210, 94],
    [320, 179],
    [359, 166],
    [390, 192],
    [411, 249],
    [449, 300],
    [488, 288],
    [504, 267],
    [514, 267],
    [529, 324],
    [582, 377],
    [629, 394],
    [642, 379],
    [660, 394],
    [674, 463],
    [706, 484],
    [697, 538],
    [747, 605],
    [772, 713],
    [768, 850],
    [835, 1020],
  ],
  [
    [784, 890],
    [847, 747],
    [867, 585],
    [916, 494],
    [969, 502],
    [1016, 442],
    [1029, 349],
    [1064, 334],
    [1087, 344],
    [1110, 321],
    [1123, 240],
    [1184, 167],
    [1201, 180],
    [1231, 107],
    [1341, 86],
    [1408, 135],
    [1419, 331],
    [1486, 455],
    [1498, 576],
    [1637, 653],
    [1677, 451],
    [1708, 399],
    [1730, 369],
    [1887, 402],
    [1921, 249],
    [1987, 87],
    [2188, 129],
  ],
]
const nearReefs: Point[][] = [
  [
    [-82, 35],
    [136, 52],
    [182, 143],
    [314, 236],
    [308, 278],
    [340, 313],
    [386, 304],
    [392, 324],
    [377, 354],
    [414, 385],
    [467, 373],
    [496, 412],
    [519, 490],
    [605, 510],
    [601, 533],
    [562, 572],
    [642, 617],
    [680, 728],
    [655, 760],
    [694, 815],
    [658, 935],
    [739, 1050],
    [747, 1193],
    [889, 1255],
  ],
  [
    [886, 1274],
    [977, 1056],
    [911, 985],
    [964, 853],
    [931, 738],
    [1007, 670],
    [1058, 584],
    [1035, 542],
    [1072, 498],
    [1130, 472],
    [1109, 388],
    [1154, 318],
    [1136, 242],
    [1210, 196],
    [1247, 103],
    [1302, 85],
    [1336, 55],
    [1443, 118],
    [1430, 230],
    [1505, 319],
    [1521, 458],
    [1579, 541],
    [1541, 610],
    [1574, 715],
    [1638, 751],
    [1613, 873],
    [1586, 946],
    [1643, 1015],
    [1694, 1008],
    [1748, 1100],
  ],
  [
    [1753, 1147],
    [1751, 930],
    [1805, 825],
    [1777, 770],
    [1834, 707],
    [1871, 670],
    [1846, 564],
    [1928, 447],
    [1940, 332],
    [1908, 290],
    [1972, 209],
    [2024, 125],
    [2127, 92],
    [2248, 37],
  ],
]

function brokenEdge(rand: () => number, points: Point[]) {
  const out: Point[] = []
  function split(a: Point, b: Point, amount: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    if (dx * dx + dy * dy < 21) {
      out.push(a)
      return
    }
    const t = 0.39 + rand() * 0.22,
      s = (rand() - 0.5) * amount
    const p: Point = [a[0] + dx * t + dy * s, a[1] + dy * t - dx * s]
    split(a, p, Math.min(0.48, amount * 1.25))
    split(p, b, Math.min(0.48, amount * 1.25))
  }
  for (let i = 1; i < points.length; i++) split(points[i - 1], points[i], 0.25)
  out.push(points[points.length - 1])
  return out
}

function thicket(g: Ctx, rand: () => number, x: number, y: number, size: number) {
  const wind = (rand() - 0.5) * 0.66
  for (let k = 0; k < 5; k++) {
    const h = (0.26 + 0.75 * rand()) * size,
      dx = ((k - 2) * 0.22 + wind) * h
    const foot = x + (rand() - 0.5) * size * 0.4
    g.beginPath()
    g.moveTo(foot - h * 0.05, y + 3)
    g.bezierCurveTo(foot + dx * 0.3, y - h * 0.3, foot + dx - h * 0.25, y - h * 0.68, foot + dx, y - h)
    g.bezierCurveTo(foot + dx - h * 0.09, y - h * 0.6, foot + dx * 0.4, y - h * 0.36, foot + h * 0.1, y + 3)
    g.fill()
  }
}

function branch(g: Ctx, rand: () => number, x: number, y: number, angle: number, h: number, depth: number) {
  const x1 = x + Math.sin(angle) * h,
    y1 = y - Math.cos(angle) * h
  g.lineWidth = h * 0.18 + 0.35
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(x1, y - 0.43 * h, x1, y1)
  g.stroke()
  if (!depth) {
    if (h > 2.5) {
      g.fillStyle = '#22c1d285'
      g.beginPath()
      g.arc(x1, y1, h * 0.15, 0, Math.PI * 2)
      g.fill()
    }
    return
  }
  branch(g, rand, x1, y1, angle * 0.62 - rand() * 0.99, h * 0.65, depth - 1)
  branch(g, rand, x1, y1, angle * 0.72 + rand() * 0.95, h * 0.73, depth - 1)
}

function facet(g: Ctx, rand: () => number, x: number, y: number, span: number) {
  const h = span * (0.6 + rand() * 2.7)
  const lean = (rand() - 0.75) * span * 0.8
  g.fillStyle = rand() > 0.51 ? '#2586b417' : '#020e2020'
  g.beginPath()
  g.moveTo(x - span * 0.72, y - rand() * 4)
  g.lineTo(x + span, y - 0.33 * span)
  g.lineTo(x + span * 0.71 + lean * 0.5, y + h * 0.55)
  g.lineTo(x + span * 0.27 + lean, y + h * 0.67)
  g.lineTo(x + span * 0.24 + lean, y + h)
  g.lineTo(x - span * 0.5 + lean, y + h * 0.83)
  g.lineTo(x - span * 0.45, y + h * 0.3)
  g.closePath()
  g.fill()
}

function anemones(g: Ctx, rand: () => number, x: number, y: number, r: number) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r)
  glow.addColorStop(0, '#139bbb48')
  glow.addColorStop(0.44, '#017a972d')
  glow.addColorStop(1, '#187bce00')
  g.fillStyle = glow
  g.fillRect(x - r, y - r, r * 2, r * 2)
  for (let i = 0; i < 13; i++) {
    const u = x + (rand() - 0.5) * r
    const v = y + (rand() - 0.5) * r * 0.63
    g.fillStyle = rand() > 0.32 ? '#36dace89' : '#47e7ff4b'
    g.beginPath()
    g.ellipse(u, v, rand() * 1.1 + 0.25, 0.45 + rand() * 1.3, rand(), 0, Math.PI * 2)
    g.fill()
  }
}

export function reefs(near: boolean) {
  const rand = rng(near ? 617 : 94)
  const texture = rng(near ? 379 : 123)
  const { ctx: g } = near ? buffer(2210, 1340) : buffer(1810, 1070)
  g.translate(80, 60)
  g.lineCap = 'round'
  const shapes = near ? nearReefs : farReefs
  for (let k = 0; k < shapes.length; k++) {
    const chain = brokenEdge(rand, shapes[k])
    const path = new Path2D()
    const minY = Math.min(...chain.map((p) => p[1]))
    const base = g.createLinearGradient(0, minY - 15, 0, minY + 535)
    if (near) {
      base.addColorStop(0, '#063058')
      base.addColorStop(0.4, '#062446')
      base.addColorStop(1, '#04152e')
    } else {
      base.addColorStop(0, '#0a4b79')
      base.addColorStop(0.6, '#083059')
      base.addColorStop(1, '#06213f')
    }
    path.moveTo(chain[0][0], 1320)
    for (const [x, y] of chain) path.lineTo(x, y)
    path.lineTo(chain[chain.length - 1][0], 1320)
    path.closePath()
    g.fillStyle = g.strokeStyle = base
    g.fill(path)
    for (let i = 1; i < chain.length; i++) {
      const [x, y] = chain[i]
      if (chain[i - 1][0] < x && rand() < 0.29) {
        const h = (3 + 44 * rand() ** 3) * (near ? 1 : 0.46)
        if (rand() < 0.15) branch(g, rand, x, y + 2, rand() - 0.5, 0.59 * h, 4)
        else {
          g.fillStyle = base
          thicket(g, rand, x, y, h)
        }
      }
    }
    g.save()
    g.clip(path)
    for (const [x, y] of chain) {
      const r = texture() ** 2 * 32 + 3
      facet(g, texture, x + (texture() - 0.5) * r, y + r * texture() * 4, r * 1.6)
      facet(g, texture, x, y, r)
      facet(g, texture, x, y + texture() * 9, r * 0.43)
    }
    g.restore()
    for (let i = 1; i < chain.length; i++) {
      const [x, y] = chain[i]
      if (x > chain[i - 1][0] && texture() < 0.047) {
        g.globalAlpha = near ? 0.72 : 0.31
        anemones(g, texture, x, y, 8 + 32 * texture())
        g.globalAlpha = 1
      }
    }
  }
  return g.canvas
}
