import { TAU, rng } from '../engine/math'
import type { View } from '../engine/camera'
import { beam, sub } from './bathysphere'
import { dot, halo, line, ring, stops } from './draw'
import type { Ctx } from './draw'
import { flora } from './flora'
import type { Ocean } from './ocean'

/** Fine polar graduations and a pair of traveling sonar fronts behind the vessel. */
function sounding(c: Ctx, x: number, y: number, t: number) {
  c.save()
  c.translate(x, y)
  c.globalCompositeOperation = 'lighter'
  halo(c, 0, 0, 365, '#088699', 0.37)
  ring(c, 0, 0, 196, '#6bdbeb40', 0.75)
  ring(c, 0, 0, 230, '#98e3ef2f', 0.9, 0.15, 5.73)
  for (let i = 0; i < 180; i++) {
    const a = (i * TAU) / 180,
      dx = Math.cos(a),
      dy = Math.sin(a)
    const h = i % 15 === 0 ? 14 : i % 5 === 0 ? 7 : 3
    line(
      c,
      dx * 199,
      dy * 199,
      dx * (199 + h),
      dy * (199 + h),
      i % 5 === 0 ? '#9bede48a' : '#79dec34a',
      i % 15 === 0 ? 1.4 : 0.8,
    )
    if (i % 45 === 0) dot(c, dx * 230, dy * 230, 2.4, '#d3fdf9a6')
  }
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.129 + i / 3) % 1
    const radius = 137 + f * 373
    const brightness = Math.sin(Math.PI * f) ** 2
    c.globalAlpha = brightness * 0.65
    ring(c, 0, 0, radius, '#63f5ee', 1.15)
    ring(c, 0, 0, radius - 5, '#74e3f066', 0.73)
    ring(c, 0, 0, radius - 2, '#54e5f118', 5)
    const g = stops(
      c.createRadialGradient(0, 0, radius - 50, 0, 0, radius),
      '#46dcef00',
      [0.82, '#2fcde51c'],
      '#29f7e93b',
    )
    dot(c, 0, 0, radius, g)
    for (let j = 0; j < 7; j++) {
      const a = i * 2.13 + j * 1.72 + t * 0.06
      const xx = Math.cos(a) * radius,
        yy = Math.sin(a) * radius
      halo(c, xx, yy, 12, '#46fcff', 0.9)
      dot(c, xx, yy, 1.4, '#c9ffff')
      ring(c, 0, 0, radius, '#7dfff1', 2.5, a - 0.047, a + 0.047)
    }
  }
  c.restore()
}

function bank(c: Ctx, w: number, h: number, t: number) {
  const r = rng(16911)
  c.save()
  c.translate(w, h)
  // The foreground drops away towards the blue chasm in the centre.
  for (let i = 0; i < 35; i++) {
    const x = -r() * 540,
      y = Math.min(50, -152 - x * 0.48) + r() * 60
    const type = r()
    flora(
      c,
      type < 0.4 ? 'kelp' : type < 0.8 ? 'fan' : 'tube',
      i % 3 === 0 ? 2 : 4,
      i,
      x,
      y,
      60 + r() * 145,
      -0.86 + r() * 1.2,
      t,
    )
  }
  c.fillStyle = stops(c.createLinearGradient(0, -195, 0, 0), '#09304b', '#021126')
  c.beginPath()
  for (let i = 0; i <= 80; i++) {
    const x = -i * 7,
      y = -148 - x * 0.44 + Math.sin(i * 0.27) * 14 + Math.sin(i * 0.07) * 22 + r() * 20
    c.lineTo(x, y)
  }
  c.lineTo(0, 100)
  c.closePath()
  c.fill()
  flora(c, 'fan', 0, 2, -113, -100, 188, -0.55, t)
  flora(c, 'tube', 2, 4, -217, -35, 95, -0.26, t)
  flora(c, 'kelp', 2, 2, -368, 53, 145, 0.3, t)
  flora(c, 'fan', 1, 9, -323, 33, 164, 0.21, t)
  flora(c, 'tube', 0, 6, -64, -22, 121, -0.64, t)
  flora(c, 'kelp', 4, 3, -5, -71, 237, -0.29, t)
  for (let i = 0; i < 24; i++) {
    const x = -r() * 475
    flora(
      c,
      i % 3 === 0 ? 'fan' : 'kelp',
      4,
      i,
      x,
      Math.min(44, -55 - x * 0.35) + r() * 37,
      55 + r() * 117,
      r() - 0.65,
      t,
    )
  }
  c.restore()
  for (let i = 0; i < 14; i++) {
    const x = r() * 298
    flora(
      c,
      i % 2 ? 'kelp' : 'fan',
      i % 5 === 0 ? 2 : 4,
      i,
      x,
      h + x * 0.29 + 20,
      70 + r() * 147,
      0.35 + r() * 0.84,
      t,
    )
  }
  c.fillStyle = stops(c.createLinearGradient(0, h - 138, 0, h), '#020f2000', '#010e20ca')
  c.fillRect(0, h - 138, w, 138)
}

export function poster(c: Ctx, ocean: Ocean, v: View, t: number) {
  const { w, h } = v
  ocean.draw(c, w, h, t, 0, 0, true)
  const x = w * 0.703 + Math.cos(t * 0.39) * 9,
    y = h * 0.489 + Math.sin(t * 0.65) * 11
  const a = 0.165 + 0.05 * Math.sin(t * 0.72 + 0.7)
  const scale = 1.21
  sounding(c, x, y, t)
  beam(c, x + Math.cos(a) * 107 * scale, y + Math.sin(a) * 107 * scale, a, 566, t, true)
  sub(c, x, y, a, scale, t, { title: true, thrust: 0.44 })
  bank(c, w, h, t)
  const shade = stops(c.createLinearGradient(0, 0, w * 0.53, 0), '#01152c4d', '#04172b00')
  c.fillStyle = shade
  c.fillRect(0, 0, w * 0.53, h)
  const r = rng(2675)
  for (let i = 0; i < 65; i++) {
    const xx = r() * w + Math.sin(t * 0.36 + i) * 11,
      yy = (r() * h - t * (1 + r() * 9) + h * 1000) % h
    c.globalAlpha = 0.25 + r() * 0.49
    const z = 1 + r() * 1.4
    halo(c, xx, yy, 5 * z, '#29e1fc', 0.7)
    dot(c, xx, yy, z * 0.65, '#b8fff1')
  }
  c.globalAlpha = 1
}
