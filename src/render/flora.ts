import { rng } from '../engine/math'
import { buffer, dot, halo, line, oval, stops } from './draw'
import type { Ctx } from './draw'

type Flora = 'fan' | 'kelp' | 'tube'
const garden = new Map<number, HTMLCanvasElement>()
// Root, stem, polyp and bioluminescence pigments. Dark branches also frame the poster.
const pigments = [
  ['#04243a', '#0a747b', '#38c5b5', '#80feef'],
  ['#0b1d37', '#4e4185', '#9887e0', '#d0b9ff'],
  ['#08182e', '#133960', '#147aa0', '#32daf4'],
  ['#071b2e', '#412d56', '#aa556c', '#ff9485'],
  ['#031226', '#041932', '#0a2c45', '#12516a'],
  ['#071d28', '#146244', '#28ba78', '#8afca3'],
  ['#160e20', '#712039', '#fa6d2b', '#ffcc56'],
  ['#0b0b22', '#521566', '#c6419c', '#ff96de'],
]
function specimen(kind: Flora, hue: number, seed: number) {
  const id = { fan: 1, kelp: 2, tube: 3 }[kind] * 1000 + hue * 10 + (seed % 10)
  let texture = garden.get(id)
  if (texture) return texture
  const { surface, ctx: c } = buffer(264, 240)
  const rand = rng(1845 + id * 12321)
  c.translate(132, 218)
  c.lineJoin = c.lineCap = 'round'
  const [base, stem, tip, light] = pigments[hue]
  const stemG = stops(c.createLinearGradient(0, 0, 0, -166), base, stem, tip, light)
  if (kind === 'fan') {
    // Young gorgonian colonies fork more often near their bright outer edge.
    const branch = (x: number, y: number, a: number, length: number, weight: number, depth: number) => {
      const xx = x + Math.sin(a) * length,
        yy = y - Math.cos(a) * length
      const bx = x + Math.sin(a + 0.75 * (rand() - 0.5)) * length * 0.58
      const by = y - Math.cos(a) * length * 0.55
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(bx, by, xx, yy)
      c.strokeStyle = stemG
      c.lineWidth = weight
      c.stroke()
      if (depth < 2) {
        for (let j = 1; j <= 3; j++) {
          const u = j * 0.25,
            s = (rand() - 0.5) * 1.1
          const z = x + (xx - x) * u,
            h = y + (yy - y) * u
          line(c, z, h, z + Math.sin(a + s) * 7, h - Math.cos(a + s) * 7, tip, 1.5)
        }
      }
      if (depth > 0) {
        const kids = depth === 4 ? 3 : 2
        for (let i = 0; i < kids; i++) {
          const slope = (i - (kids - 1) * 0.5) * (0.55 + rand() * 0.67)
          branch(
            xx,
            yy,
            a * 0.73 + slope + (rand() - 0.5) * 0.4,
            length * (0.6 + rand() * 0.35),
            weight * 0.65,
            depth - 1,
          )
        }
      } else {
        const n = rand()
        if (n > 0.65) halo(c, xx, yy, 10 + rand() * 14, tip, n * 0.73)
        dot(c, xx, yy, 1 + n * 1.65, n > 0.38 ? light : tip)
      }
    }
    for (let i = -1; i < 2; i++)
      branch(i * 5, 2, i * 0.81 + rand() * 0.18, 32 + rand() * 19, 9 + rand() * 5, 4)
  } else if (kind === 'kelp') {
    for (let i = 0; i < 16; i++) {
      const x = rand() * 42 - 21
      const length = 51 + rand() * 133
      const bend = x * 2 + rand() * 32 - 16
      const phase = rand() * 6
      const wide = rand() * 10 + 2
      const blade = (t: number, s: number) =>
        x + bend * t + Math.sin(t * 7 + phase) * t * 13 + Math.sin(t * Math.PI) * wide * s
      const g = stops(c.createLinearGradient(x, 0, bend, -length), base, stem, i % 3 === 0 ? light : tip)
      c.beginPath()
      for (let k = 0; k < 2; k++)
        for (let j = 0; j <= 27; j++) {
          const u = k === 0 ? j / 27 : 1 - j / 27
          c.lineTo(blade(u, k === 0 ? 1 : -1), -u * length)
        }
      c.fillStyle = g
      c.fill()
      c.beginPath()
      for (let j = 0; j <= 26; j++) c.lineTo(blade(j / 27, 0.55), (-j / 27) * length)
      c.strokeStyle = light + '88'
      c.lineWidth = 0.72
      c.stroke()
      if (i % 3 === 0) {
        for (let j = 3; j < 10; j++) dot(c, blade(j / 10, -0.24), (-j / 10) * length, 1.2, light)
      }
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const x = (rand() - 0.5) * 82,
        xx = x * 1.64 + rand() * 26 - 13,
        y = -47 - rand() * 116
      const r = 5 + rand() * 8
      c.beginPath()
      c.moveTo(x, 2)
      c.quadraticCurveTo(x * 1.8, y * 0.45, xx, y)
      c.strokeStyle = stemG
      c.lineWidth = r * 1.7
      c.stroke()
      oval(c, xx, y, r, r * 0.48, base, tip, 2.6)
      line(c, xx - r * 0.64, y + r * 0.54, xx - r * 0.64, y + r * 1.3, light, 1.3)
      halo(c, xx, y, r * 3, tip, 0.68)
      oval(c, xx, y, r * 0.75, r * 0.3, undefined, light, 1.8)
    }
  }
  garden.set(id, surface)
  return surface
}

/** Small local motion, rooted in the rock rather than sliding over it. */
export function flora(
  c: Ctx,
  kind: Flora,
  hue: number,
  seed: number,
  x: number,
  y: number,
  size: number,
  angle: number,
  t: number,
) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const wave = Math.sin(t * (kind === 'kelp' ? 1.05 : 0.58) + seed * 0.36 + x * 0.005)
  const u = size / 164
  c.transform(u, 0, wave * u * (kind === 'kelp' ? 0.115 : 0.042), u, 0, 0)
  c.drawImage(specimen(kind, hue, seed), -132, -218)
  c.restore()
}
